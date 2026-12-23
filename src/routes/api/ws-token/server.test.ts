import jwt from 'jsonwebtoken';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from './+server';

describe('/api/ws-token', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns 401 when the user is not authenticated', async () => {
    const response = await GET({
      locals: {
        getSession: vi.fn().mockResolvedValue(null)
      }
    } as never);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
  });

  it('issues a short-lived websocket token with the expected scope and audience', async () => {
    const secret = 'test-secret-value-with-32-characters';
    vi.stubEnv('JWT_SECRET', secret);

    const response = await GET({
      locals: {
        getSession: vi.fn().mockResolvedValue({
          user: {
            id: 'user-123'
          }
        })
      }
    } as never);

    expect(response.status).toBe(200);

    const payload = await response.json();
    const decoded = jwt.verify(payload.jwt, secret, {
      audience: 'dashboard-ws'
    }) as jwt.JwtPayload;

    expect(payload.success).toBe(true);
    expect(decoded.userId).toBe('user-123');
    expect(decoded.scope).toBe('ws');
    expect((decoded.exp ?? 0) - (decoded.iat ?? 0)).toBeLessThanOrEqual(300);
  });
});
