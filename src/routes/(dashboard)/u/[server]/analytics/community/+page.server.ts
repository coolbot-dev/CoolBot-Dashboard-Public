import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/analytics/community`)}`);
  }

  const serverId = params.server;

  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  const { server, permissions } = await parent();
  enforcePermission(permissions, 'analytics', serverId);

  let guildAnalytics = null;
  let analyticsError = null;
  let channelNames: Record<string, string> = {};
  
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
      
      // Collect all channel IDs from response times and fetch their names
      const channelIds = new Set<string>();
      if (guildAnalytics?.responseTimes?.channelResponseTimes) {
        Object.keys(guildAnalytics.responseTimes.channelResponseTimes).forEach(id => {
          channelIds.add(id);
        });
      }
      
      // Fetch channel names in bulk
      if (channelIds.size > 0) {
        try {
          const channelNamesResponse = await apiFetch(
            fetch,
            `/analytics/guilds/${serverId}/channels/names`,
            session,
            {
              method: 'POST',
              useV2: true,
              extraHeaders: { 'Content-Type': 'application/json' },
              body: JSON.stringify(Array.from(channelIds))
            },
            cookies
          );
          
          if (channelNamesResponse.ok) {
            const namesData = await channelNamesResponse.json();
            channelNames = namesData?.data || namesData || {};
          }
        } catch (err) {
          console.error('Failed to fetch channel names:', err);
          // Continue without channel names - will show IDs as fallback
        }
      }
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
    channelNames,
    basePath: 'u'
  };
};

