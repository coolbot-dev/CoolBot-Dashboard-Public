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

    const { serverId, activityName, startTime, endTime, page = 1, pageSize = 50 } = await request.json();
    
    if (!serverId || !activityName) {
      return json({ error: 'Missing required parameters' }, { status: 400 });
    }

    const params = new URLSearchParams({
      user: session.user.id,
      page: page.toString(),
      pageSize: pageSize.toString()
    });

    if (startTime) params.set('startTime', startTime);
    if (endTime) params.set('endTime', endTime);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const encodedActivityName = encodeURIComponent(activityName);
      const response = await apiFetch(
        fetch,
        `/analytics/guilds/${serverId}/activities/${encodedActivityName}?${params.toString()}`,
        session,
        {
          useV2: true,
          signal: controller.signal
        },
        cookies
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        return json({ 
          error: `Failed to load activity data`,
          statusCode: response.status 
        }, { status: response.status });
      }

      const data = await ApiResponseHandler.handleResponse(response);
      const activityData = (data as any)?.data || data;

      return json({ 
        success: true, 
        data: activityData 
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
    console.error('Error in v2/analytics/activity API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};

