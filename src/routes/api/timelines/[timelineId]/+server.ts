import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

/** Proxies GET /api/v1/guilds/timeline (voice channel timelines are keyed by Discord channel snowflake). */
export const GET: RequestHandler = async ({ params, url, locals, fetch, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const timelineId = params.timelineId;
    const guild = url.searchParams.get('guild');

    if (!timelineId?.trim()) {
      return json({ error: 'Timeline ID is required' }, { status: 400 });
    }
    if (!guild?.trim()) {
      return json({ error: 'guild query parameter is required' }, { status: 400 });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/timeline?timeline=${encodeURIComponent(timelineId.trim())}&guild=${encodeURIComponent(guild.trim())}`,
        session,
        { signal: controller.signal },
        cookies
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        return json({ error: text || 'Failed to load timeline' }, { status: response.status });
      }

      const payload = await ApiResponseHandler.handleResponse<any>(response);
      return json({
        timeline: payload?.timeline ?? null,
        tags: Array.isArray(payload?.tags) ? payload.tags : []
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
    console.error('Error in GET /api/timelines/[timelineId]:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
};

export const DELETE: RequestHandler = async ({ params, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const timelineId = params.timelineId;

    if (!timelineId) {
      return json({ error: 'Timeline ID is required' }, { status: 400 });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await apiFetch(
        fetch,
        `/guilds/timeline?timeline=${timelineId}`,
        session,
        {
          method: 'DELETE',
          signal: controller.signal
        },
        cookies
      );

      clearTimeout(timeoutId);

      if (!response.ok) {
        let message = await response.text();
        if (!message) {
          try {
            const parsed = await ApiResponseHandler.handleResponse(response);
            message = parsed?.message || parsed?.error || '';
          } catch (parseErr) {
            message = '';
          }
        }
        return json(
          { error: message || 'Failed to delete timeline' },
          { status: response.status }
        );
      }

      return json({ success: true });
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
    console.error('Error deleting timeline:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
};
