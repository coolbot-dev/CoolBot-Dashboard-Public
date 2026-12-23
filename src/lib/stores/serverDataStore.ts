import { writable } from 'svelte/store';

interface ServerData {
  icon_url: string;
  object_name: string;
  object_id: string;
  member_count: number;
  channel_count: number;
  role_count: number;
  ownerId: string;
  permissions?: any;
}

interface ServerDataState {
  servers: Record<string, ServerData>;
  lastFetch: Record<string, number>;
}

const initialState: ServerDataState = {
  servers: {},
  lastFetch: {}
};

function createServerDataStore() {
  const { subscribe, set, update } = writable<ServerDataState>(initialState);

  return {
    subscribe,
    
    // Get server from cache or return null
    getServer(serverId: string): ServerData | null {
      let serverData: ServerData | null = null;
      update(state => {
        serverData = state.servers[serverId] || null;
        return state;
      });
      return serverData;
    },
    
    // Set server data in cache
    setServer(serverId: string, serverData: ServerData) {
      update(state => ({
        ...state,
        servers: {
          ...state.servers,
          [serverId]: serverData
        },
        lastFetch: {
          ...state.lastFetch,
          [serverId]: Date.now()
        }
      }));
    },
    
    // Check if server data is stale (older than 5 minutes)
    isStale(serverId: string): boolean {
      let lastFetch = 0;
      update(state => {
        lastFetch = state.lastFetch[serverId] || 0;
        return state;
      });
      return Date.now() - lastFetch > 5 * 60 * 1000;
    },
    
    reset() {
      set(initialState);
    }
  };
}

export const serverDataStore = createServerDataStore();

