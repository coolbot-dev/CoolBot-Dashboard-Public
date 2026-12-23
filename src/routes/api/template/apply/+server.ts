import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

/**
 * POST /api/template/apply?guild=:guildId
 * Body: raw JSON (Xenon data or wrapper with .data).
 * Proxies to CoolBot POST /api/v2/guilds/:guildId/template/apply.
 */
export const POST: RequestHandler = async ({ url, request, locals, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  const guildId = url.searchParams.get('guild');
  if (!guildId) {
    return json({ error: 'Missing guild parameter' }, { status: 400 });
  }

  let body: string;
  try {
    body = await request.text();
  } catch {
    return json({ error: 'Invalid request body' }, { status: 400 });
  }

  try {
    const response = await apiFetch(fetch, `/guilds/${guildId}/template/apply`, session, {
      method: 'POST',
      body,
      useV2: true
    }, cookies);

    if (!response.ok) {
      const errBody = await response.text();
      return json(
        { error: errBody || 'Apply failed', code: response.status },
        { status: response.status }
      );
    }

    const data = await ApiResponseHandler.handleResponse(response);
    const payload = (data as any)?.data ?? data;
    return json({ success: true, data: payload });
  } catch (err) {
    console.error('[api/template/apply]', err);
    return json(
      { error: err instanceof Error ? err.message : 'Apply failed' },
      { status: 500 }
    );
  }
};
