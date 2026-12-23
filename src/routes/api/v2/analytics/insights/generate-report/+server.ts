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

    const { serverId, type } = await request.json();
    
    if (!serverId) {
      return json({ error: 'Missing serverId parameter' }, { status: 400 });
    }

    if (!type || (type !== 'WEEKLY' && type !== 'MONTHLY')) {
      return json({ error: 'Type must be WEEKLY or MONTHLY' }, { status: 400 });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s timeout for report generation

    try {
      const response = await apiFetch(
        fetch,
        `/analytics/guilds/${serverId}/insights/generate-report`,
        session,
        {
          useV2: true,
          method: 'POST',
          body: JSON.stringify({ type }),
          signal: controller.signal
        },
        cookies
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        return json({ 
          error: `Failed to generate report`,
          statusCode: response.status 
        }, { status: response.status });
      }

      const data = await ApiResponseHandler.handleResponse(response);
      const report = (data as any)?.data || data;

      return json({ 
        success: true, 
        data: report 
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
    console.error('Error in v2/analytics/insights/generate-report API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};
