import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { serverId } = await request.json();
    
    if (!serverId) {
      return json({ error: 'Missing required parameters' }, { status: 400 });
    }

    // Fetch top users for the server
    const topUsersResponse = await apiFetch(
      fetch,
      `/analytics/guilds/${serverId}/top`,
      session,
      {},
      cookies
    );

    if (!topUsersResponse.ok) {
      return json({ error: `Failed to load top users (${topUsersResponse.status})` }, { status: topUsersResponse.status });
    }

    const topUsersData = await ApiResponseHandler.handleResponse(topUsersResponse);
    
    // API returns data in users map format (from /top endpoint)
    let topUsers = null;
    if (topUsersData?.users) {
      // Convert users map to array, sorted by position
      const usersMap = topUsersData.users;
      topUsers = Object.values(usersMap).sort((a: any, b: any) => a.position - b.position);
    } else if (topUsersData?.items && Array.isArray(topUsersData.items)) {
      // Fallback for items array format
      topUsers = topUsersData.items;
    }

    return json({ 
      success: true, 
      data: topUsers 
    });

  } catch (error) {
    console.error('Error in analytics-top-users API:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};






























