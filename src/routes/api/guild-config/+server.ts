import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

function extractUpstreamError(parsedBody: unknown, rawBody: string, fallback: string): string {
  if (typeof parsedBody === 'string' && parsedBody.trim()) return parsedBody.trim();
  if (parsedBody && typeof parsedBody === 'object') {
    const body = parsedBody as Record<string, unknown>;
    const error = body.error;
    if (typeof error === 'string' && error.trim()) return error.trim();
    if (error && typeof error === 'object') {
      const nested = error as Record<string, unknown>;
      if (typeof nested.message === 'string' && nested.message.trim()) return nested.message.trim();
      if (typeof nested.error === 'string' && nested.error.trim()) return nested.error.trim();
    }
    if (typeof body.message === 'string' && body.message.trim()) return body.message.trim();
  }
  if (typeof rawBody === 'string' && rawBody.trim()) return rawBody.trim();
  return fallback;
}

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  try {
    const session = await locals.getSession();
    if (!session?.user?.id) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { serverId, config } = body;
    
    if (!serverId || !config) {
      const missing = [];
      if (!serverId) missing.push('serverId');
      if (!config) missing.push('config');
      
      let errorMessage = 'Invalid request. ';
      if (missing.includes('serverId')) {
        errorMessage += 'Server ID is required. ';
      }
      if (missing.includes('config')) {
        errorMessage += 'Configuration data is missing. The config object must contain your server configuration settings (features, prefix, and other options). Please check that the configuration data is being sent correctly.';
      } else {
        errorMessage += 'Please ensure all required data is provided.';
      }
      
      return json({ error: errorMessage }, { status: 400 });
    }
    
    // Validate config structure
    if (typeof config !== 'object' || config === null) {
      return json({ 
        error: 'Configuration data is invalid. Expected an object containing server settings (features, prefix, etc.), but received: ' + (config === null ? 'null' : typeof config) + '. Please check your configuration data.'
      }, { status: 400 });
    }
    
    if (Array.isArray(config)) {
      return json({ 
        error: 'Configuration data is invalid. Expected an object containing server settings, but received an array. The config should be an object with properties like features, prefix, etc.'
      }, { status: 400 });
    }
    
    // Check if config has at least some expected structure
    if (Object.keys(config).length === 0) {
      return json({ 
        error: 'Configuration data is empty. The config object must contain server settings (at minimum, a features array or prefix).'
      }, { status: 400 });
    }

    // Remove fields that shouldn't be editable
    const { ownerID, snowflakeID, authTokens, readOnly, lastUpdated, ...editableConfig } = config;

    // POST to guilds/config endpoint
    const response = await apiFetch(
      fetch,
      `/guilds/config?guild=${serverId}`,
      session,
      {
        method: 'POST',
        extraHeaders: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editableConfig)
      },
      cookies
    );

    const rawBody = await response.text().catch(() => '');
    let parsedBody: any = null;

    if (rawBody) {
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        parsedBody = null;
      }
    }

    if (!response.ok) {
      const errorMessage = extractUpstreamError(parsedBody, rawBody, 'Failed to update config');

      console.error('Guild config update failed:', {
        status: response.status,
        statusText: response.statusText,
        serverId,
        upstreamBody: rawBody
      });

      return json({ error: errorMessage }, { status: response.status });
    }

    if (parsedBody && typeof parsedBody === 'object' && parsedBody.success === false) {
      const errorMessage = extractUpstreamError(parsedBody, rawBody, 'Failed to update config');

      console.error('Guild config update returned unsuccessful payload:', {
        status: response.status,
        serverId,
        upstreamBody: rawBody
      });

      return json({ error: errorMessage }, { status: 502 });
    }

    return json({ success: true });
  } catch (error) {
    console.error('Error in guild-config API:', error);
    return json({ error: 'Internal server error' }, { status: 500 });
  }
};




