import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

export const POST: RequestHandler = async ({ request, locals, url, cookies }) => {
  try {
    const session = await locals.getSession();
    
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const guildId = url.searchParams.get('guild');
    const body = await request.json();

    if (!guildId) {
      return json({ error: 'Guild ID is required' }, { status: 400 });
    }

    if (!body || Object.keys(body).length === 0) {
      return json({ error: 'No nickname updates provided' }, { status: 400 });
    }

    // Forward to backend API
    const response = await apiFetch(
      fetch,
      `/guilds/members/nicknames?guild=${guildId}`,
      session,
      {
        method: 'POST',
        extraHeaders: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      },
      cookies
    );

    const result = await response.json();

    if (!response.ok) {
      // Extract message from API error response format
      const errorMsg = result?.message || result?.error || 'Failed to update nicknames';
      return json({ error: errorMsg }, { status: response.status });
    }

    return json(result);

  } catch (error) {
    console.error('Error in bulk-nicknames API:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};

