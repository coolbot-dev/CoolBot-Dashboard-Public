import type { LayoutServerLoad } from "./$types";
import { redirect } from "@sveltejs/kit";
import { ApiResponseHandler } from "$lib/apiResponseHandler";
import { apiFetch } from '$lib/server/apiClient';
import { authDebug } from '$lib/server/authDebug';

export const load: LayoutServerLoad = async ({ params, locals, parent, cookies }) => {
  const startedAt = Date.now();
  const recordTiming = (locals as any).recordTiming as
    | ((name: string, dur: number, desc?: string) => void)
    | undefined;

  // Get server, config, permissions, roster permissions, and isOwner from parent layout (already cached!)
  const parentStart = Date.now();
  const parentData = await parent();
  const { session, server, config, permissions, rosterPermissions, isOwner } = parentData;
  recordTiming?.('roster_parent', Date.now() - parentStart, 'roster_parent_load');

  if (!session?.user?.id) {
    const callbackUrl = `/u/${params.server}/roster`;
    authDebug.redirectToSignIn(`/u/${params.server}/roster`, callbackUrl);
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }

  const canViewRoster = rosterPermissions?.canView ?? false;
  const canCreateRoster = rosterPermissions?.canCreate ?? false;
  const canManageRoster = rosterPermissions?.canManage ?? false;

  if (!canViewRoster && !canCreateRoster && !canManageRoster) {
    redirect(302, `/u/${params.server}/nothing?permission=rosters`);
  }

  // Roster context supplies the Discord ID and staff list for the UI.
  const rosterFetchStart = Date.now();
  let currentUserDiscordId: string | null = null;
  let rosterManagers: any[] = [];
  const rosterContextRes = await apiFetch(
    fetch,
    `/guilds/${params.server}/rosters/context`,
    session,
    { useV2: true },
    cookies
  );
  if (rosterContextRes.ok) {
    try {
      const result = await ApiResponseHandler.handleResponse(rosterContextRes);
      const data = (result as any)?.data ?? result;
      currentUserDiscordId = data?.discordId != null ? String(data.discordId).trim() : null;
      rosterManagers = Array.isArray(data?.managers) ? data.managers : [];
    } catch (e) {
      console.error('Error parsing roster context:', e);
    }
  }
  recordTiming?.('roster_extras_fetch', Date.now() - rosterFetchStart, 'roster_context');

  const total = Date.now() - startedAt;
  recordTiming?.('roster_layout_load', total, 'roster_layout_total');

  return {
    server,
    config,
    permissions,
    isOwner: isOwner ?? false,
    canCreateRoster,
    canManageRoster,
    canViewRoster,
    currentUserDiscordId,
    rosterManagers,
    basePath: "u",
    userId: session.user.id,
    userImage: session.user.image,
    userName: session.user.name,
    serverId: params.server,
    apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:8080',
    servers: Array.isArray(parentData?.servers) ? parentData.servers : []
  };
};

