import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';

export const load: PageServerLoad = async ({ params, parent }) => {
	const parentData = await parent();
	const serverId = params.server;
	const slugOrId = params.slugOrId;
	const permissions = parentData.permissions as Record<string, boolean> | null;

	enforcePermission(permissions ?? undefined, 'guildKb', serverId);

	return {
		serverId,
		slugOrId,
		canEdit: permissions?.guildKbEdit ?? false,
	};
};
