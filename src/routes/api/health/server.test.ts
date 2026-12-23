import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({
  env: {
    API_BASE_URL: 'https://api.example.com/api/v1',
    API_BEARER_TOKEN: 'bearer-token'
  }
}));

async function loadRoute() {
  vi.resetModules();
  const route = await import('./+server');
  return route.GET;
}

describe('/api/health', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('checks the configured /api/v1/health endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    const GET = await loadRoute();

    const response = await GET({ fetch: fetchMock } as never);
    const payload = await response.json();

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.com/api/v1/health',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer bearer-token' }
      })
    );
    expect(response.status).toBe(200);
    expect(payload.status).toBe('healthy');
  });

  it('reports DATABASE_UNAVAILABLE when the bot database is down', async () => {
    const body = { success: false, error: { code: 'DATABASE_UNAVAILABLE', message: 'db down' } };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 503 }));
    const GET = await loadRoute();

    const response = await GET({ fetch: fetchMock } as never);
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload.status).toBe('degraded');
    expect(payload.code).toBe('DATABASE_UNAVAILABLE');
    expect(payload.message).toBe('db down');
  });
});
