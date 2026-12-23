import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

export const POST: RequestHandler = async ({ request, url, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const serverId = url.searchParams.get('serverId');
    
    if (!serverId) {
      return json({ error: 'Missing serverId parameter' }, { status: 400 });
    }

    const channelIds = await request.json();
    
    if (!Array.isArray(channelIds) || channelIds.length === 0) {
      return json({ error: 'Channel IDs array is required' }, { status: 400 });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await apiFetch(
        fetch,
        `/analytics/guilds/${serverId}/channels/names`,
        session,
        {
          method: 'POST',
          useV2: true,
          extraHeaders: { 'Content-Type': 'application/json' },
          body: JSON.stringify(channelIds),
          signal: controller.signal
        },
        cookies
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        return json({ 
          error: `Failed to fetch channel names`,
          statusCode: response.status 
        }, { status: response.status });
      }

      const data = await ApiResponseHandler.handleResponse(response);
      const channelNames = (data as any)?.data || data;

      return json({ 
        success: true, 
        data: channelNames 
      });

    } catch (fetchError: any) {
      clearTimeout(timeoutId);
      
      if (fetchError.name === 'AbortError') {
        return json({ error: 'Request timeout' }, { status: 504 });
      }
      
      if (fetchError.message?.includes('fetch')) {
        return json({ error: 'Unable to reach API server' }, { status: 503 });
      }
      
      throw fetchError;
    }

  } catch (error) {
    console.error('Error in v2/analytics/channels/names POST API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};


