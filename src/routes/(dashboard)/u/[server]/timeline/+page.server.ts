import type { PageServerLoad } from './$types';
import { fail } from '@sveltejs/kit';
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
    // Fetch timelines
    const timelineResponse = await apiFetch(
      fetch,
      `/guilds/timelines?guild=${params.server}`,
      session,
      {},
      cookies
    );

    if (!timelineResponse.ok) {
      throw new Error(`Failed to fetch timelines: ${timelineResponse.status}`);
    }

    const timelines = await ApiResponseHandler.handleResponse(timelineResponse);
    
    return {
      timelines: Array.isArray(timelines) ? timelines : [],
      serverId: params.server,
      server,
      permissions,
      basePath: "u"
    };
  } catch (error) {
    return {
      timelines: [],
      serverId: params.server,
      server,
      permissions,
      error: error instanceof Error ? error.message : 'Failed to fetch timelines',
      basePath: "u"
    };
  }
};

export const actions = {
  delete: async ({ request, params, locals, cookies }) => {
    const session = await locals.getSession();
    
    if (!session?.user?.id) {
      return fail(401, { error: 'Unauthorized' });
    }

    const formData = await request.formData();
    const timelineId = formData.get('timelineId');
    
    if (!timelineId) {
      return fail(400, { error: 'Timeline ID is required' });
    }

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/timeline?timeline=${timelineId}`,
        session,
        {
          method: 'DELETE',
          extraHeaders: { 'Content-Type': 'application/json' }
        },
        cookies
      );

      if (!response.ok) {
        let errorData = {};
        try {
          errorData = await ApiResponseHandler.handleResponse(response);
        } catch (e) {
          errorData = {};
        }
        return fail(response.status, {
          error: errorData.message || `Failed to delete timeline: ${response.status}`
        });
      }

      return { success: true };
    } catch (error) {
      return fail(500, { error: 'Internal server error' });
    }
  }
};

