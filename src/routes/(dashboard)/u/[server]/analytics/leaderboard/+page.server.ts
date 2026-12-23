import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';

export const load: PageServerLoad = async ({ params, parent, cookies }) => {
  // Get server, config, permissions, and owner info from parent layout
  const { server, serverId, permissions } = await parent();

  // Enforce permission: user must have analyticsEnabled permission
  enforcePermission(permissions, 'analyticsEnabled', params.server);

  return {
    server,
    serverId,
    basePath: 'u'
  };
};







