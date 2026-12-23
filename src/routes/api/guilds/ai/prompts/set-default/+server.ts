import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

/** PUT - Set default system prompt. Query: guild, promptKey */
export const PUT: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

		const guildId = url.searchParams.get('guild');
		const promptKey = url.searchParams.get('promptKey');
		if (!guildId || !promptKey) return json({ error: 'Missing guild or promptKey' }, { status: 400 });

		const response = await apiFetch(
			fetch,
			`/guilds/ai/default-prompt?guild=${guildId}&prompt=${encodeURIComponent(promptKey)}`,
			session,
			{ method: 'PUT' },
			cookies
		);
		await response.text();
		return json({ success: true });
	} catch (e: any) {
		return json({ error: e?.message || 'Failed to set default prompt' }, { status: 400 });
	}
};
