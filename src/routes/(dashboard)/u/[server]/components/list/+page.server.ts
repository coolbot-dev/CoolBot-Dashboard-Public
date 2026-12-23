import type { PageServerLoad } from "./$types";
import { enforcePermission } from '$lib/permissions';
import { error } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }

  // Get permissions and owner info from parent layout
  const { permissions } = await parent();

  // Enforce permission: user must have manage permission
  enforcePermission(permissions, 'manage', params.server);

  // All data comes from layout - components will be loaded client-side
  return {};
};



