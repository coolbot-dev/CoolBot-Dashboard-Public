import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { guildId } = await request.json();
  
  if (!guildId) {
    return json({ error: 'Guild ID is required' }, { status: 400 });
  }

  try {
    const discordIdRes = await apiFetch(
      fetch,
      '/convert_id',
      session,
      {},
      cookies
    );

    if (!discordIdRes.ok) {
      console.error('[API] Failed to convert user ID:', discordIdRes.status);
      return json({ error: 'Failed to fetch Discord ID for user' }, { status: 500 });
    }

    const discordIdRaw = await ApiResponseHandler.handleResponse(discordIdRes);
    let discordId: string;
    if (typeof discordIdRaw === 'string') {
      discordId = discordIdRaw.trim();
    } else if (discordIdRaw && typeof discordIdRaw === 'object' && discordIdRaw.data) {
      discordId = String(discordIdRaw.data).trim();
    } else {
      discordId = String(discordIdRaw).trim();
    }

    if (!discordId || discordId === 'invalid') {
      console.error('[API] Invalid Discord ID');
      return json({ error: 'Discord ID not found for user' }, { status: 500 });
    }

    const apiUrl = `/guilds/commands?guild=${guildId}&member=${discordId}`;
    const response = await apiFetch(
      fetch,
      apiUrl,
      session,
      {},
      cookies
    );

    if (!response.ok) {
      const errorData = await ApiResponseHandler.handleResponse(response);
      console.error('[API] Backend error:', errorData);
      return json({ error: errorData || 'Failed to fetch guild commands' }, { status: response.status });
    }

    const commands = await ApiResponseHandler.handleResponse(response);
    return json({ success: true, commands });
  } catch (error) {
    console.error('[API] Error fetching guild commands:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};
