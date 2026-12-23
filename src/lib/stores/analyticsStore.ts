import { writable } from 'svelte/store';

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

type GuildAnalytics = any;
type TopUsers = any[];

interface ServerAnalyticsState {
  guildAnalytics: GuildAnalytics | null;
  topUsers: TopUsers | null;
  loadingGuild: boolean;
  loadingTop: boolean;
  guildError: string | null;
  topError: string | null;
  guildFetchedAt: number | null;
  topFetchedAt: number | null;
}

type AnalyticsStoreState = Record<string, ServerAnalyticsState>;

const initialServerState: ServerAnalyticsState = {
  guildAnalytics: null,
  topUsers: null,
  loadingGuild: false,
  loadingTop: false,
  guildError: null,
  topError: null,
  guildFetchedAt: null,
  topFetchedAt: null
};

function shouldRefresh(lastFetchedAt: number | null, ttl = CACHE_TTL) {
  if (!lastFetchedAt) return true;
  return Date.now() - lastFetchedAt > ttl;
}

export function createAnalyticsStore() {
  const { subscribe, update, set } = writable<AnalyticsStoreState>({});

  function ensureServerState(state: AnalyticsStoreState, serverId: string): AnalyticsStoreState {
    if (state[serverId]) return state;
    return {
      ...state,
      [serverId]: { ...initialServerState }
    };
  }

  async function fetchGuildAnalytics(serverId: string, force = false) {
    let shouldFetch = force;

    update((state) => {
      const next = ensureServerState(state, serverId);
      const serverState = next[serverId];

      if (!force && shouldRefresh(serverState.guildFetchedAt) === false && serverState.guildAnalytics) {
        shouldFetch = false;
        return next;
      }

      shouldFetch = true;

      next[serverId] = {
        ...serverState,
        loadingGuild: true,
        guildError: null
      };
      return next;
    });

    if (!shouldFetch) {
      return;
    }

    try {
      const response = await fetch('/api/v2/analytics/guild', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `Failed to load analytics (${response.status})`);
      }

      const result = await response.json();
      if (!result?.success) {
        throw new Error(result?.error || 'Failed to load analytics data');
      }

      update((state) => {
        const next = ensureServerState(state, serverId);
        next[serverId] = {
          ...next[serverId],
          guildAnalytics: result.data || null,
          loadingGuild: false,
          guildError: null,
          guildFetchedAt: Date.now()
        };
        return next;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown analytics error';
      update((state) => {
        const next = ensureServerState(state, serverId);
        next[serverId] = {
          ...next[serverId],
          loadingGuild: false,
          guildError: message
        };
        return next;
      });
    }
  }

  async function fetchTopUsers(serverId: string, options: { force?: boolean; limit?: number } = {}) {
    const { force = false, limit = 10 } = options;
    let shouldFetch = force;

    update((state) => {
      const next = ensureServerState(state, serverId);
      const serverState = next[serverId];

      if (!force && shouldRefresh(serverState.topFetchedAt) === false && serverState.topUsers) {
        shouldFetch = false;
        return next;
      }

      shouldFetch = true;

      next[serverId] = {
        ...serverState,
        loadingTop: true,
        topError: null
      };
      return next;
    });

    if (!shouldFetch) {
      return;
    }

    try {
      const response = await fetch('/api/v2/analytics/guild-top', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId, limit })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `Failed to load top users (${response.status})`);
      }

      const result = await response.json();
      if (!result?.success) {
        throw new Error(result?.error || 'Failed to load top users');
      }

      const data = Array.isArray(result.data?.users)
        ? Object.values(result.data.users)
        : Array.isArray(result.data)
          ? result.data
          : result.data?.items || [];

      update((state) => {
        const next = ensureServerState(state, serverId);
        next[serverId] = {
          ...next[serverId],
          topUsers: data,
          loadingTop: false,
          topError: null,
          topFetchedAt: Date.now()
        };
        return next;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown top users error';
      update((state) => {
        const next = ensureServerState(state, serverId);
        next[serverId] = {
          ...next[serverId],
          loadingTop: false,
          topError: message
        };
        return next;
      });
    }
  }

  function reset(serverId?: string) {
    if (!serverId) {
      set({});
      return;
    }

    update((state) => {
      if (!state[serverId]) return state;
      const next = { ...state };
      delete next[serverId];
      return next;
    });
  }

  return {
    subscribe,
    fetchGuildAnalytics,
    fetchTopUsers,
    reset
  };
}

export const analyticsStore = createAnalyticsStore();
