import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

/** PUT - Update prompt. Body: { promptValue }. Query: guild */
export const PUT: RequestHandler = async ({ request, params, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

		const guildId = url.searchParams.get('guild');
		if (!guildId) return json({ error: 'Missing guild' }, { status: 400 });

		const body = await request.json().catch(() => ({}));
		const promptValue = body.promptValue ?? body.value ?? '';

		const response = await apiFetch(
			fetch,
			`/guilds/ai/prompts?guild=${guildId}`,
			session,
			{ method: 'PUT', body: JSON.stringify({ [params.key]: String(promptValue) }) },
			cookies
		);
		await ApiResponseHandler.handleResponse(response);
		return json({ success: true });
	} catch (e: any) {
		return json({ error: e?.message || 'Failed to update prompt' }, { status: 400 });
	}
};

/** DELETE - Remove prompt. Query: guild */
export const DELETE: RequestHandler = async ({ params, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

		const guildId = url.searchParams.get('guild');
		if (!guildId) return json({ error: 'Missing guild' }, { status: 400 });

		const response = await apiFetch(
			fetch,
			`/guilds/ai/prompts/${params.key}?guild=${guildId}`,
			session,
			{ method: 'DELETE' },
			cookies
		);
		await ApiResponseHandler.handleResponse(response);
		return json({ success: true });
	} catch (e: any) {
		return json({ error: e?.message || 'Failed to delete prompt' }, { status: 400 });
	}
};
