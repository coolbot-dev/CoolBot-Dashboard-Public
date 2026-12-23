import type { PageServerLoad } from './$types';
import { enforceModerationView } from '$lib/permissions';

export const load: PageServerLoad = async ({ params, locals, parent, cookies, fetch }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    throw new Error('Unauthorized');
  }

  const { server, permissions, isOwner } = await parent();
  enforceModerationView(permissions, params.server, 'u', cookies, isOwner);

  return {
    serverId: params.server,
    server,
    permissions,
    basePath: 'u',
    context: null,
    cases: [],
    reports: []
  };
};

