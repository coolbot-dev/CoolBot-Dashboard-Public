import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { hasRsiComparePermission } from '$lib/server/comparePermissions';

/**
 * Proxies to CoolBot GET /guilds/rsi-compare/onboarding/fetch.
 * Returns ranks, sampleHandles, and memberCount from RSI org.
 */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const guild = url.searchParams.get('guild');
		const orgSlug = url.searchParams.get('orgSlug');

		if (!guild || !orgSlug) {
			return json({ error: 'Missing guild or orgSlug parameter' }, { status: 400 });
		}

		if (!(await hasRsiComparePermission(fetch, session, guild, cookies))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}

		const response = await apiFetch(
			fetch,
			`/guilds/rsi-compare/onboarding/fetch?guild=${encodeURIComponent(guild)}&orgSlug=${encodeURIComponent(orgSlug)}&user=${session.user.id}`,
			session,
			{},
			cookies
		);

		if (!response.ok) {
			const text = await response.text();
			return json({ error: text || 'Failed to fetch RSI org data' }, { status: response.status });
		}

		const data = await ApiResponseHandler.handleResponse<{ ranks: string[]; sampleHandles: string[]; memberCount: number }>(response);
		const payload = (data as any)?.data ?? data;
		return json({ success: true, data: payload });
	} catch (error) {
		console.error('Error in /api/compare/onboarding-fetch:', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
