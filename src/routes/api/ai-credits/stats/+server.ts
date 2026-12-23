import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const guildId = url.searchParams.get('guild');
		if (!guildId) {
			return json({ error: 'Missing guild parameter' }, { status: 400 });
		}

		const response = await apiFetch(
			fetch,
			`/guilds/ai/usage/stats?guild=${guildId}`,
			session,
			{},
			cookies
		);

		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
			return json(errorData, { status: response.status });
		}

		const data = await ApiResponseHandler.handleResponse(response);
		return json({ success: true, data });
	} catch (err: any) {
		console.error('[GET /api/ai-credits/stats] Error:', err);
		return json({ error: err.message || 'Internal server error' }, { status: 500 });
	}
};
