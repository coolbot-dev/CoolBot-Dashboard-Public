import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

/** POST - Add prompt. Body: { promptKey, promptValue }. Query: guild. Merges with existing prompts. */
export const POST: RequestHandler = async ({ request, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

		const guildId = url.searchParams.get('guild');
		if (!guildId) return json({ error: 'Missing guild' }, { status: 400 });

		const body = await request.json().catch(() => ({}));
		const { promptKey, promptValue } = body;
		if (!promptKey || promptValue == null) return json({ error: 'promptKey and promptValue required' }, { status: 400 });

		const getRes = await apiFetch(fetch, `/guilds/ai/prompts?guild=${guildId}`, session, {}, cookies);
		let existing: Record<string, string> = {};
		if (getRes.ok) {
			const data = await ApiResponseHandler.handleResponse(getRes);
			existing = (data as any)?.data ?? (data as any) ?? {};
		}
		const updated = { ...existing, [promptKey]: String(promptValue) };

		const response = await apiFetch(
			fetch,
			`/guilds/ai/prompts?guild=${guildId}`,
			session,
			{ method: 'PUT', body: JSON.stringify(updated) },
			cookies
		);
		await ApiResponseHandler.handleResponse(response);
		return json({ success: true });
	} catch (e: any) {
		return json({ error: e?.message || 'Failed to add prompt' }, { status: 400 });
	}
};
