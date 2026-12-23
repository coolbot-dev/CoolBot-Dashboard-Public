import { json } from '@sveltejs/kit';
import { apiFetch } from '$lib/server/apiClient';
import type { RequestHandler } from './$types';

const proxy: RequestHandler = async ({ request, params, locals, fetch }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) return json({ success: false, error: { message: 'Sign in to continue.' } }, { status: 401 });
  const path = params.path ?? '';
  if (!/^\d{1,22}$/.test(params.guild) || !/^(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?$/.test(path) || path.length > 220)
    return json({ success: false, error: { message: 'Invalid voice request.' } }, { status: 400 });
  if (request.method !== 'GET' && request.headers.get('origin') !== new URL(request.url).origin)
    return json({ success: false, error: { message: 'Invalid request origin.' } }, { status: 403 });
  const body = ['POST','PUT'].includes(request.method) ? await request.text() : undefined;
  if (body && body.length > 32768) return json({ success: false, error: { message: 'Setup is too large.' } }, { status: 413 });
  try {
    const before = new URL(request.url).searchParams.get('before');
    if (before && !/^\d{1,16}$/.test(before)) return json({success:false,error:{message:'Invalid activity cursor.'}},{status:400});
    const response = await apiFetch(fetch, `/voice-coordination/${params.guild}${path ? `/${path}` : ''}${before?`?before=${before}`:''}`, session, { useV2: true, method: request.method, ...(body ? { body } : {}) });
    return json(await response.json(), { status: response.status, headers: { 'Cache-Control': 'no-store' } });
  } catch { return json({ success: false, error: { message: 'Could not reach CoolBot. Try again.' } }, { status: 502 }); }
};
export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const DELETE = proxy;
