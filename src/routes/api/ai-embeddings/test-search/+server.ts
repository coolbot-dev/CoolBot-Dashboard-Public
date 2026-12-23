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
		const query = url.searchParams.get('query');
		if (!guildId) {
			return json({ error: 'Missing guild parameter' }, { status: 400 });
		}
		if (!query || !query.trim()) {
			return json({ error: 'Missing or empty query parameter' }, { status: 400 });
		}

		const path = `/guilds/ai/embeddings/test-search?guild=${encodeURIComponent(guildId)}&query=${encodeURIComponent(query.trim())}`;
		const response = await apiFetch(fetch, path, session, {}, cookies);

		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
			return json(errorData, { status: response.status });
		}

		const data = await ApiResponseHandler.handleResponse(response);
		return json({ success: true, data });
	} catch (err: any) {
		console.error('[GET /api/ai-embeddings/test-search] Error:', err);
		return json({ error: err.message || 'Internal server error' }, { status: 500 });
	}
};
