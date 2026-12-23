import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

/**
 * GET /api/template/export?guild=:guildId&wrap=true|false
 * Proxies to CoolBot GET /api/v2/guilds/:guildId/template/export.
 * Returns Xenon-compatible template JSON. wrap=true returns envelope with version, schema, data.
 */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  const guildId = url.searchParams.get('guild');
  if (!guildId) {
    return json({ error: 'Missing guild parameter' }, { status: 400 });
  }

  try {
    const wrap = url.searchParams.get('wrap') === 'true';
    const path = `/guilds/${guildId}/template/export${wrap ? '?wrap=true' : ''}`;
    const response = await apiFetch(fetch, path, session, { useV2: true }, cookies);

    if (!response.ok) {
      const errBody = await response.text();
      return json(
        { error: errBody || 'Export failed', code: response.status },
        { status: response.status }
      );
    }

    const data = await ApiResponseHandler.handleResponse(response);
    const payload = (data as any)?.data ?? data;
    return json({ success: true, data: payload });
  } catch (err) {
    console.error('[api/template/export]', err);
    return json(
      { error: err instanceof Error ? err.message : 'Export failed' },
      { status: 500 }
    );
  }
};

/**
 * POST /api/template/export?guild=:guildId
 * Same as GET; some clients prefer POST for export.
 */
export const POST: RequestHandler = async (ctx) => {
  return GET(ctx);
};
