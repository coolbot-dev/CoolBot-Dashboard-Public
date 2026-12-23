import { env } from '$env/dynamic/private';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { areAiFeaturesEnabled } from '$lib/server/aiKillSwitch';
import {
	createSightengineLimiter,
	fetchWith429Retry,
	parseRetryAfterSeconds
} from '$lib/server/sightengineRateLimit';

const SIGHTENGINE_CHECK = 'https://api.sightengine.com/1.0/check.json';
const DEFAULT_THRESHOLD = 0.85;
const DEFAULT_GAP_MS = 1000;
const MAX_URLS = 4;

/** Single limiter for all Sightengine traffic (1 effective req/s spacing on basic plan). */
let sightengineLimiter: ReturnType<typeof createSightengineLimiter> | null = null;

function getSightengineLimiter() {
	if (!sightengineLimiter) {
		const raw = env.SIGHTENGINE_MIN_GAP_MS?.trim();
		let gap = DEFAULT_GAP_MS;
		if (raw) {
			const n = Number.parseInt(raw, 10);
			if (Number.isFinite(n) && n >= 200 && n <= 60_000) gap = n;
		}
		sightengineLimiter = createSightengineLimiter(gap);
	}
	return sightengineLimiter;
}

/** Hostnames allowed for roster media URL checks (UploadThing / UTFS). */
function isAllowedRosterMediaHost(hostname: string): boolean {
	const h = hostname.toLowerCase();
	return (
		h === 'utfs.io' ||
		h.endsWith('.utfs.io') ||
		h === 'ufs.sh' ||
		h.endsWith('.ufs.sh')
	);
}

function normalizeHttpsUrl(raw: string): string {
	let u: URL;
	try {
		u = new URL(raw.trim());
	} catch {
		throw new Error('invalid_url');
	}
	if (u.protocol !== 'https:') throw new Error('https_only');
	if (!isAllowedRosterMediaHost(u.hostname)) throw new Error('host_not_allowed');
	return u.toString();
}

function parseThreshold(): number {
	const raw = env.SIGHTENGINE_AI_THRESHOLD?.trim();
	if (!raw) return DEFAULT_THRESHOLD;
	const n = Number.parseFloat(raw);
	return Number.isFinite(n) && n >= 0 && n <= 1 ? n : DEFAULT_THRESHOLD;
}

type GenaiResult = { url: string; ai_generated: number; flagged: boolean };

function parseSightengineBody(body: Record<string, unknown> | null): { ai_generated: number } {
	if (body?.status !== 'success') {
		const err =
			body && typeof body === 'object' && 'error' in body
				? JSON.stringify((body as { error?: unknown }).error)
				: 'sightengine_failure';
		throw new Error(err);
	}
	const type = body?.type as { ai_generated?: number } | undefined;
	const score =
		typeof type?.ai_generated === 'number' && Number.isFinite(type.ai_generated)
			? type.ai_generated
			: 0;
	return { ai_generated: score };
}

async function sightengineByUrl(
	imageUrl: string,
	apiUser: string,
	apiSecret: string
): Promise<{ ai_generated: number }> {
	const limiter = getSightengineLimiter();
	return limiter(async () => {
		const params = new URLSearchParams({
			models: 'genai',
			api_user: apiUser,
			api_secret: apiSecret,
			url: imageUrl
		});
		const res = await fetchWith429Retry(
			() =>
				fetch(`${SIGHTENGINE_CHECK}?${params.toString()}`, {
					method: 'GET',
					signal: AbortSignal.timeout(45_000)
				}),
			{ maxRetries: 1 }
		);

		if (res.status === 429) {
			const sec = parseRetryAfterSeconds(res);
			throw Object.assign(new Error('sightengine_429'), {
				retryAfterMs: sec != null ? sec * 1000 : 3000
			});
		}

		const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
		if (!res.ok) {
			throw new Error(typeof body?.error === 'string' ? body.error : `sightengine_http_${res.status}`);
		}
		return parseSightengineBody(body);
	});
}

