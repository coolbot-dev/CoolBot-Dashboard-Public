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

    const { serverId, page = 1, pageSize = 50, sort = 'score', order = 'desc', minScore, maxScore } = await request.json();
    
    if (!serverId) {
      return json({ error: 'Missing serverId parameter' }, { status: 400 });
    }

    const params = new URLSearchParams({
      user: session.user.id,
      page: page.toString(),
      pageSize: pageSize.toString(),
      sort,
      order
    });

    if (minScore !== undefined) params.set('minScore', minScore.toString());
    if (maxScore !== undefined) params.set('maxScore', maxScore.toString());

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await apiFetch(
        fetch,
        `/analytics/guilds/${serverId}/users?${params.toString()}`,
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
          error: `Failed to load guild users analytics`,
          statusCode: response.status 
        }, { status: response.status });
      }

      const data = await ApiResponseHandler.handleResponse(response);
      const usersData = (data as any)?.data || data;

      return json({ 
        success: true, 
        data: usersData 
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
    console.error('Error in v2/analytics/guild-users API:', error);
    return json({ 
      error: error instanceof Error ? error.message : 'Internal server error' 
    }, { status: 500 });
  }
};

