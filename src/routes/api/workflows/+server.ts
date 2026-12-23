import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

// Proxy for workflow endpoints
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const path = url.searchParams.get('path');
    if (!path) {
      return json({ error: 'Missing path parameter' }, { status: 400 });
    }

    // Validate path
    if (!path.startsWith('/workflows')) {
      return json({ error: 'Invalid path: must start with /workflows' }, { status: 400 });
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

    try {
      const data = await ApiResponseHandler.handleResponse(response);
      return json(data);
    } catch (err: any) {
      // handleResponse throws for standardized error responses - return them as proper error responses
      console.error('[GET /api/workflows] Error from handleResponse:', err);
      // Try to get the original response body if possible
      const errorText = err.message || 'Internal server error';
      return json({ error: errorText }, { status: 500 });
    }
  } catch (err: any) {
    console.error('[GET /api/workflows] Error:', err);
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

    // Validate path
    if (!path.startsWith('/workflows')) {
      return json({ error: 'Invalid path: must start with /workflows' }, { status: 400 });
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
    console.error('[POST /api/workflows] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};

export const DELETE: RequestHandler = async ({ url, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const path = url.searchParams.get('path');
    if (!path) {
      return json({ error: 'Missing path parameter' }, { status: 400 });
    }

    // Validate path
    if (!path.startsWith('/workflows')) {
      return json({ error: 'Invalid path: must start with /workflows' }, { status: 400 });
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
      // If the backend returns a standardized error response, forward it
      if (ApiResponseHandler.isStandardizedResponse(errorData) && !errorData.success) {
        return json(errorData, { status: response.status });
      }
      // Otherwise, wrap the error
      return json({ success: false, error: { message: errorData.error || 'Unknown error' } }, { status: response.status });
    }

    try {
      const data = await ApiResponseHandler.handleResponse(response);
      return json(data);
    } catch (err: any) {
      // handleResponse throws for standardized error responses - return them as proper error responses
      console.error('[DELETE /api/workflows] Error from handleResponse:', err);
      const errorText = err.message || 'Internal server error';
      return json({ error: errorText }, { status: 500 });
    }
  } catch (err: any) {
    console.error('[DELETE /api/workflows] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};

