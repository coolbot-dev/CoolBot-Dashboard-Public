import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';
import { AI_DISABLED_MESSAGE, getGuildAiAvailability } from '$lib/server/aiKillSwitch';

export const load: PageServerLoad = async ({ params, locals, parent, fetch, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/analytics`)}`);
  }

  const serverId = params.server;

  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  // Get server, permissions, and owner info from parent layout
  const { server, permissions } = await parent();

  // Enforce analytics access
  enforcePermission(permissions, 'analytics', serverId);

  const [analyticsResult, topUsersResult] = await Promise.allSettled([
    apiFetch(
      fetch,
      `/analytics/guilds/${serverId}`,
      session,
      { useV2: true },
      cookies
    ),
    apiFetch(
      fetch,
      `/analytics/guilds/${serverId}/top?limit=10`,
      session,
      { useV2: true },
      cookies
    )
  ]);

  let guildAnalytics = null;
  let analyticsError = null;
  let topUsers = null;

  if (analyticsResult.status === 'fulfilled') {
    const analyticsResponse = analyticsResult.value;
    if (analyticsResponse.ok) {
      const data = await analyticsResponse.json();
      guildAnalytics = data?.data || data;
    } else {
      analyticsError = `Failed to load analytics data (${analyticsResponse.status})`;
    }
  } else {
    console.error('Failed to load guild analytics:', analyticsResult.reason);
    analyticsError = 'Failed to load analytics data';
  }

  if (topUsersResult.status === 'fulfilled') {
    const topUsersResponse = topUsersResult.value;
    if (topUsersResponse.ok) {
      const data = await topUsersResponse.json();
      const result = data?.data || data;
      if (result?.users && typeof result.users === 'object') {
        topUsers = Object.values(result.users);
      }
    }
  } else {
    console.error('Failed to load top users:', topUsersResult.reason);
  }

  return {
    server,
    serverId,
    guildAnalytics,
    topUsers,
    analyticsError,
    aiGloballyDisabled: (await getGuildAiAvailability(fetch, params.server, session)).disabled,
    aiDisabledReason: AI_DISABLED_MESSAGE,
    basePath: 'u'
  };
};

