import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

// Proxy for todos endpoints
export const GET: RequestHandler = async ({ locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const response = await apiFetch(
      fetch,
      '/todos',
      session,
      { useV2: true },
      cookies
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json({ success: true, data });
  } catch (err: any) {
    console.error('[GET /api/todos] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();

    const response = await apiFetch(
      fetch,
      '/todos',
      session,
      {
        useV2: true,
        method: 'POST',
        extraHeaders: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      },
      cookies
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json({ success: true, data });
  } catch (err: any) {
    console.error('[POST /api/todos] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};

export const PATCH: RequestHandler = async ({ request, url, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const id = url.searchParams.get('id');
    if (!id) {
      return json({ error: 'Missing id parameter' }, { status: 400 });
    }

    const body = await request.json();

    const response = await apiFetch(
      fetch,
      `/todos/${id}`,
      session,
      {
        useV2: true,
        method: 'PATCH',
        extraHeaders: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      },
      cookies
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json({ success: true, data });
  } catch (err: any) {
    console.error('[PATCH /api/todos] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};

export const DELETE: RequestHandler = async ({ url, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const id = url.searchParams.get('id');
    if (!id) {
      return json({ error: 'Missing id parameter' }, { status: 400 });
    }

    const response = await apiFetch(
      fetch,
      `/todos/${id}`,
      session,
      {
        useV2: true,
        method: 'DELETE'
      },
      cookies
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json({ success: true, data });
  } catch (err: any) {
    console.error('[DELETE /api/todos] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};
