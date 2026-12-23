import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

/**
 * GET /api/template/backup-export?guild=:guildId
 * Proxies to CoolBot GET /api/v2/guilds/:guildId/backup/export.
 * Returns the zip file (binary). Caller should use as download (fetch with responseType or follow redirect).
 */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  }

  const guildId = url.searchParams.get('guild');
  if (!guildId) {
    return new Response(JSON.stringify({ error: 'Missing guild parameter' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }

  try {
    const path = `/guilds/${guildId}/backup/export`;
    // Backup build can be slow for large servers; use 2 min timeout so request isn't terminated early
    const timeoutMs = 120_000;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const response = await apiFetch(fetch, path, session, {
      useV2: true,
      signal: controller.signal
    }, cookies);
    clearTimeout(timeoutId);

    if (!response.ok) {
      const errBody = await response.text();
      let errMessage = errBody || 'Export failed';
      try {
        const parsed = JSON.parse(errBody) as { error?: { message?: string }; message?: string };
        errMessage = parsed?.error?.message ?? parsed?.message ?? errMessage;
      } catch {
        errMessage = errBody || errMessage;
      }
      console.error('[api/template/backup-export] backend error:', response.status, errMessage);
      return new Response(JSON.stringify({ error: errMessage }), {
        status: response.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const contentType = response.headers.get('Content-Type') || '';
    if (contentType.includes('application/json')) {
      const errBody = await response.text();
      let errMessage = 'Export failed';
      try {
        const parsed = JSON.parse(errBody) as { error?: { message?: string }; message?: string };
        errMessage = parsed?.error?.message ?? parsed?.message ?? errBody ?? errMessage;
      } catch {
        errMessage = errBody || errMessage;
      }
      console.error('[api/template/backup-export] backend returned 200 with JSON (error):', errMessage);
      return new Response(JSON.stringify({ error: errMessage }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Buffer the full body so we can send a complete response with Content-Length (avoids ERR_INCOMPLETE_CHUNKED_ENCODING when forwarding streams)
    const buffer = await response.arrayBuffer();
    const disposition =
      response.headers.get('Content-Disposition') ||
      `attachment; filename="server-backup-${guildId}-${Date.now()}.zip"`;
    const headers: Record<string, string> = {
      'Content-Type': contentType || 'application/zip',
      'Content-Disposition': disposition,
      'Content-Length': String(buffer.byteLength)
    };

    return new Response(buffer, { status: 200, headers });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Export failed';
    const stack = err instanceof Error ? err.stack : undefined;
    console.error('[api/template/backup-export] proxy threw:', message, stack);
    const isTerminated =
      message === 'terminated' ||
      message.toLowerCase().includes('abort') ||
      (err instanceof Error && err.name === 'AbortError');
    const userMessage = isTerminated
      ? 'Connection closed before the backup finished. The server may have sent the file; try the download again or check your connection.'
      : message;
    return new Response(JSON.stringify({ error: userMessage }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
