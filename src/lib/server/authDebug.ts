/**
 * Auth flow logging when AUTH_DEBUG=1 is set (e.g. on preview to diagnose sign-in loops).
 * No-op when unset so production stays quiet.
 */
const AUTH_DEBUG = process.env.AUTH_DEBUG === '1' || process.env.AUTH_DEBUG === 'true';

function log(prefix: string, data: Record<string, unknown> | string): void {
  if (!AUTH_DEBUG) return;
  const payload = typeof data === 'string' ? { msg: data } : data;
  console.log('[auth-debug]', prefix, JSON.stringify(payload));
}

export const authDebug = {
  /** Redirect callback chose this URL after sign-in/sign-out */
  redirect(url: string, baseUrl: string, finalUrl: string): void {
    log('redirect', { url, baseUrl, finalUrl });
  },
  /** Root layout: session lookup result. When hasSession is false, pass hasSessionCookie to see if cookie was sent. */
  sessionRoot(
    pathname: string,
    hasSession: boolean,
    userId?: string,
    hasSessionCookie?: boolean
  ): void {
    const payload: Record<string, unknown> = { pathname, hasSession, userId: userId ?? null };
    if (hasSession === false && hasSessionCookie !== undefined) {
      payload.hasSessionCookieOnRequest = hasSessionCookie;
    }
    log('session-root', payload);
  },
  /** Dashboard layout: redirecting to sign-in because no session */
  redirectToSignIn(pathname: string, callbackUrl: string): void {
    log('redirect-to-signin', { pathname, callbackUrl });
  },
  /** Incoming request to an auth path; hasSessionCookie is whether the session cookie header is present (not the value) */
  authRequest(pathname: string, hasSessionCookie: boolean): void {
    log('auth-request', { pathname, hasSessionCookie });
  },
};
