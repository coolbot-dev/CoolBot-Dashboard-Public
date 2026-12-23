import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { hasRsiComparePermission } from '$lib/server/comparePermissions';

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

    if (!(await hasRsiComparePermission(fetch, session, serverId, cookies))) {
      return json({ error: 'Forbidden' }, { status: 403 });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);

    try {
      const bootstrapResponse = await apiFetch(
        fetch,
        `/guilds/bootstrap?guild=${serverId}`,
        session,
        {
          method: 'GET',
          signal: controller.signal
        },
        cookies
      );

      clearTimeout(timeoutId);

      if (!bootstrapResponse.ok) {
        const text = await bootstrapResponse.text();
        return json(
          { error: text || 'Failed to load compare bootstrap data' },
          { status: bootstrapResponse.status }
        );
      }

      const bootstrapData = await ApiResponseHandler.handleResponse<any>(bootstrapResponse);
      const data = bootstrapData?.data ?? bootstrapData ?? {};

      return json({
        success: true,
        data: {
          members: data.members ?? [],
          roles: data.roles ?? [],
          botMember: data.botMember ?? null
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
    console.error('Error in /api/compare/bootstrap:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
};
