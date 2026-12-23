import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

type GuildResourcesPayload = {
	channels?: unknown[];
	textChannels?: unknown[];
	voiceChannels?: unknown[];
	categoryChannels?: unknown[];
	forumChannels?: unknown[];
	roles?: unknown[];
};

type MemberResourcesPayload = {
	members?: unknown[];
	data?: {
		members?: unknown[];
	};
};

type TicketResourcesPayload =
	| unknown[]
	| {
			data?: unknown[];
	  };

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const { serverId } = await request.json().catch(() => ({}));
		if (!serverId) {
			return json({ error: 'Missing serverId parameter' }, { status: 400 });
		}

		const [guildResponse, membersResponse, ticketsResponse] = await Promise.all([
			apiFetch(fetch, `/guilds/guild?guild=${serverId}`, session, {}, cookies),
			apiFetch(
				fetch,
				`/guilds/members?guild=${serverId}`,
				session,
				{
					method: 'POST',
					extraHeaders: { 'Content-Type': 'application/json' },
					body: JSON.stringify({})
				},
				cookies
			),
			apiFetch(fetch, `/guilds/${serverId}/tickets/categories`, session, { useV2: true }, cookies)
		]);

		if (!guildResponse.ok) {
			return json({ error: 'Failed to fetch guild resources' }, { status: guildResponse.status });
		}

		const guildData = (await ApiResponseHandler.handleResponse(guildResponse)) as GuildResourcesPayload;
		const memberData = membersResponse.ok
			? ((await ApiResponseHandler.handleResponse(membersResponse)) as MemberResourcesPayload)
			: {};
		const ticketData = ticketsResponse.ok
			? ((await ApiResponseHandler.handleResponse(ticketsResponse)) as TicketResourcesPayload)
			: [];

		const channels = guildData?.channels || [];
		const textChannels = guildData?.textChannels || [];
		const voiceChannels = guildData?.voiceChannels || [];
		const categoryChannels = guildData?.categoryChannels || [];
		const forumChannels = guildData?.forumChannels || [];
		const roles = guildData?.roles || [];
		const members = memberData?.members || memberData?.data?.members || [];
		const ticketCategories = Array.isArray(ticketData) ? ticketData : ticketData?.data || [];

		return json({
			success: true,
			data: {
				channels,
				textChannels,
				voiceChannels,
				categoryChannels,
				forumChannels,
				roles,
				members,
				ticketCategories
			}
		});
	} catch (error) {
		console.error('[POST /api/workflow-resources] Error:', error);
		return json({ error: 'Internal server error' }, { status: 500 });
	}
};
