import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforceModerationView } from '$lib/permissions';

export const load: PageServerLoad = async ({ params, locals, parent, cookies, url }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) throw new Error('Unauthorized');

  const targetUser = url.searchParams.get('user')?.trim();
  if (targetUser) {
    redirect(307, `/u/${params.server}/members/${encodeURIComponent(targetUser)}?tab=moderation`);
  }

  const { server, permissions, isOwner } = await parent();
  enforceModerationView(permissions, params.server, 'u', cookies, isOwner);

  return {
    server,
    permissions,
    serverId: params.server,
    initialUserId: url.searchParams.get('user')?.trim() ?? '',
    memberMap: {},
    channelMap: {},
    loadError: null,
    basePath: 'u'
  };
};
