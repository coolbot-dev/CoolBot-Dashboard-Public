import { env } from '$env/dynamic/private';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

function getHealthUrl(): string {
  const rawBaseUrl = env.API_BASE_URL?.trim() || 'http://localhost:8080/api/v1';
  const normalizedBaseUrl = rawBaseUrl.replace(/\/+$/, '');
  return `${normalizedBaseUrl}/health`;
}

export const GET: RequestHandler = async ({ fetch }) => {
  const apiBaseUrl = env.API_BASE_URL?.trim() || 'http://localhost:8080/api/v1';
  const bearerToken = env.API_BEARER_TOKEN?.trim();

  try {
    const response = await fetch(getHealthUrl(), {
      method: 'GET',
      headers: bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {},
      signal: AbortSignal.timeout(5000)
    });

    if (response.ok) {
      return json({
        status: 'healthy',
        timestamp: Date.now(),
        apiBaseUrl
      });
    }

    // The bot answers 503 + DATABASE_UNAVAILABLE when its MongoDB is down
    const body = await response.json().catch(() => null);
    const databaseDown =
      body?.error?.code === 'DATABASE_UNAVAILABLE' || body?.database === 'unavailable';

    return json(
      {
        status: 'degraded',
        statusCode: response.status,
        ...(databaseDown
          ? {
              code: 'DATABASE_UNAVAILABLE',
              message: body?.error?.message || 'The bot database is currently unavailable.'
            }
          : {}),
        timestamp: Date.now()
      },
      { status: response.status }
    );
  } catch (error) {
    return json(
      {
        status: 'offline',
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: Date.now(),
        apiBaseUrl
      },
      { status: 503 }
    );
  }
};
