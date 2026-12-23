import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const lookupMock = vi.fn();

vi.mock('node:dns/promises', () => ({
  default: {
    lookup: lookupMock
  },
  lookup: lookupMock
}));

async function loadHandler() {
  vi.resetModules();
  const route = await import('./+server');
  return route.GET;
}

describe('/api/proxy', () => {
  beforeEach(() => {
    lookupMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects lookalike hostnames instead of substring-matching them', async () => {
    const GET = await loadHandler();

    await expect(
      GET({
        url: new URL(
          'https://dashboard.test/api/proxy?url=https://robertsspaceindustries.com.evil.example/path'
        ),
        fetch: vi.fn()
      } as never)
    ).rejects.toMatchObject({ status: 403 });
  });

  it('rejects targets that resolve to private addresses', async () => {
    const GET = await loadHandler();
    lookupMock.mockResolvedValue([{ address: '127.0.0.1', family: 4 }]);

    await expect(
      GET({
        url: new URL(
          'https://dashboard.test/api/proxy?url=https://www.robertsspaceindustries.com/path'
        ),
        fetch: vi.fn()
      } as never)
    ).rejects.toMatchObject({ status: 403 });
  });

  it('allows exact or subdomain RSI hosts and strips wildcard CORS headers', async () => {
    const GET = await loadHandler();
    lookupMock.mockResolvedValue([{ address: '104.20.29.134', family: 4 }]);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('<html>ok</html>', {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8'
        }
      })
    );

    const response = await GET({
      url: new URL(
        'https://dashboard.test/api/proxy?url=https://www.robertsspaceindustries.com/path'
      ),
      fetch: fetchMock
    } as never);

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    await expect(response.text()).resolves.toContain('ok');
  });

  it('blocks redirect responses from upstream targets', async () => {
    const GET = await loadHandler();
    lookupMock.mockResolvedValue([{ address: '104.20.29.134', family: 4 }]);

    await expect(
      GET({
        url: new URL(
          'https://dashboard.test/api/proxy?url=https://www.robertsspaceindustries.com/path'
        ),
        fetch: vi.fn().mockResolvedValue(
          new Response('', {
            status: 302,
            headers: { location: 'https://www.robertsspaceindustries.com/redirect' }
          })
        )
      } as never)
    ).rejects.toMatchObject({ status: 502 });
  });
});
