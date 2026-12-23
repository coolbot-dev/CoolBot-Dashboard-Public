import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

// Proxy for guild roles endpoint
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const guild = url.searchParams.get('guild');
    if (!guild) {
      return json({ error: 'Missing guild parameter' }, { status: 400 });
    }

    // Use /guilds/roles endpoint (returns roles wrapped in data.members)
    const path = `/guilds/roles?guild=${guild}&user=${session.user.id}`;
    const response = await apiFetch(
      fetch,
      path,
      session,
      { method: 'POST' },
      cookies
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json(data);
  } catch (err: any) {
    console.error('[GET /api/guilds/roles] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};

export const POST: RequestHandler = async ({ url, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const guild = url.searchParams.get('guild');
    if (!guild) {
      return json({ error: 'Missing guild parameter' }, { status: 400 });
    }

    // Use /guilds/roles endpoint (returns roles wrapped in data.members)
    const path = `/guilds/roles?guild=${guild}&user=${session.user.id}`;
    const response = await apiFetch(
      fetch,
      path,
      session,
      { method: 'POST' },
      cookies
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json(data);
  } catch (err: any) {
    console.error('[POST /api/guilds/roles] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};

