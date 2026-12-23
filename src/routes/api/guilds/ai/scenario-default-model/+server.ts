import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

/** PUT - Set default model for a scenario. Query: guild. Body: { scenario, modelId } (modelId empty = use global default) */
export const PUT: RequestHandler = async ({ url, request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

		const guildId = url.searchParams.get('guild');
		if (!guildId) return json({ error: 'Missing guild' }, { status: 400 });

		const body = await request.json().catch(() => ({}));
		const scenario = body?.scenario;
		if (scenario == null || String(scenario).trim() === '') return json({ error: 'scenario required' }, { status: 400 });

		const response = await apiFetch(
			fetch,
			`/guilds/ai/scenario-default-model?guild=${encodeURIComponent(guildId)}`,
			session,
			{
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					scenario: String(scenario).trim(),
					modelId: body.modelId != null ? String(body.modelId).trim() : null
				})
			},
			cookies
		);

		const result = await response.json().catch(() => ({}));
		if (!response.ok) return json({ error: result.error || result.message || 'Failed to set scenario model' }, { status: response.status });
		return json(result.data ?? result);
	} catch (e: any) {
		return json({ error: e?.message || 'Failed to set scenario default model' }, { status: 400 });
	}
};
