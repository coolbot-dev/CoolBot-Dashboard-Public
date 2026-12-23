import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';

export const load: PageServerLoad = async ({ params, url, locals, parent, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }

  const serverId = params.server;
  const embedId = url.searchParams.get('id') || null;
  const isCreate = url.searchParams.get('create') === 'true' || !embedId;

  // Get permissions and owner info from parent layout
  const { permissions } = await parent();

  // Enforce permission: user must have manage permission
  enforcePermission(permissions, 'manage', serverId);

  return {
    serverId,
    embedId: embedId || null,
    isCreate
  };
};



