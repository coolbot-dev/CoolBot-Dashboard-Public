import { writable } from 'svelte/store';

export type WSConnectionState = 'connecting' | 'connected' | 'disconnected' | 'error';

interface WSStoreState {
  state: WSConnectionState;
  subscribedGuildIds: string[];
  userStreamEnabled: boolean;
  lastError: string | null;
}

function createWSStore() {
  const { subscribe, set, update } = writable<WSStoreState>({
    state: 'disconnected',
    subscribedGuildIds: [],
    userStreamEnabled: false,
    lastError: null
  });

  return {
    subscribe,

    setConnectionState(state: WSConnectionState) {
      update((s) => ({ ...s, state }));
    },

    setError(error: string | null) {
      update((s) => ({ ...s, lastError: error }));
    },

    setSubscriptions(guildIds: string[], userStreamEnabled: boolean) {
      update((s) => ({
        ...s,
        subscribedGuildIds: guildIds,
        userStreamEnabled
      }));
    },

    addGuildSubscription(guildId: string) {
      update((s) => {
        if (s.subscribedGuildIds.includes(guildId)) return s;
        return {
          ...s,
          subscribedGuildIds: [...s.subscribedGuildIds, guildId]
        };
      });
    },

    removeGuildSubscription(guildId: string) {
      update((s) => ({
        ...s,
        subscribedGuildIds: s.subscribedGuildIds.filter((id) => id !== guildId)
      }));
    },

    reset() {
      set({
        state: 'disconnected',
        subscribedGuildIds: [],
        userStreamEnabled: false,
        lastError: null
      });
    }
  };
}

export const wsStore = createWSStore();
