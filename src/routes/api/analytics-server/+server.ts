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

    // Fetch server analytics with timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

    try {
      const analyticsResponse = await apiFetch(
        fetch,
        `/analytics/guilds/${serverId}`,
        session,
        {
          useV2: true,
          signal: controller.signal
        },
        cookies
      );

      clearTimeout(timeoutId);

      if (!analyticsResponse.ok) {
        // Return appropriate status code so client can handle it
        return json({ 
          error: `Failed to load analytics data`,
          statusCode: analyticsResponse.status 
        }, { status: analyticsResponse.status });
      }

      const analyticsData = await ApiResponseHandler.handleResponse(analyticsResponse);
      const serverAnalytics = (analyticsData as any)?.data || analyticsData;

      return json({ 
        success: true, 
        data: serverAnalytics 
      });

    } catch (fetchError: any) {
      clearTimeout(timeoutId);
      
      // Handle timeout
      if (fetchError.name === 'AbortError') {
        return json({ error: 'Request timeout' }, { status: 504 });
      }
      
      // Handle network errors
      if (fetchError.message?.includes('fetch')) {
        return json({ error: 'Unable to reach API server' }, { status: 503 });
      }
      
      throw fetchError;
    }

  } catch (error) {
    console.error('Error in analytics-server API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};
















