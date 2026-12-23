import type { Adapter } from '@auth/core/adapters';

const SESSION_COOKIE_NAMES = ['__Secure-authjs.session-token', 'authjs.session-token'] as const;
const DEFAULT_AUTHED_DESTINATION = '/u/self';

/**
 * Auth.js serves the built-in sign-in page and the provider sign-in POST from these paths.
 * `/auth/callback/*` is intentionally not matched: it is the OAuth return leg.
 */
export function isSigninPath(pathname: string): boolean {
  return pathname === '/auth/signin' || pathname.startsWith('/auth/signin/');
}

/** Only allow same-origin relative paths that don't loop back into /auth/*. */
export function getSafeCallbackPath(rawCallbackUrl: string | null, origin: string): string {
  if (!rawCallbackUrl) return DEFAULT_AUTHED_DESTINATION;

  try {
    const resolved = new URL(rawCallbackUrl, origin);
    if (resolved.origin !== origin) return DEFAULT_AUTHED_DESTINATION;
    if (resolved.pathname.startsWith('/auth/')) return DEFAULT_AUTHED_DESTINATION;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return DEFAULT_AUTHED_DESTINATION;
  }
}

export function readSessionToken(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;

  const cookies = new Map<string, string>();
  for (const part of cookieHeader.split(';')) {
    const separatorIndex = part.indexOf('=');
    if (separatorIndex === -1) continue;
    cookies.set(part.slice(0, separatorIndex).trim(), part.slice(separatorIndex + 1).trim());
  }

  for (const name of SESSION_COOKIE_NAMES) {
    const value = cookies.get(name);
    if (value) return decodeURIComponent(value);
  }
  return null;
}

/**
 * True when the request carries a session cookie that maps to an unexpired database session.
 * Used to keep already-signed-in users off the sign-in flow: signing in again from an
 * authenticated session can switch them to a different Discord account / dashboard user,
 * which then resolves to a different set of servers.
 */
export async function hasActiveSession(
  adapter: Pick<Adapter, 'getSessionAndUser'>,
  cookieHeader: string | null
): Promise<boolean> {
  const token = readSessionToken(cookieHeader);
  if (!token || !adapter.getSessionAndUser) return false;

  try {
    const result = await adapter.getSessionAndUser(token);
    if (!result) return false;
    return new Date(result.session.expires).getTime() > Date.now();
  } catch (error) {
    console.error('[auth] Failed to check existing session for sign-in guard:', error);
    return false;
  }
}
