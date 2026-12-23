import { base } from '$app/paths';

export type GenaiCheckResultRow = { url: string; ai_generated: number; flagged: boolean };

export type GenaiCheckResponse =
	| { disabled: true; threshold?: number; results: GenaiCheckResultRow[] }
	| { rateLimited: true; retryAfterMs?: number; threshold?: number; results: GenaiCheckResultRow[] }
	| { disabled?: false; rateLimited?: false; threshold: number; results: GenaiCheckResultRow[] };

function genaiCheckApiUrl(): string {
	const prefix = base.replace(/\/$/, '');
	return `${prefix}/api/roster-media/genai-check`;
}

export async function postGenaiCheckUrls(urls: string[]): Promise<GenaiCheckResponse> {
	const res = await fetch(genaiCheckApiUrl(), {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ urls }),
		credentials: 'same-origin'
	});
	const data = (await res.json()) as GenaiCheckResponse & { error?: string };
	if (!res.ok) {
		throw new Error(typeof data?.error === 'string' ? data.error : 'check_failed');
	}
	return data;
}

export function isGenaiRateLimited(
	data: GenaiCheckResponse
): data is GenaiCheckResponse & { rateLimited: true } {
	return 'rateLimited' in data && data.rateLimited === true;
}

export async function postGenaiCheckFile(file: File): Promise<GenaiCheckResponse> {
	const fd = new FormData();
	fd.append('media', file);
	const res = await fetch(genaiCheckApiUrl(), {
		method: 'POST',
		body: fd,
		credentials: 'same-origin'
	});
	const data = (await res.json()) as GenaiCheckResponse & { error?: string };
	if (!res.ok) {
		throw new Error(typeof data?.error === 'string' ? data.error : 'check_failed');
	}
	return data;
}

export function urlsFingerprint(urls: string[]): string {
	return [...urls].sort().join('|');
}

export function fileFingerprint(file: File): string {
	return `${file.name}:${file.size}:${file.lastModified}`;
}
