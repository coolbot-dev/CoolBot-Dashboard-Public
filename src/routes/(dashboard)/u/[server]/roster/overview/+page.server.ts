import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ params, locals, parent }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/roster/overview`)}`);
  }

  // Get permissions from parent layout (create is sufficient; manage is not required)
  const { canCreateRoster, canManageRoster, server } = await parent();

  if (!canCreateRoster && !canManageRoster) {
    redirect(302, `/u/${params.server}/nothing?permission=rosters`);
  }

  // Return basic data - heavy data (full rosters) will be loaded client-side
  return {
    serverId: params.server,
    server,
    basePath: 'u',
    userId: session.user.id
  };
};

