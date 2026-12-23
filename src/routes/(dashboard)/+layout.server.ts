import { dev } from "$app/environment"
import { redirect } from "@sveltejs/kit"
import { loadDashData } from "$lib/server/dash"
import { authDebug } from "$lib/server/authDebug"

type DashboardServersCacheEntry = {
  expiresAt: number;
  servers: any[];
};

const DASHBOARD_SERVERS_CACHE_TTL_MS = 30000;
const DASHBOARD_SERVERS_CACHE_MAX_ENTRIES = 200;
const dashboardServersCache = new Map<string, DashboardServersCacheEntry>();

function getCachedServers(cacheKey: string): any[] | null {
  const cached = dashboardServersCache.get(cacheKey);
  if (!cached) {
    return null;
  }

  if (cached.expiresAt <= Date.now()) {
    dashboardServersCache.delete(cacheKey);
    return null;
  }

  return cached.servers;
}

function setCachedServers(cacheKey: string, servers: any[]): void {
  dashboardServersCache.set(cacheKey, {
    expiresAt: Date.now() + DASHBOARD_SERVERS_CACHE_TTL_MS,
    servers
  });

  if (dashboardServersCache.size <= DASHBOARD_SERVERS_CACHE_MAX_ENTRIES) {
    return;
  }

  const oldestKey = dashboardServersCache.keys().next().value as string | undefined;
  if (oldestKey) {
    dashboardServersCache.delete(oldestKey);
  }
}

export const load = async (event) => {
  const startedAt = Date.now();
  const recordTiming = (event.locals as any).recordTiming as
    | ((name: string, dur: number, desc?: string) => void)
    | undefined;

  const parentStart = Date.now();
  const parentData = await event.parent();
  recordTiming?.('dash_parent', Date.now() - parentStart, 'dashboard_parent_load');

  event.setHeaders({
    'cache-control': 'private, max-age=300, stale-while-revalidate=900'
  })

  const sessionStart = Date.now();
  const session = parentData.session?.user?.id ? parentData.session : await event.locals.getSession();
  recordTiming?.('dash_session', Date.now() - sessionStart, 'dashboard_session_lookup');

  if (!session?.user?.id) {
    const callbackUrl = event.url.pathname + event.url.search;
    authDebug.redirectToSignIn(event.url.pathname, callbackUrl);
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }

  let servers = []
  const cacheKey = `${session.user.id}:user`;
  const cachedServers = getCachedServers(cacheKey);

  if (cachedServers) {
    servers = cachedServers;
    recordTiming?.('dash_data_cache_hit', 0, 'dashboard_server_list_cache_hit');
  } else {
    recordTiming?.('dash_data_cache_miss', 0, 'dashboard_server_list_cache_miss');
    try {
      const dashFetchStart = Date.now();
      const { json } = await loadDashData(
        session.user.id,
        event.fetch,
        undefined,
        undefined,
        session,
        event.cookies
      )
      recordTiming?.('dash_data_fetch', Date.now() - dashFetchStart, 'dashboard_server_list_fetch');
      servers = json.servers || []
      // Never cache a failed fetch: it would show an empty/partial list for the whole TTL.
      if (!json.serversFailed) {
        setCachedServers(cacheKey, servers);
      }
    } catch (error) {
      console.error('Failed to load servers:', error)
      servers = []
    }
  }

  const total = Date.now() - startedAt;
  recordTiming?.('dash_layout_load', total, 'dashboard_layout_load');

  return {
    session,
    servers
  }
}
