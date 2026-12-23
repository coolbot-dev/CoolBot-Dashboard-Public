import { getApiJWTFromSession } from './jwt';
import { getApiBaseUrl, getApiBaseUrlV2, getApiBaseUrlV3 } from './runtimeEnv';

const loggedWarnings = new Set<string>();
function warnOnce(key: string, message: string): void {
	if (loggedWarnings.has(key)) return;
	loggedWarnings.add(key);
	console.warn(message);
}

/** V2 base URL; normalized to end with /api/v2 so paths like /feedback and /kb work. */
export const API_BASE_URL_V2 = getApiBaseUrlV2();

export interface ApiFetchOptions extends RequestInit {
	/**
	 * Override the base URL (defaults to API_BASE_URL)
	 */
	baseUrl?: string;
	/**
	 * Use API_BASE_URL_V2 instead of API_BASE_URL
	 */
	useV2?: boolean;
	/**
	 * Use API_BASE_URL_V3 instead of API_BASE_URL
	 */
	useV3?: boolean;
	/**
	 * Additional headers to include
	 */
	extraHeaders?: Record<string, string>;
}

/**
 * Build headers for API requests with JWT.
 */
export function buildApiHeaders(
	session: any,
	options: ApiFetchOptions = {}
): Record<string, string> {
	const headers: Record<string, string> = {
		'Content-Type': 'application/json',
		...(options.extraHeaders || {})
	};

	const jwtToken = getApiJWTFromSession(session);
	if (jwtToken) {
		headers['Authorization'] = `Bearer ${jwtToken}`;
	} else if (session?.user?.id) {
		warnOnce(
			'api-client-no-jwt',
			'[apiClient] Session has user.id but JWT generation returned null; request will have no Authorization header and may get 401. Set JWT_SECRET or AUTH_SECRET in your environment.'
		);
	}

	return headers;
}

/**
 * Centralized API fetch handler with automatic JWT.
 */
export async function apiFetch(
	fetchImpl: typeof fetch,
	path: string,
	session: any,
	options: ApiFetchOptions = {},
	_cookies?: any
): Promise<Response> {
	if (!session?.user?.id) {
		throw new Error('Unauthorized: No session');
	}

	let baseUrl: string;
	if (options.useV3) {
		baseUrl = getApiBaseUrlV3();
	} else if (options.useV2) {
		baseUrl = getApiBaseUrlV2();
	} else {
		baseUrl = options.baseUrl || getApiBaseUrl();
	}

	const normalizedPath = path.startsWith('/') ? path : `/${path}`;
	const url = `${baseUrl}${normalizedPath}`;
	const headers = buildApiHeaders(session, options);

	const { baseUrl: _, useV2: __, useV3: ___, extraHeaders: ____, ...fetchOptions } = options;

	return fetchImpl(url, {
		...fetchOptions,
		headers: {
			...headers,
			...(fetchOptions.headers || {})
		}
	});
}

export async function apiFetchJson<T = any>(
	fetchImpl: typeof fetch,
	path: string,
	session: any,
	options: ApiFetchOptions = {},
	cookies?: any
): Promise<T> {
	const response = await apiFetch(fetchImpl, path, session, options, cookies);

	if (!response.ok) {
		const errorText = await response.text().catch(() => 'Unknown error');
		throw new Error(`API request failed: ${response.status} ${response.statusText} - ${errorText}`);
	}

	return await response.json();
}
