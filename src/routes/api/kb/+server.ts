import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

const API_BASE_URL_V2 = process.env.API_BASE_URL_V2 || 'http://localhost:8080/api/v2';

/** GET /api/kb - list articles (no auth, proxies to CoolBot GET /kb) */
export const GET: RequestHandler = async ({ fetch }) => {
	try {
		const response = await fetch(`${API_BASE_URL_V2}/kb`, {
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
		console.error('[GET /api/kb] Error:', err);
		return json({ error: err?.message || 'Internal server error' }, { status: 500 });
	}
};

/** POST /api/kb - create article (owner only) */
export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		const body = await request.json();
		const response = await apiFetch(
			fetch,
			'/kb',
			session,
			{
				useV2: true,
				method: 'POST',
				extraHeaders: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			},
			cookies
		);
		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
			return json(errorData, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json({ success: true, data });
	} catch (err: any) {
		console.error('[POST /api/kb] Error:', err);
		return json({ error: err?.message || 'Internal server error' }, { status: 500 });
	}
};
