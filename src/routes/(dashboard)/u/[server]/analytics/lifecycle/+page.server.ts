import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/analytics/lifecycle`)}`);
  }

  const serverId = params.server;
  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  const { server, permissions } = await parent();
  enforcePermission(permissions, 'analytics', serverId);

  let guildAnalytics = null;
  let analyticsError = null;
  
  try {
    const analyticsResponse = await apiFetch(
      fetch,
      `/analytics/guilds/${serverId}`,
      session,
      { useV2: true },
      cookies
    );

    if (analyticsResponse.ok) {
      const data = await analyticsResponse.json();
      guildAnalytics = data?.data || data;
    } else {
      analyticsError = `Failed to load analytics data (${analyticsResponse.status})`;
    }
  } catch (err) {
    console.error('Failed to load guild analytics:', err);
    analyticsError = 'Failed to load analytics data';
  }

  return {
    server,
    serverId,
    guildAnalytics,
    analyticsError,
    basePath: 'u'
  };
};


