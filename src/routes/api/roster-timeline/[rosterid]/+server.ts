import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

function timelinePath(rosterId: string, suffix = ''): string {
  return `/rosters/${encodeURIComponent(rosterId)}/timeline${suffix}`;
}

export const GET: RequestHandler = async ({ params, locals, fetch, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const response = await apiFetch(fetch, timelinePath(params.rosterid), session, { useV2: true }, cookies);
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      return json(
        { error: text || `Failed to load roster timeline (${response.status})` },
        { status: response.status }
      );
    }
    const payload = await ApiResponseHandler.handleResponse<any>(response);
    return json({ success: true, data: payload });
  } catch (error) {
    console.error('[roster-timeline] GET failed:', error);
    return json({ error: 'Failed to load roster timeline' }, { status: 500 });
  }
};

export const POST: RequestHandler = async ({ params, request, locals, fetch, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  const input = await request.json().catch(() => null);
  const label = String(input?.label ?? '').trim();
  const body = String(input?.body ?? '').trim();
  const eventAt = Number(input?.eventAt);

  if (!label || !body) {
    return json({ error: 'Label and details are required.' }, { status: 400 });
  }

  const payload: Record<string, unknown> = { label, body };
  if (Number.isFinite(eventAt) && eventAt > 0) {
    payload.eventAt = eventAt;
  }

  try {
    const response = await apiFetch(
      fetch,
      timelinePath(params.rosterid, '/entries'),
      session,
      { useV2: true, method: 'POST', body: JSON.stringify(payload) },
      cookies
    );
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      return json(
        { error: text || `Timeline entry request failed (${response.status})` },
        { status: response.status }
      );
    }
    const result = await ApiResponseHandler.handleResponse<any>(response);
    return json({ success: true, message: result?.message ?? 'Timeline entry created.' });
  } catch (error) {
    console.error('[roster-timeline] POST failed:', error);
    return json({ error: 'Failed to create timeline entry' }, { status: 500 });
  }
};
