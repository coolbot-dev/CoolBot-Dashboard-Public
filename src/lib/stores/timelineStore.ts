import { writable } from 'svelte/store';

interface TimelineSummary {
  snowflakeID: string;
  name: string;
  lastEventTime?: string;
  readOnly?: boolean;
  deleted?: boolean;
}

interface TimelineState {
  items: TimelineSummary[];
  loading: boolean;
  error: string | null;
  fetchedAt: number | null;
}

type TimelineStoreState = Record<string, TimelineState>;

const CACHE_TTL = 2 * 60 * 1000;

const initialTimelineState: TimelineState = {
  items: [],
  loading: false,
  error: null,
  fetchedAt: null
};

function shouldRefresh(lastFetched: number | null, ttl = CACHE_TTL) {
  if (!lastFetched) return true;
  return Date.now() - lastFetched > ttl;
}

export function createTimelineStore() {
  const { subscribe, update, set } = writable<TimelineStoreState>({});

  function ensureState(state: TimelineStoreState, serverId: string): TimelineStoreState {
    if (state[serverId]) return state;
    return {
      ...state,
      [serverId]: { ...initialTimelineState }
    };
  }

  async function fetchTimelines(serverId: string, options: { force?: boolean } = {}) {
    const { force = false } = options;
    let shouldFetch = force;

    update((state) => {
      const next = ensureState(state, serverId);
      const current = next[serverId];

      if (!force && shouldRefresh(current.fetchedAt) === false && current.items.length > 0) {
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
      const response = await fetch('/api/timelines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId })
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `Failed to load timelines (${response.status})`);
      }

      const result = await response.json();
      if (!result?.success) {
        throw new Error(result?.error || 'Failed to load timelines');
      }

      const items = Array.isArray(result.data) ? result.data : result.data?.items || [];

      update((state) => {
        const next = ensureState(state, serverId);
        next[serverId] = {
          items,
          loading: false,
          error: null,
          fetchedAt: Date.now()
        };
        return next;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown timeline error';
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

  async function deleteTimeline(serverId: string, timelineId: string) {
    try {
      const response = await fetch(`/api/timelines/${timelineId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `Failed to delete timeline (${response.status})`);
      }

      update((state) => {
        const next = ensureState(state, serverId);
        const current = next[serverId];
        next[serverId] = {
          ...current,
          items: current.items.filter((item) => item.snowflakeID !== timelineId)
        };
        return next;
      });

      return true;
    } catch (error) {
      console.error('Delete timeline error:', error);
      return false;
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
    fetchTimelines,
    deleteTimeline,
    reset
  };
}

export const timelineStore = createTimelineStore();
