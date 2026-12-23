import { describe, expect, it, vi } from 'vitest';
import { getSafeCallbackPath, hasActiveSession, isSigninPath, readSessionToken } from './signinGuard';

const ORIGIN = 'https://coolbot.dev';

describe('isSigninPath', () => {
  it('matches the sign-in page and provider POST but not the OAuth callback or signout', () => {
    expect(isSigninPath('/auth/signin')).toBe(true);
    expect(isSigninPath('/auth/signin/discord')).toBe(true);
    expect(isSigninPath('/auth/callback/discord')).toBe(false);
    expect(isSigninPath('/auth/signout')).toBe(false);
    expect(isSigninPath('/auth/signinfoo')).toBe(false);
  });
});

describe('getSafeCallbackPath', () => {
  it('keeps same-origin relative paths', () => {
    expect(getSafeCallbackPath('/u/123/roster?x=1', ORIGIN)).toBe('/u/123/roster?x=1');
  });

  it('rejects external, protocol-relative and auth-loop targets', () => {
    expect(getSafeCallbackPath('https://evil.example/x', ORIGIN)).toBe('/u/self');
    expect(getSafeCallbackPath('//evil.example/x', ORIGIN)).toBe('/u/self');
    expect(getSafeCallbackPath('/auth/signin', ORIGIN)).toBe('/u/self');
    expect(getSafeCallbackPath(null, ORIGIN)).toBe('/u/self');
  });
});

describe('readSessionToken', () => {
  it('prefers the secure cookie and decodes it', () => {
    expect(
      readSessionToken('a=b; authjs.session-token=plain; __Secure-authjs.session-token=sec%2Ftok')
    ).toBe('sec/tok');
  });

  it('returns null with no session cookie', () => {
    expect(readSessionToken('a=b')).toBeNull();
    expect(readSessionToken(null)).toBeNull();
  });
});

describe('hasActiveSession', () => {
  const future = new Date(Date.now() + 60_000);
  const past = new Date(Date.now() - 60_000);

  it('is true for an unexpired session', async () => {
    const adapter = { getSessionAndUser: vi.fn().mockResolvedValue({ session: { expires: future }, user: {} }) };
    await expect(hasActiveSession(adapter as any, 'authjs.session-token=t')).resolves.toBe(true);
  });

  it('is false for expired, unknown, missing-cookie, or failing lookups', async () => {
    const expired = { getSessionAndUser: vi.fn().mockResolvedValue({ session: { expires: past }, user: {} }) };
    const unknown = { getSessionAndUser: vi.fn().mockResolvedValue(null) };
    const failing = { getSessionAndUser: vi.fn().mockRejectedValue(new Error('db down')) };
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(hasActiveSession(expired as any, 'authjs.session-token=t')).resolves.toBe(false);
    await expect(hasActiveSession(unknown as any, 'authjs.session-token=t')).resolves.toBe(false);
    await expect(hasActiveSession(failing as any, 'authjs.session-token=t')).resolves.toBe(false);
    await expect(hasActiveSession(unknown as any, null)).resolves.toBe(false);
  });
});
