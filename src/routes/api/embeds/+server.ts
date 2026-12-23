import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

// Proxy for embed endpoints
export const GET: RequestHandler = async ({ url, locals, request, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get the path from query params (e.g., ?path=/embeds/:embedid)
    const path = url.searchParams.get('path');
    if (!path) {
      return json({ error: 'Missing path parameter' }, { status: 400 });
    }

    // Validate path to prevent path traversal and SSRF attacks
    // Path must start with /embeds or /embeds/ and not contain .. or absolute URLs
    if (!path.startsWith('/embeds')) {
      return json({ error: 'Invalid path: must start with /embeds' }, { status: 400 });
    }
    if (path.includes('..') || path.includes('//') || path.startsWith('http')) {
      return json({ error: 'Invalid path: path traversal and absolute URLs not allowed' }, { status: 400 });
    }

    // Build path with query params (except 'path')
    const queryParams = new URLSearchParams();
    url.searchParams.forEach((value, key) => {
      if (key !== 'path') {
        queryParams.append(key, value);
      }
    });
    
    const fullPath = queryParams.toString() 
      ? `${path}?${queryParams.toString()}`
      : path;

    const response = await apiFetch(
      fetch,
      fullPath,
      session,
      { useV2: true },
      cookies
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json(data);
  } catch (err: any) {
    console.error('[GET /api/embeds] Error:', err);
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
    const path = body.path;
    
    if (!path) {
      return json({ error: 'Missing path in request body' }, { status: 400 });
    }

    // Validate path to prevent path traversal and SSRF attacks
    // Path must start with /embeds or /embeds/ and not contain .. or absolute URLs
    if (!path.startsWith('/embeds')) {
      return json({ error: 'Invalid path: must start with /embeds' }, { status: 400 });
    }
    if (path.includes('..') || path.includes('//') || path.startsWith('http')) {
      return json({ error: 'Invalid path: path traversal and absolute URLs not allowed' }, { status: 400 });
    }

    // Forward the request body (excluding 'path')
    const { path: _, ...requestBody } = body;

    const response = await apiFetch(
      fetch,
      path,
      session,
      {
        useV2: true,
        method: 'POST',
        extraHeaders: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      },
      cookies
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      return json(errorData, { status: response.status });
    }

    const data = await ApiResponseHandler.handleResponse(response);
    return json(data);
  } catch (err: any) {
    console.error('[POST /api/embeds] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};

export const DELETE: RequestHandler = async ({ url, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get the path from query params (e.g., ?path=/embeds/:embedid)
    const path = url.searchParams.get('path');
    if (!path) {
      return json({ error: 'Missing path parameter' }, { status: 400 });
    }

    // Validate path to prevent path traversal and SSRF attacks
    if (!path.startsWith('/embeds')) {
      return json({ error: 'Invalid path: must start with /embeds' }, { status: 400 });
    }
    if (path.includes('..') || path.includes('//') || path.startsWith('http')) {
      return json({ error: 'Invalid path: path traversal and absolute URLs not allowed' }, { status: 400 });
    }

    const response = await apiFetch(
      fetch,
      path,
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
    return json(data);
  } catch (err: any) {
    console.error('[DELETE /api/embeds] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};

