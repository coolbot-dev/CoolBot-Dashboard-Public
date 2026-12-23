import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

/** POST - Add model. Body: { openRouterId, maxTokens?, enabled? }. Query: guild */
export const POST: RequestHandler = async ({ request, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

		const guildId = url.searchParams.get('guild');
		if (!guildId) return json({ error: 'Missing guild' }, { status: 400 });

		const body = await request.json().catch(() => ({}));
		const { openRouterId, maxTokens = 4096, enabled = true } = body;
		if (!openRouterId) return json({ error: 'OpenRouter ID is required' }, { status: 400 });

		const response = await apiFetch(
			fetch,
			`/guilds/ai/models?guild=${guildId}`,
			session,
			{
				method: 'POST',
				body: JSON.stringify({ openRouterId, maxTokens: Number(maxTokens) || 4096, enabled })
			},
			cookies
		);
		await ApiResponseHandler.handleResponse(response);
		return json({ success: true });
	} catch (e: any) {
		return json({ error: e?.message || 'Failed to add model' }, { status: 400 });
	}
};
