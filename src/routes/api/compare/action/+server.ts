import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { hasRsiComparePermission } from '$lib/server/comparePermissions';

/**
 * Proxies to CoolBot POST /guilds/rsi-compare/action.
 * Notifies the backend of an RSI action (set_rank, kick) so it can update the stored computed roster
 * without re-fetching HTML. Body: { action: 'set_rank'|'kick', memberId: string, rank?: string }.
 */
export const POST: RequestHandler = async ({ request, url, locals, cookies }) => {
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

		const body = await request.json().catch(() => null);
		if (!body || typeof body.action !== 'string' || typeof body.memberId !== 'string') {
			return json({ error: 'action and memberId required' }, { status: 400 });
		}
		// Forward discordUserId when provided (for status recompute and WS)
		const forwardBody: Record<string, unknown> = { action: body.action, memberId: body.memberId };
		if (body.rank != null) forwardBody.rank = body.rank;
		if (body.discordUserId != null) forwardBody.discordUserId = body.discordUserId;

		const response = await apiFetch(
			fetch,
			`/guilds/rsi-compare/action?guild=${encodeURIComponent(guild)}&user=${session.user.id}`,
			session,
			{
				method: 'POST',
				body: JSON.stringify(forwardBody),
				extraHeaders: { 'Content-Type': 'application/json' }
			},
			cookies
		);

		if (!response.ok) {
			const data = await response.json().catch(() => ({}));
			return json(
				{ error: (data as any)?.message ?? (data as any)?.error ?? 'Action failed' },
				{ status: response.status }
			);
		}

		const data = await ApiResponseHandler.handleResponse(response);
		return json({ success: true, data: (data as any)?.data ?? data });
	} catch (error) {
		console.error('Error in /api/compare/action:', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
