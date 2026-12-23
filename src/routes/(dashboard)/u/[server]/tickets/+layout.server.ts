import type { LayoutServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

export const load: LayoutServerLoad = async ({ params, locals, parent, cookies }) => {
  const { session, server, permissions, isOwner } = await parent();

  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/tickets`)}`);
  }

  const ticketPermissions = permissions?.ticketPermissions ?? {
    view: false,
    manage: false,
    configure: false
  };

  if (!ticketPermissions.view) {
    redirect(302, `/u/${params.server}/nothing?permission=tickets`);
  }

  let currentUserDiscordId: string | null = null;
  let ticketManagers: any[] = [];

  const contextRes = await apiFetch(
    fetch,
    `/guilds/${params.server}/tickets/context`,
    session,
    { useV2: true },
    cookies
  );
  if (contextRes.ok) {
    try {
      const result = await ApiResponseHandler.handleResponse(contextRes);
      const data = (result as any)?.data ?? result;
      currentUserDiscordId = data?.discordId != null ? String(data.discordId).trim() : null;
      ticketManagers = Array.isArray(data?.managers) ? data.managers : [];
    } catch (error) {
      console.warn('Failed to parse tickets context', error);
    }
  }

  return {
    server,
    permissions,
    isOwner: isOwner ?? false,
    serverId: params.server,
    userId: session.user.id,
    currentUserDiscordId,
    ticketManagers,
    canViewTickets: ticketPermissions.view === true,
    canManageTickets: ticketPermissions.manage === true,
    canConfigureTickets: ticketPermissions.configure === true
  };
};
