import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { hasRsiComparePermission } from '$lib/server/comparePermissions';

/**
 * Proxies to CoolBot GET /guilds/rsi-compare/compare.
 * Runs compare logic and returns rows + summary without saving a report.
 */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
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
			`/guilds/rsi-compare/compare?guild=${encodeURIComponent(guild)}&user=${session.user.id}`,
			session,
			{},
			cookies
		);

		if (!response.ok) {
			const data = await response.json().catch(() => ({}));
			const err = (data as any)?.error;
			const message =
				typeof err === 'string'
					? err
					: (typeof err === 'object' && err?.message) || (data as any)?.message || response.statusText;
			return json({ error: String(message) }, { status: response.status });
		}

		const data = await ApiResponseHandler.handleResponse(response);
		const payload = (data as any)?.data ?? data;
		return json({ success: true, data: payload });
	} catch (error) {
		console.error('Error in /api/compare/compare:', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
