import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';

export const load: PageServerLoad = async ({ params, parent }) => {
	const parentData = await parent();
	const serverId = params.server;
	const permissions = parentData.permissions as Record<string, boolean> | null;

	enforcePermission(permissions ?? undefined, 'guildKb', serverId);

	return {
		serverId,
		canEdit: permissions?.guildKbEdit ?? false,
	};
};
