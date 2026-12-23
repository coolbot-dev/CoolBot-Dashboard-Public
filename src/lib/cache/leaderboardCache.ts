/**
 * Client-side leaderboard cache keyed by serverId with TTL.
 * Used by activity page, analytics leaderboard page, and compare page to avoid duplicate requests.
 * No server memory — browser only (Vercel serverless has no shared state across requests).
 */

const TTL_MS = 3 * 60 * 1000; // 3 minutes

interface CacheEntry {
  data: any;
  fetchedAt: number;
}

const cache = new Map<string, CacheEntry>();

function isFresh(entry: CacheEntry): boolean {
  return Date.now() - entry.fetchedAt < TTL_MS;
}

export function get(serverId: string): any | null {
  const entry = cache.get(serverId);
  if (!entry || !isFresh(entry)) return null;
  return entry.data;
}

/**
 * Fetch leaderboard for serverId from API, cache result, and return data.
 * If cache is still fresh, returns cached data without refetching.
 */
export async function fetchAndCache(serverId: string): Promise<any> {
  const entry = cache.get(serverId);
  if (entry && isFresh(entry)) {
    return entry.data;
  }

  const response = await fetch(`/api/v2/analytics/leaderboard?serverId=${serverId}`);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Failed to load leaderboard' }));
    throw new Error(errorData.error || errorData.message || 'Failed to load leaderboard');
  }

  const result = await response.json();
  const data = result.data ?? null;
  cache.set(serverId, { data, fetchedAt: Date.now() });
  return data;
}
