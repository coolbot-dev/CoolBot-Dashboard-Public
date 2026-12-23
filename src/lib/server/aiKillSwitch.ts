import { env } from '$env/dynamic/private';
import { json } from '@sveltejs/kit';
import { apiFetch } from './apiClient';

export const AI_DISABLED_CODE = 'AI_DISABLED';
export const AI_DISABLED_MESSAGE =
	'CoolBot is no longer being actively developed or maintained. AI features have been disabled globally to reduce ongoing costs.';

export function areAiFeaturesEnabled(): boolean {
	const raw = env.AI_FEATURES_ENABLED;
	if (raw == null || raw.trim() === '') return true;
	const normalized = raw.trim().toLowerCase();
	return !['0', 'false', 'off', 'disabled', 'no'].includes(normalized);
}

export function aiDisabledResponse() {
	return json(
		{ error: AI_DISABLED_MESSAGE, code: AI_DISABLED_CODE },
		{ status: 503 }
	);
}

export function backendAiDisabledResponse(aiConfig: { disabledReason?: string } | null | undefined) {
	return json(
		{ error: aiConfig?.disabledReason || AI_DISABLED_MESSAGE, code: AI_DISABLED_CODE },
		{ status: 503 }
	);
}

export async function getGuildAiAvailability(
	fetcher: typeof fetch,
	guildId: string,
	session: { user?: { id?: string } }
): Promise<{ disabled: boolean; byok: boolean }> {
	const dashboardDisabled = !areAiFeaturesEnabled();
	try {
		const response = await apiFetch(fetcher, `/guilds/ai/availability?guild=${encodeURIComponent(guildId)}`, session);
		if (response.ok) {
			const body = await response.json();
			const config = body.data ?? body;
			const byok = config.byokEnabled === true;
			return { disabled: !byok && (dashboardDisabled || config.globalAiDisabled === true), byok };
		}
	} catch {
		// Keep the dashboard's configured default if CoolBot is unavailable.
	}
	return { disabled: dashboardDisabled, byok: false };
}
