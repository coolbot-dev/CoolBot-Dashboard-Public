import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { hasRsiComparePermission } from '$lib/server/comparePermissions';

/**
 * Proxies to CoolBot POST /guilds/rsi-compare/run.
 * Triggers an RSI Compare run now for the guild (same as daily run: compare, role rules, save report, post to channel).
 */
export const POST: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const guild = url.searchParams.get('guild');
		if (!guild) {
			return json({ error: 'Missing guild parameter' }, { status: 400 });
		}

		if (!(await hasRsiComparePermission(fetch, session, guild, cookies))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}

		const response = await apiFetch(
			fetch,
			`/guilds/rsi-compare/run?guild=${encodeURIComponent(guild)}&user=${session.user.id}`,
			session,
			{ method: 'POST' },
			cookies
		);

		if (!response.ok) {
			const data = await response.json().catch(() => ({}));
			const message = (data as any)?.error ?? (data as any)?.message ?? response.statusText;
			return json({ error: message }, { status: response.status });
		}

		const data = await ApiResponseHandler.handleResponse(response);
		const payload = (data as any)?.data ?? data;
		return json({ success: true, reportId: (payload as any)?.reportId ?? payload });
	} catch (error) {
		console.error('Error in /api/compare/run:', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
