import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';

// In dev, force AUTH_URL to the local origin so Auth.js doesn't use production URL
// (avoids sign-in loop: session cookie present but session invalid due to URL mismatch).
if (dev && typeof process !== 'undefined') {
	process.env.AUTH_URL = env.AUTH_URL_DEV || env.AUTH_URL || 'http://localhost:5173';
}

import { SvelteKitAuth } from "@auth/sveltekit"
import Discord from "@auth/core/providers/discord"
import clientPromise from "$lib/mongodb"
import { MongoDBAdapter } from "@auth/mongodb-adapter"
import type { Handle } from "@sveltejs/kit"
import { sequence } from "@sveltejs/kit/hooks"
import { authDebug } from "$lib/server/authDebug"
import { getSafeCallbackPath, hasActiveSession, isSigninPath } from "$lib/server/signinGuard"

const DISCORD_ID = getTrimmedString(env.DISCORD_ID);
const DISCORD_SECRET = getTrimmedString(env.DISCORD_SECRET);
const MONGODB_DBNAME = getTrimmedString(env.MONGODB_DBNAME);

const scopes = ["identify", "guilds"].join(" ")

// Set to ".coolbot.dev" in production so session is shared with preview.coolbot.dev (no leading dot needed in practice, but ".coolbot.dev" is correct for subdomains)
const AUTH_COOKIE_DOMAIN = env.AUTH_COOKIE_DOMAIN || undefined
const authAdapter = MongoDBAdapter(
  clientPromise,
  MONGODB_DBNAME ? { databaseName: MONGODB_DBNAME } : undefined
)

function getTrimmedString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function getDiscordAvatarUrl(profile: Record<string, unknown>): string | null {
  const id = getTrimmedString(profile.id)
  if (!id) return null

  if (profile.avatar === null) {
    const discriminator = getTrimmedString(profile.discriminator) ?? '0'
    const defaultAvatarNumber = discriminator === '0'
      ? Number(BigInt(id) >> BigInt(22)) % 6
      : Number.parseInt(discriminator, 10) % 5

    return Number.isFinite(defaultAvatarNumber)
      ? `https://cdn.discordapp.com/embed/avatars/${defaultAvatarNumber}.png`
      : null
  }

  const avatar = getTrimmedString(profile.avatar)
  if (!avatar) return null

  const format = avatar.startsWith('a_') ? 'gif' : 'png'
  return `https://cdn.discordapp.com/avatars/${id}/${avatar}.${format}`
}

function getDiscordProfileUpdate(
  profile: unknown,
  user: { id?: string | null; name?: string | null; image?: string | null }
): ({ id: string; name?: string; image?: string } | null) {
  if (!profile || typeof profile !== 'object' || !user.id) {
    return null
  }

  const discordProfile = profile as Record<string, unknown>
  const nextName =
    getTrimmedString(discordProfile.global_name) ??
    getTrimmedString(discordProfile.username)
  const nextImage = getDiscordAvatarUrl(discordProfile)

  const update: { id: string; name?: string; image?: string } = { id: user.id }

  if (nextName && nextName !== user.name) {
    update.name = nextName
  }

  if (nextImage && nextImage !== user.image) {
    update.image = nextImage
  }

  return update.name || update.image ? update : null
}

export const { handle: authHandle, signIn, signOut } = SvelteKitAuth({
  adapter: authAdapter,
  trustHost: true,
  cookies: AUTH_COOKIE_DOMAIN
    ? {
        sessionToken: { options: { domain: AUTH_COOKIE_DOMAIN } },
        callbackUrl: { options: { domain: AUTH_COOKIE_DOMAIN } },
      }
    : undefined,
  providers:
    DISCORD_ID && DISCORD_SECRET
      ? [
          Discord({
            issuer: "https://discord.com",
            clientId: DISCORD_ID,
            clientSecret: DISCORD_SECRET,
            authorization: { params: { scope: scopes } },
          }),
        ]
      : [],
  callbacks: {
    async session({ user, session, token }) {
      if (user && session.user) {
        session.user.id = user.id
      }
      return session
    },
    async redirect({ url, baseUrl }) {
      // After sign-out, always redirect to site root
      if (url.includes('signout')) {
        authDebug.redirect(url, baseUrl, baseUrl);
        return baseUrl;
      }
      
      let finalUrl = baseUrl;
      // After sign-in, check for callbackUrl in the URL
      try {
        const urlObj = new URL(url, baseUrl);
        const callbackUrl = urlObj.searchParams.get('callbackUrl');
        if (callbackUrl && callbackUrl.startsWith('/')) {
          finalUrl = `${baseUrl}${callbackUrl}`;
          authDebug.redirect(url, baseUrl, finalUrl);
          return finalUrl;
        }
      } catch (e) {
        // If URL parsing fails, continue to default behavior
      }
      
      // For other redirects, use the original URL
      if (url.startsWith('/')) finalUrl = `${baseUrl}${url}`;
      else if (new URL(url).origin === baseUrl) finalUrl = url;
      authDebug.redirect(url, baseUrl, finalUrl);
      return finalUrl;
    },
  },
  events: {
    async signIn({ user, account, profile }) {
      if (account?.provider !== 'discord') {
        return
      }

      if (!authAdapter.updateUser) {
        return
      }

      const update = getDiscordProfileUpdate(profile, user)
      if (!update) {
        return
      }

      try {
        await authAdapter.updateUser(update)
      } catch (error) {
        console.error('[auth] Failed to sync Discord profile:', error)
      }
    },
  },
})

