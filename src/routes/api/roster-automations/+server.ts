import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

const proxy: RequestHandler = async ({ request, url, locals, cookies, fetch }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) return json({ error: 'Sign in to manage automations.' }, { status: 401 });
  const guild = url.searchParams.get('guild') ?? '';
  const id = url.searchParams.get('id');
  if (!/^\d{1,22}$/.test(guild) || (id && !/^[a-zA-Z0-9_-]{1,64}$/.test(id))) return json({ error: 'Invalid server or automation.' }, { status: 400 });
  try {
    const response = await apiFetch(fetch, `/roster-automations/${guild}${id ? `/${id}` : ''}`, session, {
      useV2: true, method: request.method,
      ...(request.method === 'POST' ? { body: await request.text() } : {})
    }, cookies);
    const body = await response.json().catch(() => ({ error: 'The automation service returned an invalid response.' }));
    return json(body, { status: response.status });
  } catch {
    return json({ error: 'Could not reach the automation service. Try again.' }, { status: 502 });
  }
};
export const GET = proxy;
export const POST = proxy;
export const DELETE = proxy;
