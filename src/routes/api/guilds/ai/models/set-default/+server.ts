import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

/** PUT - Set default model. Query: guild, modelId */
export const PUT: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

		const guildId = url.searchParams.get('guild');
		const modelId = url.searchParams.get('modelId');
		if (!guildId || !modelId) return json({ error: 'Missing guild or modelId' }, { status: 400 });

		const response = await apiFetch(
			fetch,
			`/guilds/ai/default-model?guild=${guildId}&model=${encodeURIComponent(modelId)}`,
			session,
			{ method: 'PUT' },
			cookies
		);
		await response.text();
		return json({ success: true });
	} catch (e: any) {
		return json({ error: e?.message || 'Failed to set default model' }, { status: 400 });
	}
};
