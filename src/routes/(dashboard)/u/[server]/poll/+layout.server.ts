import type { LayoutServerLoad } from "./$types";
import { redirect } from "@sveltejs/kit";
import { ApiResponseHandler } from "$lib/apiResponseHandler";
import { apiFetch } from '$lib/server/apiClient';

export const load: LayoutServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();

  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/poll/list`)}`);
  }

  const { server, permissions, pollPermissions, isOwner } = await parent();

  const canCreatePoll = pollPermissions?.canCreate ?? false;
  const canManagePoll = pollPermissions?.canManage ?? false;
  const canViewPoll = (pollPermissions?.canView ?? false) || canCreatePoll || canManagePoll;

  if (!canViewPoll) {
    redirect(302, `/u/${params.server}/nothing?permission=polls`);
  }

  const currentUserDiscordId = await apiFetch(
    fetch,
    `/convert_id`,
    session,
    {},
    cookies
  ).then(async (res) => {
    if (res.ok) {
      const result = await ApiResponseHandler.handleResponse(res);
      return (typeof result === 'string' ? result : String(result)).trim();
    }
    return null;
  }).catch(() => null);

  return {
    server,
    permissions, // from [server] layout - needed for enforcePermission in child pages
    isOwner: isOwner ?? false,
    canCreatePoll,
    canManagePoll,
    canViewPoll,
    currentUserDiscordId,
    serverId: params.server,
    userId: session.user.id,
    userImage: session.user.image,
    userName: session.user.name
  };
};
