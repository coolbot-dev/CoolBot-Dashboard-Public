import { writable } from 'svelte/store';

interface CompareBootstrap {
  members: any[];
  roles: any[];
  botMember: any | null;
}

interface CompareState extends CompareBootstrap {
  loading: boolean;
  error: string | null;
  fetchedAt: number | null;
  lastResults?: any;
}

type CompareStoreState = Record<string, CompareState>;

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

const initialState: CompareState = {
  members: [],
  roles: [],
  botMember: null,
  loading: false,
  error: null,
  fetchedAt: null,
  lastResults: null
};

function shouldRefresh(timestamp: number | null, ttl = CACHE_TTL) {
  if (!timestamp) return true;
  return Date.now() - timestamp > ttl;
}

export function createCompareStore() {
  const { subscribe, update, set } = writable<CompareStoreState>({});

  function ensureState(state: CompareStoreState, serverId: string): CompareStoreState {
    if (state[serverId]) return state;
    return {
      ...state,
      [serverId]: { ...initialState }
    };
  }

  async function loadBootstrap(serverId: string, options: { force?: boolean } = {}) {
    const { force = false } = options;
    let shouldFetch = force;

    update((state) => {
      const next = ensureState(state, serverId);
      const current = next[serverId];

      if (!force && !shouldRefresh(current.fetchedAt) && current.members.length > 0 && current.roles.length > 0) {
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
      const response = await fetch('/api/compare/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId })
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `Failed to load compare bootstrap (${response.status})`);
      }

      const result = await response.json();
      if (!result?.success) {
        throw new Error(result?.error || 'Failed to load compare data');
      }

      const data: CompareBootstrap = {
        members: result.data?.members || [],
        roles: result.data?.roles || [],
        botMember: result.data?.botMember || null
      };

      update((state) => {
        const next = ensureState(state, serverId);
        next[serverId] = {
          ...next[serverId],
          ...data,
          loading: false,
          error: null,
          fetchedAt: Date.now()
        };
        return next;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown compare error';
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

  function setLastResults(serverId: string, results: any) {
    update((state) => {
      const next = ensureState(state, serverId);
      next[serverId] = {
        ...next[serverId],
        lastResults: results
      };
      return next;
    });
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
    loadBootstrap,
    setLastResults,
    reset
  };
}

export const compareStore = createCompareStore();
