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

    const { serverId, hours = 48 } = await request.json();
    
    if (!serverId) {
      return json({ error: 'Missing required parameters' }, { status: 400 });
    }

    // Fetch server events
    const eventsResponse = await apiFetch(
      fetch,
      `/analytics/guilds/${serverId}/events?hours=${hours}`,
      session,
      {},
      cookies
    );

    if (!eventsResponse.ok) {
      return json({ error: `Failed to load server events (${eventsResponse.status})` }, { status: eventsResponse.status });
    }

    const eventsData = await ApiResponseHandler.handleResponse(eventsResponse);
    const serverEvents = (eventsData as any)?.data || eventsData;

    return json({ 
      success: true, 
      data: serverEvents 
    });

  } catch (error) {
    console.error('Error in analytics-server-events API:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};






























