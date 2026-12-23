import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

function isValidApiKeysPath(path: string): boolean {
  return path.startsWith('/apikeys') && !path.includes('..') && !path.includes('//') && !path.startsWith('http');
}

function extractGuildIdFromPath(path: string): string | null {
  const byGuildMatch = path.match(/^\/apikeys\/byguild\/([^/?#]+)/);
  return byGuildMatch?.[1] ?? null;
}

function extractKeyIdFromPath(path: string): string | null {
  const keyPathMatch = path.match(/^\/apikeys\/([^/?#]+)(?:\/deactivate)?$/);
  if (!keyPathMatch) {
    return null;
  }

  const keyId = keyPathMatch[1];
  return keyId === 'byguild' ? null : keyId;
}

async function hasManageAccessForGuild(
  guildId: string,
  session: any,
  cookies: any
): Promise<boolean> {
  const response = await apiFetch(
    fetch,
    `/guilds/${guildId}/context`,
    session,
    { useV2: true },
    cookies
  );

  if (!response.ok) {
    return false;
  }

  const context = await ApiResponseHandler.handleResponse(response);
  const data = (context as any)?.data ?? context ?? {};

  return Boolean(data?.permissions?.manage);
}

async function keyBelongsToGuild(
  keyId: string,
  guildId: string,
  session: any,
  cookies: any
): Promise<boolean> {
  const response = await apiFetch(fetch, `/apikeys/byguild/${guildId}`, session, { useV2: true }, cookies);
  if (!response.ok) {
    return false;
  }

  const data = await ApiResponseHandler.handleResponse(response);
  const payload = Array.isArray(data) ? data : (data as any)?.data;
  if (!Array.isArray(payload)) {
    return false;
  }

  return payload.some((key: any) => key?.keyId === keyId);
}

// Proxy for API key endpoints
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
    if (!isValidApiKeysPath(path)) {
      return json({ error: 'Invalid path: path traversal and absolute URLs not allowed' }, { status: 400 });
    }

    const guildId = extractGuildIdFromPath(path) || url.searchParams.get('guildId');
    if (!guildId) {
      return json({ error: 'Missing guildId for authorization' }, { status: 400 });
    }

    const hasManageAccess = await hasManageAccessForGuild(guildId, session, cookies);
    if (!hasManageAccess) {
      return json({ error: 'Forbidden' }, { status: 403 });
    }

    const keyId = extractKeyIdFromPath(path);
    if (keyId) {
      const belongsToGuild = await keyBelongsToGuild(keyId, guildId, session, cookies);
      if (!belongsToGuild) {
        return json({ error: 'Forbidden' }, { status: 403 });
      }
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
      console.error('[GET /api/apikeys] Error from handleResponse:', err);
      const errorText = err.message || 'Internal server error';
      return json({ error: errorText }, { status: 500 });
    }
  } catch (err: any) {
    console.error('[GET /api/apikeys] Error:', err);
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
    if (!isValidApiKeysPath(path)) {
      return json({ error: 'Invalid path: path traversal and absolute URLs not allowed' }, { status: 400 });
    }

    const guildId = body.guildId;
    if (!guildId) {
      return json({ error: 'Missing guildId for authorization' }, { status: 400 });
    }

    const hasManageAccess = await hasManageAccessForGuild(guildId, session, cookies);
    if (!hasManageAccess) {
      return json({ error: 'Forbidden' }, { status: 403 });
    }

    const keyId = extractKeyIdFromPath(path);
    if (keyId) {
      const belongsToGuild = await keyBelongsToGuild(keyId, guildId, session, cookies);
      if (!belongsToGuild) {
        return json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    // Forward the request body (excluding 'path')
    const { path: _, guildId: __, ...requestBody } = body;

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
      // If it's a standardized error response, return it as-is
      if (ApiResponseHandler.isStandardizedResponse(errorData) && !errorData.success) {
        return json(errorData, { status: response.status });
      }
      return json(errorData, { status: response.status });
    }

    try {
      const data = await ApiResponseHandler.handleResponse(response);
      return json(data);
    } catch (err: any) {
      // handleResponse throws for standardized error responses
      console.error('[POST /api/apikeys] Error from handleResponse:', err);
      const errorText = err.message || 'Internal server error';
      return json({ success: false, error: { message: errorText } }, { status: 500 });
    }
  } catch (err: any) {
    console.error('[POST /api/apikeys] Error:', err);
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
    if (!isValidApiKeysPath(path)) {
      return json({ error: 'Invalid path: path traversal and absolute URLs not allowed' }, { status: 400 });
    }

    const guildId = url.searchParams.get('guildId');
    if (!guildId) {
      return json({ error: 'Missing guildId for authorization' }, { status: 400 });
    }

    const hasManageAccess = await hasManageAccessForGuild(guildId, session, cookies);
    if (!hasManageAccess) {
      return json({ error: 'Forbidden' }, { status: 403 });
    }

    const keyId = extractKeyIdFromPath(path);
    if (keyId) {
      const belongsToGuild = await keyBelongsToGuild(keyId, guildId, session, cookies);
      if (!belongsToGuild) {
        return json({ error: 'Forbidden' }, { status: 403 });
      }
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
      if (ApiResponseHandler.isStandardizedResponse(errorData) && !errorData.success) {
        return json(errorData, { status: response.status });
      }
      return json({ success: false, error: { message: errorData.error || 'Unknown error' } }, { status: response.status });
    }

    try {
      const data = await ApiResponseHandler.handleResponse(response);
      return json(data);
    } catch (err: any) {
      console.error('[DELETE /api/apikeys] Error from handleResponse:', err);
      const errorText = err.message || 'Internal server error';
      return json({ error: errorText }, { status: 500 });
    }
  } catch (err: any) {
    console.error('[DELETE /api/apikeys] Error:', err);
    return json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
};
