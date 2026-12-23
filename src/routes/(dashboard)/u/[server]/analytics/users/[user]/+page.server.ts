import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/analytics/users/${params.user}`)}`);
  }

  const serverId = params.server;
  const userId = params.user;

  if (!serverId || !userId) {
    throw error(400, 'Server ID and User ID are required');
  }

  // Get server, permissions, and owner info from parent layout
  const { server, permissions } = await parent();

  // Enforce analytics access
  enforcePermission(permissions, 'analytics', serverId);

  // Fetch user analytics
  let userAnalytics = null;
  let analyticsError = null;
  
  try {
    const analyticsResponse = await apiFetch(
      fetch,
      `/analytics/users/${serverId}/${userId}`,
      session,
      { useV2: true },
      cookies
    );

    if (analyticsResponse.ok) {
      const data = await analyticsResponse.json();
      userAnalytics = data?.data || data;
    } else {
      const errorText = await analyticsResponse.text();
      console.error('[User Analytics] API error response:', analyticsResponse.status, errorText);
      analyticsError = `Failed to load user analytics (${analyticsResponse.status})`;
    }
  } catch (err) {
    console.error('Failed to load user analytics:', err);
    analyticsError = 'Failed to load user analytics';
  }

  // Fetch user events
  let userEvents = null;
  
  try {
    const eventsResponse = await apiFetch(
      fetch,
      `/analytics/users/${serverId}/${userId}/events`,
      session,
      { useV2: true },
      cookies
    );

    if (eventsResponse.ok) {
      const data = await eventsResponse.json();
      userEvents = data?.data || data;
    }
  } catch (err) {
    console.error('Failed to load user events:', err);
  }

  // Fetch user sessions
  let userSessions = null;
  
  try {
    const sessionsResponse = await apiFetch(
      fetch,
      `/analytics/users/${serverId}/${userId}/sessions`,
      session,
      { useV2: true },
      cookies
    );

    if (sessionsResponse.ok) {
      const data = await sessionsResponse.json();
      const result = data?.data || data;
      userSessions = result?.sessions || result;
    }
  } catch (err) {
    console.error('Failed to load user sessions:', err);
  }

  // Fetch user profile from bulk-members
  let userProfile = null;
  try {
    const requestBody = {
      serverId: serverId,
      memberIds: [userId]
    };
    
    const memberResponse = await fetch(`/api/bulk-members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });

    if (memberResponse.ok) {
      const memberData = await memberResponse.json();
      
      if (memberData?.data) {
        // Try direct lookup by userId first
        if (memberData.data[userId]) {
          userProfile = memberData.data[userId];
        } else {
          // Fallback to first member in the object
          const members = Object.values(memberData.data);
          if (members.length > 0) {
            userProfile = members[0] as any;
          }
        }
      }
      
      if (!userProfile) {
        console.warn('[User Analytics] No user profile found in bulk-members response:', {
          userId,
          hasData: !!memberData?.data,
          dataKeys: memberData?.data ? Object.keys(memberData.data) : []
        });
      }
    } else {
      const errorText = await memberResponse.text();
      console.error('[User Analytics] Bulk-members error response:', {
        status: memberResponse.status,
        error: errorText.substring(0, 500)
      });
    }
  } catch (err) {
    console.error('[User Analytics] Failed to load user profile:', err);
  }

  // Fetch analytics config for point values
  let analyticsConfig = null;
  try {
    const configResponse = await apiFetch(
      fetch,
      `/analytics/config/${serverId}`,
      session,
      { useV2: true },
      cookies
    );

    if (configResponse.ok) {
      const data = await configResponse.json();
      analyticsConfig = data?.data || data;
    }
  } catch (err) {
    console.error('Failed to load analytics config:', err);
  }

  return {
    server,
    serverId,
    userId,
    userAnalytics,
    userEvents,
    userSessions,
    userProfile,
    analyticsConfig,
    analyticsError,
    basePath: 'u'
  };
};

