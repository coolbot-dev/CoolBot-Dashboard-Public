/**
 * Client-side cache for roster overview results (archived rosters + user profiles).
 * Keyed by serverId so we can show last result immediately and refresh in background.
 * No server memory — browser only.
 */

const TTL_MS = 5 * 24 * 60 * 60 * 1000; // 5 days

export interface OverviewCacheEntry {
  rosters: any[];
  userProfiles: Record<string, { object_name?: string; user_name?: string; avatar_url?: string; object_id?: string }>;
  fetchedAt: number;
}

const cache = new Map<string, OverviewCacheEntry>();

function isFresh(entry: OverviewCacheEntry): boolean {
  return Date.now() - entry.fetchedAt < TTL_MS;
}

export function get(serverId: string): OverviewCacheEntry | null {
  const entry = cache.get(serverId);
  if (!entry) return null;
  if (!isFresh(entry)) return null;
  return entry;
}

export function set(
  serverId: string,
  data: { rosters: any[]; userProfiles: Record<string, any> }
): void {
  cache.set(serverId, {
    rosters: data.rosters,
    userProfiles: data.userProfiles ?? {},
    fetchedAt: Date.now()
  });
}
