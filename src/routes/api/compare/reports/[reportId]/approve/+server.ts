import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { hasRsiComparePermission } from '$lib/server/comparePermissions';

/**
 * Proxies to CoolBot POST /guilds/rsi-compare/reports/:reportId/approve-changes.
 * Applies pending role changes for the report.
 */
export const POST: RequestHandler = async ({ params, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const guild = url.searchParams.get('guild');
		const reportId = params.reportId;
		if (!guild || !reportId) {
			return json({ error: 'Missing guild or reportId' }, { status: 400 });
		}

		if (!(await hasRsiComparePermission(fetch, session, guild, cookies))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}

		const response = await apiFetch(
			fetch,
			`/guilds/rsi-compare/reports/${reportId}/approve-changes?guild=${encodeURIComponent(guild)}&user=${session.user.id}`,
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
		return json({ success: true, applied: (payload as any)?.applied ?? true });
	} catch (error) {
		console.error('Error in /api/compare/reports/[reportId]/approve:', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
