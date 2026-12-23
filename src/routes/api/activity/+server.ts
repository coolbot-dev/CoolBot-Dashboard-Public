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
        `/guilds/activity?guild=${serverId}`,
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
            error: text || 'Failed to load activity data',
            statusCode: response.status
          },
          { status: response.status }
        );
      }

      const rawData = await ApiResponseHandler.handleResponse(response);

      let members: any[] = [];
      if (Array.isArray(rawData?.members)) {
        members = rawData.members;
      } else if (typeof rawData?.members === 'string') {
        try {
          members = JSON.parse(rawData.members);
        } catch (parseError) {
          console.warn('Failed to parse activity members JSON:', parseError);
          members = [];
        }
      } else if (Array.isArray(rawData)) {
        members = rawData;
      }

      const cutoffDays = Number(rawData?.cutoff_days ?? rawData?.cutoffDays ?? 7);

      return json({
        success: true,
        data: {
          members,
          cutoffDays
        }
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
    console.error('Error in /api/activity:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
};
