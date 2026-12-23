import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) throw new Error('Unauthorized');

  const { server, permissions, isOwner } = await parent();
  enforcePermission(permissions, 'manage', params.server, 'u', cookies, isOwner);

  return {
    server,
    permissions,
    serverId: params.server,
    config: null,
    loadError: null,
    basePath: 'u'
  };
};
