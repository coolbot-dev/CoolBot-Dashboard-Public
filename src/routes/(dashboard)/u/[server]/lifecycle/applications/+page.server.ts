import { redirect } from '@sveltejs/kit';
import { enforcePermission } from '$lib/permissions.js';

export async function load({ params, locals, parent, cookies }) {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    throw new Error('Unauthorized');
  }

  const { permissions } = await parent();
  enforcePermission(permissions, 'lifecycle', params.server);

  redirect(308, `/u/${params.server}/lifecycle/core`);
}
