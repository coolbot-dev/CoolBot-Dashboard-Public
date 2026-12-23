import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { aiDisabledResponse, getGuildAiAvailability } from '$lib/server/aiKillSwitch';

/** POST - Run embeddings backfill. Query: guild */
export const POST: RequestHandler = async ({ url, locals, cookies }) => {
	try {

		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

		const guildId = url.searchParams.get('guild');
		if (!guildId) return json({ error: 'Missing guild' }, { status: 400 });

		if ((await getGuildAiAvailability(fetch, guildId, session)).disabled) return aiDisabledResponse();

		const response = await apiFetch(
			fetch,
			`/guilds/ai/embeddings/backfill?guild=${guildId}`,
			session,
			{ method: 'POST' },
			cookies
		);
		const data = await ApiResponseHandler.handleResponse(response);
		const started = (data as any)?.started === true;
		const indexed = (data as any)?.indexed ?? 0;
		const processed = (data as any)?.processed ?? 0;
		const message = (data as any)?.message;
		return json({ success: true, started, indexed, processed, message });
	} catch (e: any) {
		return json({ error: e?.message || 'Failed to run backfill' }, { status: 400 });
	}
};
