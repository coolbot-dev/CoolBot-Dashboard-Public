import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { AI_DISABLED_MESSAGE, areAiFeaturesEnabled } from '$lib/server/aiKillSwitch';

/** GET - Return current AI state (config, models, prompts) for the client to refresh after mutations. Query: guild */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

		const guildId = url.searchParams.get('guild');
		if (!guildId) return json({ error: 'Missing guild' }, { status: 400 });

		const stateRes = await apiFetch(fetch, `/guilds/ai/state?guild=${guildId}`, session, {}, cookies);
		if (!stateRes.ok) {
			const message = await stateRes.text().catch(() => 'Failed to load state');
			return json({ error: message }, { status: stateRes.status });
		}

		const payload = await stateRes.json().catch(() => ({}));
		const data = payload?.data ?? payload ?? {};
		const dashboardAiEnabled = areAiFeaturesEnabled();
		const aiConfig = data.aiConfig ?? null;
		const backendAiDisabled = aiConfig?.globalAiDisabled === true;
		const globalAiDisabled = aiConfig?.byokEnabled !== true && (!dashboardAiEnabled || backendAiDisabled);
		const effectiveAiConfig = {
			...(aiConfig ?? {}),
			globalAiEnabled: !globalAiDisabled,
			globalAiDisabled,
			disabledReason: globalAiDisabled ? aiConfig?.disabledReason || AI_DISABLED_MESSAGE : aiConfig?.disabledReason || ''
		};

		return json({
			aiConfig: effectiveAiConfig,
			aiScenarios: data.aiScenarios ?? [],
			models: data.models ?? [],
			imageModels: data.imageModels ?? [],
			prompts: data.prompts ?? {}
		});
	} catch (e: any) {
		return json({ error: e?.message ?? 'Failed to load state' }, { status: 400 });
	}
};
