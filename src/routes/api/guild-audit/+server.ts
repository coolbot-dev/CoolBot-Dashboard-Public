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

    const params = new URLSearchParams();
    for (const key of ['limit', 'before', 'entityType', 'entityId', 'actorUserId', 'action', 'source']) {
      const value = url.searchParams.get(key);
      if (value) {
        params.set(key, value);
      }
    }

    const path = `/guilds/${encodeURIComponent(serverId)}/audit${params.toString() ? `?${params.toString()}` : ''}`;
    const response = await apiFetch(
      fetch,
      path,
      session,
      { useV2: true },
      cookies
    );

    if (!response.ok) {
      return json(
        { error: 'Failed to load audit log', statusCode: response.status },
        { status: response.status }
      );
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json({
      success: true,
      data
    });
  } catch (error) {
    console.error('[api/guild-audit]', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
};
