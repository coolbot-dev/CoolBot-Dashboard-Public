import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { checkIsOwnerSession } from '$lib/server/owner';

/** GET - Return current bot config (owner only). */
export const GET: RequestHandler = async ({ locals, cookies, fetch }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		if (!(await checkIsOwnerSession(fetch, session))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}
		const response = await apiFetch(
			fetch,
			'/owner/bot-config',
			session,
			{ method: 'GET' },
			cookies
		);
		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
			return json(errorData, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json({ success: true, data });
	} catch (err: unknown) {
		console.error('[GET /api/owner/bot-config] Error:', err);
		return json(
			{ error: err instanceof Error ? err.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};

/** PUT - Update bot config (owner only). Body: full config JSON. */
export const PUT: RequestHandler = async ({ request, locals, cookies, fetch }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		if (!(await checkIsOwnerSession(fetch, session))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}
		const body = await request.text();
		if (!body?.trim()) {
			return json({ error: 'JSON body required' }, { status: 400 });
		}
		const response = await apiFetch(
			fetch,
			'/owner/bot-config',
			session,
			{
				method: 'PUT',
				body
			},
			cookies
		);
		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
			return json(errorData, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json({ success: true, data });
	} catch (err: unknown) {
		console.error('[PUT /api/owner/bot-config] Error:', err);
		return json(
			{ error: err instanceof Error ? err.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
