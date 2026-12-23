import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
export const GET: RequestHandler = async ({ params, locals, fetch, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });
  if (!/^\d{17,20}$/.test(params.server) || !/^[a-f0-9-]{36}$/.test(params.jobId)) return json({ error: 'Invalid export' }, { status: 400 });
  const response = await apiFetch(fetch, `/guilds/${params.server}/admin/export/${params.jobId}/download`, session, { useV2: true }, cookies);
  return new Response(response.body, { status: response.status, headers: {
    'Content-Type': response.headers.get('content-type') ?? 'application/octet-stream',
    ...(response.ok ? { 'Content-Disposition': `attachment; filename="guild-${params.server}.coolbot-guild"` } : {}),
    'Cache-Control': 'no-store'
  } });
};
