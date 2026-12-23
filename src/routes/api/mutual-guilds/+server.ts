import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

function parseApiError(errorText: string): string {
  try {
    const parsed = JSON.parse(errorText);
    if (parsed?.error?.message) return parsed.error.message;
    if (parsed?.error) return parsed.error;
  } catch {
    // Keep the raw upstream response when it is not JSON.
  }

  return errorText || 'Failed to fetch mutual guilds';
}

export const GET: RequestHandler = async ({ locals, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const apiPath = '/guilds/mutual';
    const response = await apiFetch(
      fetch,
      apiPath,
      session,
      {},
      cookies
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      const upstreamFailure = {
        status: response.status,
        statusText: response.statusText,
        url: response.url || apiPath,
        bodySlice: errorText.slice(0, 500)
      };

      console.error('[API] Mutual guilds backend error:', upstreamFailure);

      if (response.status >= 500) {
        return json({
          success: false,
          guilds: [],
          error: 'Mutual guilds are temporarily unavailable'
        });
      }

      let errorMessage: unknown = 'Failed to fetch mutual guilds';
      try {
        errorMessage = parseApiError(errorText);
      } catch {
        errorMessage = errorText || errorMessage;
      }

      return json({ error: errorMessage || 'Failed to fetch mutual guilds' }, { status: response.status });
    }

    const guilds = await ApiResponseHandler.handleResponse(response);
    return json({ success: true, guilds });
  } catch (error) {
    console.error('[API] Error fetching mutual guilds:', error);
    return json({
      success: false,
      guilds: [],
      error: 'Mutual guilds are temporarily unavailable'
    });
  }
};
