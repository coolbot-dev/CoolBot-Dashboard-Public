import { apiFetch, buildApiHeaders } from '$lib/server/apiClient';
import type { Cookies } from '@sveltejs/kit';

type MetricsSession = {
	user?: {
		id?: string | null;
	} | null;
} | null;

const RAW_API_BASE =
	process.env.COOLBOT_API_URL ?? process.env.API_BASE_URL ?? 'http://localhost:8080/api/v1';
const METRICS_API_BASE = resolveMetricsApiBase(RAW_API_BASE);

function resolveMetricsApiBase(rawBase: string): string {
	const trimmed = rawBase.trim().replace(/\/+$/, '');
	const withoutVersion = trimmed.replace(/\/api\/v[0-9]+$/, '');
	return `${withoutVersion}/api/v2`;
}

export type SearchParamValue = string | number | boolean | null | undefined;

export interface FetchResult<T> {
	data: T | null;
	error?: string;
	status: number;
	url: string;
}

interface MetricsFetchOptions {
	params?: Record<string, SearchParamValue>;
	headers?: Record<string, string>;
	cache?: RequestCache;
	session?: MetricsSession;
	cookies?: Cookies;
}

export function buildMetricsUrl(path: string, params?: Record<string, SearchParamValue>): string {
	const base = METRICS_API_BASE.endsWith('/') ? METRICS_API_BASE : `${METRICS_API_BASE}/`;
	const url = new URL(path.replace(/^\//, ''), base);

	if (params) {
		const search = new URLSearchParams(url.search);
		for (const [key, value] of Object.entries(params)) {
			if (value === undefined || value === null || value === '') continue;
			search.set(key, String(value));
		}
		url.search = search.toString();
	}

	return url.toString();
}

export async function metricsFetch<T>(
	fetchImpl: typeof fetch,
	path: string,
	options: MetricsFetchOptions = {}
): Promise<FetchResult<T>> {
	const { params, headers: extraHeaders, cache = 'no-store', session, cookies } = options;
	const url = buildMetricsUrl(path, params);

	try {
		let headers: Record<string, string> = {
			'Content-Type': 'application/json'
		};

		// Use apiFetch's header building if session is provided
		if (session) {
			headers = buildApiHeaders(session, { extraHeaders }, cookies);
		} else if (extraHeaders) {
			// Fallback to manual header building if no session
			for (const [key, value] of Object.entries(extraHeaders)) {
				if (value !== undefined && value !== null && value !== '') {
					headers[key] = value;
				}
			}
		}

		// Use apiFetch if session is provided, otherwise use direct fetch
		let response: Response;
		let finalUrl: string;
		
		if (session) {
			// Build URL with params for apiFetch
			const urlObj = new URL(path, 'http://dummy'); // dummy base, we'll use path directly
			if (params) {
				for (const [key, value] of Object.entries(params)) {
					if (value !== undefined && value !== null && value !== '') {
						urlObj.searchParams.set(key, String(value));
					}
				}
			}
			const pathWithParams = `${path}${urlObj.search}`;
			try {
				response = await apiFetch(fetchImpl, pathWithParams, session, { extraHeaders, useV2: true }, cookies);
				finalUrl = url; // Keep original URL for error reporting
			} catch (fetchError) {
				// apiFetch might throw on network errors
				const errorMessage = fetchError instanceof Error ? fetchError.message : 'Network error during fetch';
				throw new Error(`Failed to fetch from metrics API: ${errorMessage}`);
			}
		} else {
			response = await fetchImpl(url, {
				method: 'GET',
				headers,
				cache
			});
			finalUrl = url;
		}

		const status = response.status;
		let payload: any = null;

		try {
			const text = await response.text();
			if (text) {
				try {
					payload = JSON.parse(text);
				} catch (parseError) {
					// If JSON parsing fails, use the text as the error message
					if (!response.ok) {
						return {
							data: null,
							error: text || `Metrics API responded with status ${status}`,
							status,
							url: finalUrl
						};
					}
					// If response is ok but not JSON, that's unexpected
					return {
						data: null,
						error: 'Received non-JSON response from metrics API',
						status,
						url: finalUrl
					};
				}
			}
		} catch (readError) {
			// If we can't read the response at all
			if (!response.ok) {
				return {
					data: null,
					error: `Metrics API responded with status ${status} but response could not be read`,
					status,
					url: finalUrl
				};
			}
		}

		if (!response.ok) {
			// Try to extract detailed error information
			let message = `Metrics API responded with status ${response.status}`;
			
			if (payload) {
				// Try various error message formats
				message = payload?.error?.message || 
				         payload?.error?.error || 
				         payload?.message || 
				         payload?.error ||
				         message;
				
				// Include error code if available
				if (payload?.error?.code) {
					message = `${payload.error.code}: ${message}`;
				}
			}
			
			return { data: null, error: message, status, url: finalUrl };
		}

		// ApiResponse.success wraps data in { success: true, data: <actual data>, meta: {...} }
		// Extract the data field
		const data = (payload?.data ?? payload ?? null) as T | null;
		return { data, status, url: finalUrl };
	} catch (error) {
		// Better error handling - check if it's a network error or API error
		let message = 'Unknown fetch error';
		let status = 0;
		
		if (error instanceof Error) {
			message = error.message;
			// Check if it's a network error or if we can extract status
			if (error.message.includes('fetch')) {
				message = `Network error: ${error.message}`;
			}
		}
		
		// Try to extract status from error if available
		if (error && typeof error === 'object' && 'status' in error) {
			status = (error as any).status;
		}
		
		return { data: null, error: message, status, url };
	}
}

export function buildOwnerHeaders(_userId: string | undefined | null): Record<string, string> {
	return {};
}

export function parseTimeParam(value: string | null): number | undefined {
	if (!value) return undefined;
	const numeric = Number(value);
	if (!Number.isNaN(numeric) && numeric > 0) {
		return numeric;
	}
	const parsed = Date.parse(value);
	return Number.isNaN(parsed) ? undefined : parsed;
}

export function getRangeDurationMs(range: string): number | undefined {
	switch (range) {
		case '1h':
			return 60 * 60 * 1000;
		case '6h':
			return 6 * 60 * 60 * 1000;
		case '12h':
			return 12 * 60 * 60 * 1000;
		case '24h':
			return 24 * 60 * 60 * 1000;
		case '3d':
			return 3 * 24 * 60 * 60 * 1000;
		case '7d':
			return 7 * 24 * 60 * 60 * 1000;
		default:
			return undefined;
	}
}

export { METRICS_API_BASE };
