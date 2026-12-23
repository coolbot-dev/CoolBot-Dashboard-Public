import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { checkIsOwnerSession } from '$lib/server/owner';

export const POST: RequestHandler = async ({ params, request, locals, cookies, fetch }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		if (!(await checkIsOwnerSession(fetch, session))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}

		const body = await request.json();
		const raw = body?.format === 'raw';
		if (raw && !/^[1-9]\d{16,19}$/.test(params.guildId)) {
			return json({ error: 'Invalid Discord guild ID' }, { status: 400 });
		}
		const response = await apiFetch(
			fetch,
			`/owner/guilds/${encodeURIComponent(params.guildId)}/full-export${raw ? '?format=raw' : ''}`,
			session,
			{
				method: 'POST',
				body: JSON.stringify(body)
			},
			cookies
		);

		const data = await ApiResponseHandler.handleResponse(response);
		return json({ success: response.ok, data }, { status: response.status });
	} catch (err: unknown) {
		console.error('[POST /api/owner/guild-data/export] Error:', err);
		return json(
			{ error: err instanceof Error ? err.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
