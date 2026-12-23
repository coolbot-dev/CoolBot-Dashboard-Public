import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, url, parent, locals, cookies }) => {
  const parentData = await parent();
  const serverId = params.server || parentData.serverId;
  
  // Get JWT token - generate it from session
  const session = await locals.getSession();
  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }
  
  // Enforce permission: user must have economy permission
  enforcePermission(parentData.permissions, 'economy', serverId, 'u');
  
  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  const type = url.searchParams.get('type') || 'balance';

  try {
    const response = await apiFetch(
      fetch,
      `/economy/leaderboard/${serverId}?type=${type}`,
      session,
      { useV2: true },
      cookies
    );

    if (!response.ok) {
      throw error(response.status, 'Failed to load leaderboard');
    }

    const data = await ApiResponseHandler.handleResponse(response);

    return {
      leaderboard: data,
      type,
      serverId
    };
  } catch (err) {
    console.error('Failed to load economy leaderboard:', err);
    throw error(500, 'Failed to load leaderboard');
  }
};

