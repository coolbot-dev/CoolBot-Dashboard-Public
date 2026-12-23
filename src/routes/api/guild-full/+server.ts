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
      return json({ error: 'Missing serverId parameter' }, { status: 400 });
    }

    // Fetch full server data with channels and roles
    const fullServerResponse = await apiFetch(
      fetch,
      `/guilds/guild?guild=${serverId}`,
      session,
      {},
      cookies
    );

    if (!fullServerResponse.ok) {
      return json({ error: 'Failed to fetch server data' }, { status: fullServerResponse.status });
    }

    const fullServer = await ApiResponseHandler.handleResponse(fullServerResponse);
    
    return json({
      success: true,
      data: {
        textChannels: fullServer.textChannels || [],
        voiceChannels: fullServer.voiceChannels || [],
        categoryChannels: fullServer.categoryChannels || [],
        forumChannels: fullServer.forumChannels || [],
        channels: fullServer.channels || [],
        roles: fullServer.roles || []
      }
    });
  } catch (error) {
    console.error('Error in guild-full API:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};