async function sightengineByFile(
	file: File,
	apiUser: string,
	apiSecret: string
): Promise<{ ai_generated: number }> {
	const limiter = getSightengineLimiter();
	return limiter(async () => {
		const form = new FormData();
		form.append('media', file, file.name || 'image');
		form.append('models', 'genai');
		form.append('api_user', apiUser);
		form.append('api_secret', apiSecret);

		const res = await fetchWith429Retry(
			() =>
				fetch(SIGHTENGINE_CHECK, {
					method: 'POST',
					body: form,
					signal: AbortSignal.timeout(45_000)
				}),
			{ maxRetries: 1 }
		);

		if (res.status === 429) {
			const sec = parseRetryAfterSeconds(res);
			throw Object.assign(new Error('sightengine_429'), {
				retryAfterMs: sec != null ? sec * 1000 : 3000
			});
		}

		const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
		if (!res.ok) {
			throw new Error(typeof body?.error === 'string' ? body.error : `sightengine_http_${res.status}`);
		}
		return parseSightengineBody(body);
	});
}

function is429Error(e: unknown): e is Error & { retryAfterMs?: number } {
	return e instanceof Error && e.message === 'sightengine_429';
}

export const POST: RequestHandler = async ({ request, locals }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const apiUser = env.SIGHTENGINE_API_USER?.trim();
	const apiSecret = env.SIGHTENGINE_API_SECRET?.trim();
	const threshold = parseThreshold();

	if (!areAiFeaturesEnabled()) {
		return json({ disabled: true as const, reason: 'ai_disabled', threshold, results: [] as GenaiResult[] });
	}

	if (!apiUser || !apiSecret) {
		return json({ disabled: true as const, threshold, results: [] as GenaiResult[] });
	}

	const contentType = request.headers.get('content-type') ?? '';

	if (contentType.includes('multipart/form-data')) {
		let form: FormData;
		try {
			form = await request.formData();
		} catch {
			return json({ error: 'Invalid form data' }, { status: 400 });
		}
		const media = form.get('media');
		if (!(media instanceof File)) {
			return json({ error: 'Missing media file' }, { status: 400 });
		}
		if (!media.type.startsWith('image/')) {
			return json({ error: 'File must be an image' }, { status: 400 });
		}

		try {
			const { ai_generated } = await sightengineByFile(media, apiUser, apiSecret);
			const flagged = ai_generated >= threshold;
			return json({
				disabled: false as const,
				threshold,
				results: [
					{
						url: media.name || 'upload',
						ai_generated,
						flagged
					}
				] satisfies GenaiResult[]
			});
		} catch (e) {
			if (is429Error(e)) {
				return json({
					rateLimited: true as const,
					retryAfterMs: typeof e.retryAfterMs === 'number' ? e.retryAfterMs : 3000,
					threshold,
					results: [] as GenaiResult[]
				});
			}
			const message = e instanceof Error ? e.message : 'sightengine_error';
			return json({ error: message }, { status: 502 });
		}
	}

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Expected JSON body' }, { status: 400 });
	}

	const urlsRaw =
		body && typeof body === 'object' && body !== null && 'urls' in body
			? (body as { urls?: unknown }).urls
			: undefined;
	if (!Array.isArray(urlsRaw)) {
		return json({ error: 'urls must be an array' }, { status: 400 });
	}

	const urls = urlsRaw
		.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
		.slice(0, MAX_URLS);

	if (urls.length === 0) {
		return json({ error: 'urls must not be empty' }, { status: 400 });
	}

	const normalized: string[] = [];
	for (const u of urls) {
		try {
			normalized.push(normalizeHttpsUrl(u));
		} catch {
			return json({ error: 'invalid_or_disallowed_url', detail: u }, { status: 400 });
		}
	}

	const results: GenaiResult[] = [];
	try {
		for (const url of normalized) {
			try {
				const { ai_generated } = await sightengineByUrl(url, apiUser, apiSecret);
				results.push({
					url,
					ai_generated,
					flagged: ai_generated >= threshold
				});
			} catch (e) {
				if (is429Error(e)) {
					return json({
						rateLimited: true as const,
						retryAfterMs: typeof (e as Error & { retryAfterMs?: number }).retryAfterMs === 'number'
							? (e as Error & { retryAfterMs?: number }).retryAfterMs
							: 3000,
						threshold,
						results: [] as GenaiResult[]
					});
				}
				throw e;
			}
		}
	} catch (e) {
		const message = e instanceof Error ? e.message : 'sightengine_error';
		return json({ error: message }, { status: 502 });
	}

	return json({
		disabled: false as const,
		threshold,
		results
	});
};
