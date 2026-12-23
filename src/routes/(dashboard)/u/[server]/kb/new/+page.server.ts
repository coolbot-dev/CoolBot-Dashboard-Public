import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';

export const load: PageServerLoad = async ({ params, parent, url }) => {
	const parentData = await parent();
	const serverId = params.server;
	const permissions = parentData.permissions as Record<string, boolean> | null;

	enforcePermission(permissions ?? undefined, 'guildKbEdit', serverId);

	const query = url.search.toString();
	throw redirect(302, `/u/${serverId}/kb/new/edit${query ? `?${query}` : ''}`);
};
