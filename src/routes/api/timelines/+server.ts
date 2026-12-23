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

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/timelines?guild=${serverId}`,
        session,
        {
          signal: controller.signal
        },
        cookies
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        const text = await response.text();
        return json(
          {
            error: text || 'Failed to load timelines',
            statusCode: response.status
          },
          { status: response.status }
        );
      }

      const data = await ApiResponseHandler.handleResponse(response);
      const timelines = Array.isArray(data) ? data : data?.data || data?.items || [];

      return json({
        success: true,
        data: timelines
      });
    } catch (error: any) {
      clearTimeout(timeoutId);

      if (error?.name === 'AbortError') {
        return json({ error: 'Request timeout' }, { status: 504 });
      }

      if (error?.message?.includes('fetch')) {
        return json({ error: 'Unable to reach API server' }, { status: 503 });
      }

      throw error;
    }
  } catch (error) {
    console.error('Error in /api/timelines:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
};
