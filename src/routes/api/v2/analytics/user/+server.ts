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

    const { serverId, userId } = await request.json();
    
    if (!serverId || !userId) {
      return json({ error: 'Missing required parameters' }, { status: 400 });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await apiFetch(
        fetch,
        `/analytics/users/${serverId}/${userId}`,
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
          error: `Failed to load user analytics`,
          statusCode: response.status 
        }, { status: response.status });
      }

      const data = await ApiResponseHandler.handleResponse(response);
      const userAnalytics = (data as any)?.data || data;

      return json({ 
        success: true, 
        data: userAnalytics 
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
    console.error('Error in v2/analytics/user API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};

