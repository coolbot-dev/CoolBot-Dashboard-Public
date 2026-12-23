import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { hasRsiComparePermission } from '$lib/server/comparePermissions';

/**
 * Proxies to CoolBot POST /guilds/rsi-compare/reports/:reportId/approve-changes/single.
 * Applies a single pending role change by userId+roleId+action (stable identifiers, no index shift).
 */
export const POST: RequestHandler = async ({ params, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const guild = url.searchParams.get('guild');
		const reportId = params.reportId;
		const userId = url.searchParams.get('userId');
		const roleId = url.searchParams.get('roleId');
		const action = url.searchParams.get('action');
		if (!guild || !reportId || !userId || !roleId || !action) {
			return json({ error: 'Missing guild, reportId, userId, roleId, or action' }, { status: 400 });
		}

		if (!(await hasRsiComparePermission(fetch, session, guild, cookies))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}
		if (action !== 'add' && action !== 'remove') {
			return json({ error: "action must be 'add' or 'remove'" }, { status: 400 });
		}

		const response = await apiFetch(
			fetch,
			`/guilds/rsi-compare/reports/${reportId}/approve-changes/single?guild=${encodeURIComponent(guild)}&user=${session.user.id}&userId=${encodeURIComponent(userId)}&roleId=${encodeURIComponent(roleId)}&action=${encodeURIComponent(action)}`,
			session,
			{ method: 'POST' },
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
		return json({ success: true, applied: (payload as any)?.applied ?? true });
	} catch (error) {
		console.error('Error in /api/compare/reports/[reportId]/approve-single:', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
