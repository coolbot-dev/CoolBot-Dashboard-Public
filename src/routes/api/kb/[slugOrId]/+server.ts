import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

/** GET /api/kb/:slugOrId - get one article (no auth) */
export const GET: RequestHandler = async ({ params, fetch }) => {
	const slugOrId = params.slugOrId;
	if (!slugOrId) return json({ error: 'Missing slug or id' }, { status: 400 });
	const API_BASE_URL_V2 = process.env.API_BASE_URL_V2 || 'http://localhost:8080/api/v2';
	try {
		const response = await fetch(`${API_BASE_URL_V2}/kb/${encodeURIComponent(slugOrId)}`, {
			method: 'GET',
			headers: { 'Content-Type': 'application/json' }
		});
		if (!response.ok) {
			const err = await response.json().catch(() => ({}));
			return json(err, { status: response.status });
		}
		const data = await response.json();
		return json(data);
	} catch (err: any) {
		console.error('[GET /api/kb/:slugOrId] Error:', err);
		return json({ error: err?.message || 'Internal server error' }, { status: 500 });
	}
};

/** PUT /api/kb/:slugOrId - update article (owner only) */
export const PUT: RequestHandler = async ({ params, request, locals, cookies }) => {
	const slugOrId = params.slugOrId;
	if (!slugOrId) return json({ error: 'Missing slug or id' }, { status: 400 });
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });
		const body = await request.json();
		const response = await apiFetch(
			fetch,
			`/kb/${encodeURIComponent(slugOrId)}`,
			session,
			{
				useV2: true,
				method: 'PUT',
				extraHeaders: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			},
			cookies
		);
		if (!response.ok) {
			const errorData = await response.json().catch(() => ({}));
			return json(errorData, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json({ success: true, data });
	} catch (err: any) {
		console.error('[PUT /api/kb/:slugOrId] Error:', err);
		return json({ error: err?.message || 'Internal server error' }, { status: 500 });
	}
};

/** DELETE /api/kb/:slugOrId - delete article (owner only) */
export const DELETE: RequestHandler = async ({ params, locals, cookies }) => {
	const slugOrId = params.slugOrId;
	if (!slugOrId) return json({ error: 'Missing slug or id' }, { status: 400 });
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });
		const response = await apiFetch(
			fetch,
			`/kb/${encodeURIComponent(slugOrId)}`,
			session,
			{ useV2: true, method: 'DELETE' },
			cookies
		);
		if (!response.ok) {
			const errorData = await response.json().catch(() => ({}));
			return json(errorData, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json({ success: true, data });
	} catch (err: any) {
		console.error('[DELETE /api/kb/:slugOrId] Error:', err);
		return json({ error: err?.message || 'Internal server error' }, { status: 500 });
	}
};
