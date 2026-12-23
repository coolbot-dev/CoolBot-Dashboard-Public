import type { PageServerLoad } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { enforcePermission } from "$lib/permissions.js";
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    throw new Error("Unauthorized");
  }

  // Get server, permissions, and owner info from parent layout
  const { server, permissions } = await parent();

  // Enforce permission: user must have timelines permission
  enforcePermission(permissions, 'timelines', params.server);

  try {
    // Fetch specific timeline
    const timelineResponse = await apiFetch(
      fetch,
      `/guilds/timeline?timeline=${params.timelineid}&guild=${params.server}`,
      session,
      {},
      cookies
    );

    if (!timelineResponse.ok) {
      throw new Error(`Failed to fetch timeline: ${timelineResponse.status}`);
    }

    const payload = await ApiResponseHandler.handleResponse<any>(timelineResponse);
    
    return {
      timeline: payload?.timeline || null,
      tags: Array.isArray(payload?.tags) ? payload.tags : [],
      serverId: params.server,
      timelineId: params.timelineid,
      server,
      permissions,
      basePath: "u"
    };
  } catch (error) {
    return {
      timeline: null,
      tags: [],
      serverId: params.server,
      timelineId: params.timelineid,
      server,
      permissions,
      error: error instanceof Error ? error.message : 'Failed to fetch timeline',
      basePath: "u"
    };
  }
};

