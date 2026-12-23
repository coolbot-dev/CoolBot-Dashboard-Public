/** Minimum gap between Sightengine HTTPS calls finishing and the next starting (basic plan safety). */
const DEFAULT_GAP_MS = 1000;

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterSeconds(res: Response): number | null {
	const raw = res.headers.get('retry-after');
	if (!raw) return null;
	const sec = Number.parseInt(raw.trim(), 10);
	if (Number.isFinite(sec) && sec >= 0) return sec;
	return null;
}

/**
 * Serializes Sightengine usage: one call at a time, minimum gap between end of one request and start of next.
 */
export function createSightengineLimiter(minGapMs: number = DEFAULT_GAP_MS) {
	let tail = Promise.resolve();

	return async function runLimited<T>(fn: () => Promise<T>): Promise<T> {
		const job = tail.then(async () => {
			const result = await fn();
			await sleep(minGapMs);
			return result;
		});
		tail = job.then(() => {}).catch(() => {});
		return job;
	};
}

export async function fetchWith429Retry(
	doFetch: () => Promise<Response>,
	opts: { maxRetries?: number } = {}
): Promise<Response> {
	const maxRetries = opts.maxRetries ?? 1;
	let res = await doFetch();
	for (let attempt = 0; attempt < maxRetries && res.status === 429; attempt += 1) {
		const sec = parseRetryAfterSeconds(res);
		const waitMs = sec != null ? sec * 1000 : 2000;
		await sleep(waitMs);
		res = await doFetch();
	}
	return res;
}

export { sleep, parseRetryAfterSeconds };
