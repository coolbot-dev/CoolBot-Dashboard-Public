import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, url, locals, parent, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/analytics/activities`)}`);
  }

  const serverId = params.server;

  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  // Get server, permissions, and owner info from parent layout
  const { server, permissions } = await parent();

  // Enforce analytics access
  enforcePermission(permissions, 'analytics', serverId);

  // Parse query parameters
  const activityName = url.searchParams.get('activity');
  const startTime = url.searchParams.get('startTime');
  const endTime = url.searchParams.get('endTime');
  const page = parseInt(url.searchParams.get('page') || '1');
  const pageSize = parseInt(url.searchParams.get('pageSize') || '50');

  // Fetch activity data if activity name is provided
  let activityData = null;
  let activityError = null;
  
  if (activityName) {
    try {
      const queryParams = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString()
      });

      if (startTime) queryParams.set('startTime', startTime);
      if (endTime) queryParams.set('endTime', endTime);

      const encodedActivityName = encodeURIComponent(activityName);
      const activityResponse = await apiFetch(
        fetch,
        `/analytics/guilds/${serverId}/activities/${encodedActivityName}?${queryParams.toString()}`,
        session,
        { useV2: true },
        cookies
      );

      if (activityResponse.ok) {
        const data = await activityResponse.json();
        activityData = data?.data || data;
      } else {
        activityError = `Failed to load activity data (${activityResponse.status})`;
      }
    } catch (err) {
      console.error('Failed to load activity data:', err);
      activityError = 'Failed to load activity data';
    }
  }

  return {
    server,
    serverId,
    activityName,
    activityData,
    activityError,
    startTime,
    endTime,
    basePath: 'u'
  };
};
