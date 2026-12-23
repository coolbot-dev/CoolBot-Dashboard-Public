import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { enforcePermission } from '$lib/permissions';

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();

  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/misc/templates`)}`);
  }

  const { server, config, permissions } = await parent();

  // Require Manage Server for backup/templates
  enforcePermission(permissions, 'manage', params.server);

  return {
    server,
    config,
    permissions,
    serverId: params.server,
    userId: session.user.id
  };
};
