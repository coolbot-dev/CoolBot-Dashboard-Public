import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { adminApiSections } from '$lib/admin/guildAdministration';

const proxy: RequestHandler = async ({ params, request, locals, fetch, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) return json({ error: { message: 'Sign in to continue' } }, { status: 401 });
  if (!adminApiSections.has(params.section) || !/^\d{17,20}$/.test(params.server)) return json({ error: { message: 'Unknown administration page' } }, { status: 404 });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const body = request.method === 'PATCH' ? await request.text() : undefined;
    if (body && body.length > 300_000) return json({ error: { message: 'Request is too large' } }, { status: 413 });
    const upstream = await apiFetch(fetch, `/guilds/${params.server}/admin/${params.section}`, session,
      { method: request.method, useV2: true, body, signal: controller.signal }, cookies);
    const payload = await upstream.json();
    return json(payload, { status: upstream.status, headers: { 'Cache-Control': 'no-store' } });
  } catch (cause) {
    const timeout = cause instanceof Error && cause.name === 'AbortError';
    return json({ error: { message: timeout ? 'The request timed out. Reload to check whether it completed.' : 'Unable to reach CoolBot. Your draft has been kept.' } }, { status: timeout ? 504 : 502 });
  } finally { clearTimeout(timer); }
};
export const GET = proxy;
export const PATCH = proxy;