/**
 * When AUTH_COOKIE_DOMAIN is set, clear the host-only session cookie on every response
 * so users don't end up with two cookies (host + .domain) and get the wrong one sent.
 * No Domain attribute = clear the cookie that was set for the current host only.
 */
function buildClearHostOnlySessionCookies(requestUrl: URL): string[] {
  if (!AUTH_COOKIE_DOMAIN) return [];
  const secure = requestUrl.protocol === 'https:';
  const cookies: string[] = [
    'authjs.session-token=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax'
  ];
  if (secure) {
    cookies.push('__Secure-authjs.session-token=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax');
  }
  return cookies;
}

const serverTimingHandle: Handle = async ({ event, resolve }) => {
  const requestStart = Date.now();
  const metrics: Array<{ name: string; dur: number; desc?: string }> = [];

  (event.locals as any).recordTiming = (name: string, dur: number, desc?: string) => {
    if (!name || !Number.isFinite(dur) || dur < 0) {
      return;
    }
    metrics.push({ name, dur: Math.round(dur * 10) / 10, desc });
  };

  let response = await resolve(event);

  const totalDuration = Math.max(0, Date.now() - requestStart);
  metrics.push({ name: 'app_total', dur: Math.round(totalDuration * 10) / 10, desc: 'total_request_ms' });

  const formatted = metrics
    .map((metric) => {
      const safeName = metric.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
      const base = `${safeName};dur=${metric.dur}`;
      return metric.desc ? `${base};desc="${metric.desc.replace(/"/g, '')}"` : base;
    })
    .join(', ');

  if (formatted) {
    const existing = response.headers.get('server-timing');
    response = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: (() => {
        const h = new Headers(response.headers);
        h.set('server-timing', existing ? `${existing}, ${formatted}` : formatted);
        return h;
      })()
    });
  }

  const clearCookies = buildClearHostOnlySessionCookies(event.url);
  if (clearCookies.length > 0) {
    const newHeaders = new Headers(response.headers);
    for (const c of clearCookies) {
      newHeaders.append('Set-Cookie', c);
    }
    response = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders
    });
  }

  return response;
};

const authDebugHandle: Handle = async ({ event, resolve }) => {
  const pathname = event.url.pathname;
  if (pathname.startsWith('/auth/')) {
    const cookieHeader = event.request.headers.get('cookie') ?? '';
    const hasSessionCookie = /authjs\.session-token|__Secure-authjs\.session-token/.test(cookieHeader);
    authDebug.authRequest(pathname, hasSessionCookie);
  }
  return resolve(event);
};

/**
 * Keep already-authenticated users out of Auth.js's sign-in page / provider POST.
 * Re-running sign-in from a live session can swap them onto another Discord account's
 * dashboard user. They must sign out first to switch accounts.
 * Must run before authHandle, which answers /auth/* itself without calling resolve().
 */
const authedSigninGuardHandle: Handle = async ({ event, resolve }) => {
  const { pathname } = event.url;
  const method = event.request.method;
  if (!isSigninPath(pathname) || (method !== 'GET' && method !== 'POST')) {
    return resolve(event);
  }

  if (await hasActiveSession(authAdapter, event.request.headers.get('cookie'))) {
    const destination = getSafeCallbackPath(event.url.searchParams.get('callbackUrl'), event.url.origin);
    return new Response(null, { status: 303, headers: { location: destination } });
  }

  return resolve(event);
};

const defaultHandle = sequence(authDebugHandle, authedSigninGuardHandle, authHandle, serverTimingHandle);

export const handle: Handle = async (input) => {
  return defaultHandle(input);
};
export const auth = authHandle
