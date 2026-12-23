import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetchMock = vi.fn();

vi.mock('$lib/server/apiClient', () => ({
  apiFetch: apiFetchMock
}));

async function loadRoute() {
  vi.resetModules();
  const route = await import('./+server');
  return route.POST;
}

describe('/api/guild-member-search', () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it('returns 401 when the user is not authenticated', async () => {
    const POST = await loadRoute();

    const response = await POST({
      locals: { getSession: vi.fn().mockResolvedValue(null) }
    } as never);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
  });

  it('maps the backend guild member search route and normalizes results', async () => {
    apiFetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            members: [
              {
                object_id: '42',
                object_name: 'Pilot',
                user_name: 'pilot',
                avatar_url: 'https://cdn.example/avatar.png'
              }
            ]
          }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const POST = await loadRoute();
    const response = await POST({
      request: new Request('http://localhost/api/guild-member-search', {
        method: 'POST',
        body: JSON.stringify({ serverId: 'guild-1', query: 'pil', limit: 5 })
      }),
      locals: {
        getSession: vi.fn().mockResolvedValue({
          user: { id: 'user-123' }
        })
      },
      cookies: {}
    } as never);

    const payload = await response.json();

    expect(apiFetchMock).toHaveBeenCalledWith(
      fetch,
      '/guilds/members/search?guild=guild-1&q=pil&limit=5',
      expect.objectContaining({
        user: { id: 'user-123' }
      }),
      {},
      {}
    );
    expect(response.status).toBe(200);
    expect(payload.members).toEqual([
      {
        id: '42',
        displayName: 'Pilot',
        username: 'pilot',
        avatarUrl: 'https://cdn.example/avatar.png'
      }
    ]);
  });
});
