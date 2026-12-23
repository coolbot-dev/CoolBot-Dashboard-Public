import type { PageServerLoad } from './$types';
import { enforceModerationView } from '$lib/permissions';

export const load: PageServerLoad = async ({ params, locals, parent, cookies, fetch, url }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) throw new Error('Unauthorized');

  const { server, permissions, isOwner } = await parent();
  enforceModerationView(permissions, params.server, 'u', cookies, isOwner);

  const user = url.searchParams.get('user');
  const channel = url.searchParams.get('channel');
  const status = url.searchParams.get('status');
  const search = url.searchParams.get('q');

  return {
    server,
    permissions,
    serverId: params.server,
    items: [],
    queryState: {
      user: user ?? '',
      channel: channel ?? '',
      status: status ?? 'all',
      q: search ?? ''
    },
    memberMap: {},
    channelMap: {},
    loadError: null,
    basePath: 'u'
  };
};

