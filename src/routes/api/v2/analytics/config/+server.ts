import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

export const GET: RequestHandler = async ({ url, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const serverId = url.searchParams.get('serverId');
    
    if (!serverId) {
      return json({ error: 'Missing serverId parameter' }, { status: 400 });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await apiFetch(
        fetch,
        `/analytics/config/${serverId}`,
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
          error: `Failed to load analytics config`,
          statusCode: response.status 
        }, { status: response.status });
      }

      const data = await ApiResponseHandler.handleResponse(response);
      const config = (data as any)?.data || data;

      return json({ 
        success: true, 
        data: config 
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
    console.error('Error in v2/analytics/config GET API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { serverId, config } = await request.json();
    
    if (!serverId || !config) {
      return json({ error: 'Missing required parameters' }, { status: 400 });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await apiFetch(
        fetch,
        `/analytics/config/${serverId}`,
        session,
        {
          method: 'POST',
          useV2: true,
          extraHeaders: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config),
          signal: controller.signal
        },
        cookies
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        return json({ 
          error: `Failed to update analytics config`,
          statusCode: response.status 
        }, { status: response.status });
      }

      const data = await ApiResponseHandler.handleResponse(response);
      const updatedConfig = (data as any)?.data || data;

      return json({ 
        success: true, 
        data: updatedConfig 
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
    console.error('Error in v2/analytics/config POST API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};

