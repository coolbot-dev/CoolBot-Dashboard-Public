import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const ssr = false;

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }

  const serverId = params.server;
  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  const { server, permissions } = await parent();
  const hasManageAccess = permissions?.manage === true;

  if (!hasManageAccess) {
    redirect(302, `/u/${serverId}/nothing?permission=audit`);
  }

  return {
    server,
    serverId
  };
};
