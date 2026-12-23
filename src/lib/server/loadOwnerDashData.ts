import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import type { OwnerGuildOverview } from '$lib/types';

/**
 * Owner dashboard guild list via the dedicated bot-owner API.
 */
export async function loadOwnerDashData(
	userId: string,
	fetchFn: typeof fetch,
	session?: { user?: { id?: string } }
) {
	if (!userId) {
		throw new Error('Unauthorized');
	}

	const sessionObj = session ?? { user: { id: userId } };
	const servers: OwnerGuildOverview[] = [];

	try {
		const response = await apiFetch(fetchFn, '/owner/bot-guilds', sessionObj);
		if (!response.ok) {
			const body = await response.text().catch(() => '');
			console.error('[loadOwnerDashData] bot-guilds failed:', response.status, body.slice(0, 500));
			throw new Error(`bot-guilds request failed: ${response.status}`);
		}

		const payload = await ApiResponseHandler.handleResponse(response);
		const guilds = (payload as { guilds?: unknown[] })?.guilds ?? [];

		for (const guild of guilds) {
			const g = guild as Record<string, unknown>;
			const owner = g.owner && typeof g.owner === 'object' ? (g.owner as Record<string, unknown>) : null;

			servers.push({
				icon_url: typeof g.icon_url === 'string' ? g.icon_url : null,
				object_name: String(g.object_name ?? 'Unknown server'),
				object_id: String(g.object_id ?? ''),
				member_count: parseInt(String(g.member_count ?? '0'), 10) || 0,
				channel_count: parseInt(String(g.channel_count ?? '0'), 10) || 0,
				role_count: parseInt(String(g.role_count ?? '0'), 10) || 0,
				boost_count: parseInt(String(g.boost_count ?? '0'), 10) || 0,
				owner: owner
					? {
							object_id: String(owner.object_id ?? ''),
							object_name: String(owner.object_name ?? owner.user_name ?? 'Unknown owner'),
							user_name: owner.user_name ? String(owner.user_name) : undefined,
							avatar_url: typeof owner.avatar_url === 'string' ? owner.avatar_url : null
						}
					: null
			});
		}
	} catch (error) {
		console.error('[loadOwnerDashData] Failed:', error);
	}

	const json = {
		servers
	};

	return { json };
}
