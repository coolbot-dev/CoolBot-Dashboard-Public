import { writable } from 'svelte/store';

interface ActivityMember {
  user_name: string;
  avatar_url?: string;
  activity?: Record<string, any>;
}

interface ActivityState {
  members: ActivityMember[];
  loading: boolean;
  error: string | null;
  fetchedAt: number | null;
  cutoffDays: number;
}

type ActivityStoreState = Record<string, ActivityState>;

const CACHE_TTL = 2 * 60 * 1000; // 2 minutes

const initialActivityState: ActivityState = {
  members: [],
  loading: false,
  error: null,
  fetchedAt: null,
  cutoffDays: 7
};

function shouldRefresh(lastFetched: number | null, ttl = CACHE_TTL) {
  if (!lastFetched) return true;
  return Date.now() - lastFetched > ttl;
}

export function createActivityStore() {
  const { subscribe, update, set } = writable<ActivityStoreState>({});

  function ensureState(state: ActivityStoreState, serverId: string): ActivityStoreState {
    if (state[serverId]) return state;
    return {
      ...state,
      [serverId]: { ...initialActivityState }
    };
  }

  async function fetchActivity(serverId: string, options: { force?: boolean } = {}) {
    const { force = false } = options;
    let shouldFetch = force;

    update((state) => {
      const next = ensureState(state, serverId);
      const current = next[serverId];

      if (!force && shouldRefresh(current.fetchedAt) === false && current.members.length > 0) {
        shouldFetch = false;
        return next;
      }

      shouldFetch = true;
      next[serverId] = {
        ...current,
        loading: true,
        error: null
      };
      return next;
    });

    if (!shouldFetch) return;

    try {
      const response = await fetch('/api/activity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId })
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `Failed to load activity (${response.status})`);
      }

      const result = await response.json();
      if (!result?.success) {
        throw new Error(result?.error || 'Failed to load activity');
      }

      update((state) => {
        const next = ensureState(state, serverId);
        next[serverId] = {
          members: Array.isArray(result.data?.members) ? result.data.members : result.data || [],
          loading: false,
          error: null,
          fetchedAt: Date.now(),
          cutoffDays: Number(result.data?.cutoffDays ?? result.cutoffDays ?? 7)
        };
        return next;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown activity error';
      update((state) => {
        const next = ensureState(state, serverId);
        next[serverId] = {
          ...next[serverId],
          loading: false,
          error: message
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
    fetchActivity,
    reset
  };
}

export const activityStore = createActivityStore();
