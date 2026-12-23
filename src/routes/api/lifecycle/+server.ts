import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

const LIFECYCLE_PATH_RE = /^\/guilds\/[^/]+\/lifecycle(?:$|\/.*)$/;

function validatePath(path: string): boolean {
  if (!path || typeof path !== 'string') return false;
  const trimmed = path.trim();
  if (!LIFECYCLE_PATH_RE.test(trimmed)) return false;
  if (trimmed.includes('..') || trimmed.includes('//') || trimmed.startsWith('http')) return false;
  return true;
}

export const GET: RequestHandler = async ({ url, locals, cookies, fetch }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const path = url.searchParams.get('path');
    if (!path || !validatePath(path)) {
      return json({ error: 'Invalid path' }, { status: 400 });
    }

    const response = await apiFetch(fetch, path, session, { useV2: true }, cookies);
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json(data);
  } catch (error: any) {
    console.error('[GET /api/lifecycle] Error:', error);
    return json(
      { success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
};

export const POST: RequestHandler = async ({ request, locals, cookies, fetch }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const path = body.path;
    if (!path || !validatePath(path)) {
      return json({ error: 'Invalid path' }, { status: 400 });
    }

    const { path: _ignored, ...rest } = body;
    const response = await apiFetch(
      fetch,
      path,
      session,
      {
        useV2: true,
        method: 'POST',
        body: JSON.stringify(Object.keys(rest).length ? rest : {}),
        extraHeaders: { 'Content-Type': 'application/json' }
      },
      cookies
    );
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json(data);
  } catch (error: any) {
    console.error('[POST /api/lifecycle] Error:', error);
    return json(
      { success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
};

export const DELETE: RequestHandler = async ({ url, locals, cookies, fetch }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const path = url.searchParams.get('path');
    if (!path || !validatePath(path)) {
      return json({ error: 'Invalid path' }, { status: 400 });
    }

    const response = await apiFetch(fetch, path, session, { useV2: true, method: 'DELETE' }, cookies);
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json(data);
  } catch (error: any) {
    console.error('[DELETE /api/lifecycle] Error:', error);
    return json(
      { success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
};
