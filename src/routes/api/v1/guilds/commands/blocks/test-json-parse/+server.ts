import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

// Proxy for test-json-parse endpoint
export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();

    // Forward the request to the backend API v1 endpoint
    const response = await apiFetch(
      fetch,
      '/guilds/commands/blocks/test-json-parse',
      session,
      {
        method: 'POST',
        extraHeaders: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      },
      cookies
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json(data);
  } catch (err: any) {
    console.error('[POST /api/v1/guilds/commands/blocks/test-json-parse] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};

