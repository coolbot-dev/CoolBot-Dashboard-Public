import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { checkIsOwnerSession } from '$lib/server/owner';

export const POST: RequestHandler = async ({ params, locals, cookies, fetch }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		if (!(await checkIsOwnerSession(fetch, session))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}
		const id = params.id;
		if (!id) {
			return json({ error: 'Task id is required' }, { status: 400 });
		}
		const response = await apiFetch(
			fetch,
			`/owner/tasks/${encodeURIComponent(id)}/run`,
			session,
			{
				method: 'POST',
				extraHeaders: { 'Content-Type': 'application/json' }
			},
			cookies
		);
		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
			return json(errorData, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json(data);
	} catch (err: unknown) {
		console.error('[POST /api/owner/tasks/[id]/run] Error:', err);
		return json(
			{ error: err instanceof Error ? err.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
