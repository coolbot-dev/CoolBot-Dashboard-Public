import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type { CombinedPermissions } from '$lib/permissions';
import { loadMemberWorkspaceData } from '$lib/server/memberWorkspaceLoad';

export const load: PageServerLoad = async ({ params, locals, parent, cookies, fetch }) => {
  const session = await locals.getSession();

  const serverId = params.server?.trim();
  const userId = params.userId?.trim();
  if (!serverId || !userId) throw error(400, 'Missing server or user');

  if (!session?.user?.id) {
    redirect(
      307,
      `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${serverId}/members/${userId}`)}`
    );
  }

  const { server, permissions, isOwner, planSummary, planGating } = await parent();
  const p = permissions as CombinedPermissions | undefined;

  const canWorkspace =
    Boolean(p?.moderationPermissions?.view) ||
    Boolean(p?.analytics && p?.analyticsEnabled) ||
    Boolean(p?.lifecycle);

  if (!canWorkspace) {
    throw error(403, 'You do not have access to the member workspace for this server.');
  }

  const workspace = await loadMemberWorkspaceData({
    fetch,
    session,
    cookies,
    serverId,
    userId,
    server,
    permissions: p ?? null,
    isOwner: Boolean(isOwner),
    planSummary: planSummary ?? null,
    planGating: planGating ?? null
  });

  return {
    session,
    ...workspace,
    permissions,
    /** Whether operator can moderate (acks, executes, etc.). */
    canModerateWs: Boolean(p?.moderationPermissions?.manage ?? p?.moderationManage),
    moderationView: Boolean(p?.moderationPermissions?.view)
  };
};
