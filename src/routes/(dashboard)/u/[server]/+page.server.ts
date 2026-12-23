import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getDefaultServerDashboardPath } from '$lib/dashboard/serverShell';

export const load: PageServerLoad = async ({ params, locals, parent }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }

  const serverId = params.server;

  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  // Get server, permissions, and config from parent layout
  const {
    permissions,
    rosterPermissions,
    pollPermissions,
    rosterShowcaseEnabled,
    rosterVotingEnabled
  } = await parent();

  const destination = getDefaultServerDashboardPath({
    serverId,
    permissions,
    rosterPermissions,
    pollPermissions,
    rosterShowcaseEnabled,
    rosterVotingEnabled
  });

  redirect(302, destination);
};

