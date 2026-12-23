import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

const TICKETS_PATH_RE = /^\/guilds\/[^/]+\/tickets(?:$|\/.*)$/;

function validatePath(path: string): boolean {
	if (!path || typeof path !== 'string') return false;
	const trimmed = path.trim();
	if (!TICKETS_PATH_RE.test(trimmed)) return false;
	if (trimmed.includes('..') || trimmed.includes('//') || trimmed.startsWith('http')) return false;
	return true;
}

export const GET: RequestHandler = async ({ url, locals, cookies, fetch }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		const path = url.searchParams.get('path');
		if (!path) {
			return json({ error: 'Missing path parameter' }, { status: 400 });
		}
		if (!validatePath(path)) {
			return json({ error: 'Invalid path' }, { status: 400 });
		}
		const queryParams = new URLSearchParams();
		url.searchParams.forEach((value, key) => {
			if (key !== 'path') queryParams.append(key, value);
		});
		const fullPath = queryParams.toString() ? `${path}?${queryParams.toString()}` : path;
		const response = await apiFetch(fetch, fullPath, session, { useV2: true }, cookies);
		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
			return json(errorData, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json(data);
	} catch (err: any) {
		console.error('[GET /api/tickets] Error:', err);
		const message = err instanceof Error
			? err.message
			: typeof err === 'string'
				? err
				: (() => {
					try {
						return JSON.stringify(err);
					} catch {
						return String(err ?? 'Internal server error');
					}
				})();
		return json({ success: false, error: 'INTERNAL_ERROR', message }, { status: 500 });
	}
};

export const POST: RequestHandler = async ({ request, locals, cookies, fetch }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		const body = await request.json().catch(() => ({}));
		const path = body.path;
		if (!path) {
			return json({ error: 'Missing path in request body' }, { status: 400 });
		}
		if (!validatePath(path)) {
			return json({ error: 'Invalid path' }, { status: 400 });
		}
		const { path: _, ...rest } = body;
		const response = await apiFetch(fetch, path, session, {
			useV2: true,
			method: 'POST',
			body: JSON.stringify(Object.keys(rest).length ? rest : {}),
			extraHeaders: { 'Content-Type': 'application/json' }
		}, cookies);
		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
			return json(errorData, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json(data);
	} catch (err: any) {
		console.error('[POST /api/tickets] Error:', err);
		const message = err instanceof Error
			? err.message
			: typeof err === 'string'
				? err
				: (() => {
					try {
						return JSON.stringify(err);
					} catch {
						return String(err ?? 'Internal server error');
					}
				})();
		return json({ success: false, error: 'INTERNAL_ERROR', message }, { status: 500 });
	}
};

export const PUT: RequestHandler = async ({ request, locals, cookies, fetch }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		const body = await request.json().catch(() => ({}));
		const path = body.path;
		if (!path) {
			return json({ error: 'Missing path in request body' }, { status: 400 });
		}
		if (!validatePath(path)) {
			return json({ error: 'Invalid path' }, { status: 400 });
		}
		const { path: _, ...rest } = body;
		const response = await apiFetch(fetch, path, session, {
			useV2: true,
			method: 'PUT',
			body: JSON.stringify(Object.keys(rest).length ? rest : {}),
			extraHeaders: { 'Content-Type': 'application/json' }
		}, cookies);
		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
			return json(errorData, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json(data);
	} catch (err: any) {
		console.error('[PUT /api/tickets] Error:', err);
		const message = err instanceof Error
			? err.message
			: typeof err === 'string'
				? err
				: (() => {
					try {
						return JSON.stringify(err);
					} catch {
						return String(err ?? 'Internal server error');
					}
				})();
		return json({ success: false, error: 'INTERNAL_ERROR', message }, { status: 500 });
	}
};

export const DELETE: RequestHandler = async ({ url, locals, cookies, fetch }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		const path = url.searchParams.get('path');
		if (!path) {
			return json({ error: 'Missing path parameter' }, { status: 400 });
		}
		if (!validatePath(path)) {
			return json({ error: 'Invalid path' }, { status: 400 });
		}
		const response = await apiFetch(fetch, path, session, { useV2: true, method: 'DELETE' }, cookies);
		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
			return json(errorData, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json(data);
	} catch (err: any) {
		console.error('[DELETE /api/tickets] Error:', err);
		const message = err instanceof Error
			? err.message
			: typeof err === 'string'
				? err
				: (() => {
					try {
						return JSON.stringify(err);
					} catch {
						return String(err ?? 'Internal server error');
					}
				})();
		return json({ success: false, error: 'INTERNAL_ERROR', message }, { status: 500 });
	}
};
