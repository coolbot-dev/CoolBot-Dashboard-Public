import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { checkIsOwnerSession } from '$lib/server/owner';

export const GET: RequestHandler = async ({ params, locals, cookies, fetch }) => {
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
			`/owner/guilds/${encodeURIComponent(params.guildId)}/full-export/${encodeURIComponent(params.jobId)}`,
			session,
			{ method: 'GET' },
			cookies
		);

		const data = await ApiResponseHandler.handleResponse(response);
		return json({ success: response.ok, data }, { status: response.status });
	} catch (err: unknown) {
		console.error('[GET /api/owner/guild-data/status] Error:', err);
		return json(
			{ error: err instanceof Error ? err.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
