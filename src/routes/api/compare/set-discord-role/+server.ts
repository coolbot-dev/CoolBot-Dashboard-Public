import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { hasRsiComparePermission } from '$lib/server/comparePermissions';

/**
 * Proxies to CoolBot POST /guilds/rsi-compare/set-discord-role.
 * Body: { userId: string, roleId: string, action: 'add' | 'remove' | 'set' }.
 * Use 'set' for rank roles so the member has only one rank role at a time.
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
		if (!body || typeof body.userId !== 'string' || typeof body.roleId !== 'string' || typeof body.action !== 'string') {
			return json({ error: 'userId, roleId and action required' }, { status: 400 });
		}
		if (body.action !== 'add' && body.action !== 'remove' && body.action !== 'set') {
			return json({ error: 'action must be add, remove, or set' }, { status: 400 });
		}

		const response = await apiFetch(
			fetch,
			`/guilds/rsi-compare/set-discord-role?guild=${encodeURIComponent(guild)}&user=${session.user.id}`,
			session,
			{
				method: 'POST',
				body: JSON.stringify({ userId: body.userId, roleId: body.roleId, action: body.action }),
				extraHeaders: { 'Content-Type': 'application/json' }
			},
			cookies
		);

		if (!response.ok) {
			const data = await response.json().catch(() => ({}));
			return json(
				{ error: (data as any)?.message ?? (data as any)?.error ?? 'Set role failed' },
				{ status: response.status }
			);
		}

		const data = await ApiResponseHandler.handleResponse(response);
		return json({ success: true, data: (data as any)?.data ?? data });
	} catch (error) {
		console.error('Error in /api/compare/set-discord-role:', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
