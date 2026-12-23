import { writable, derived } from 'svelte/store';

interface ServerData {
  server: any;
  config: any;
  permissions: any;
  rosterPermissions?: {
    canCreate: boolean;
    canManage: boolean;
    canView: boolean;
  };
  pollPermissions?: {
    canCreate: boolean;
    canManage: boolean;
    canView: boolean;
  };
  rosterShowcaseEnabled?: boolean;
  serverId: string;
  userId: string;
  canCreateRoster?: boolean;
  canManageRoster?: boolean;
  canViewRoster?: boolean;
  currentUserDiscordId?: string | null;
  rosterManagers?: any[];
  lastUpdated: number;
}

const STORAGE_KEY_PREFIX = 'server_data_';
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

function createServerStore() {
  const { subscribe, set, update } = writable<ServerData | null>(null);

  /**
   * Load server data from localStorage
   */
  function loadFromStorage(serverId: string): ServerData | null {
    if (typeof window === 'undefined') return null;
    
    try {
      const key = `${STORAGE_KEY_PREFIX}${serverId}`;
      const stored = localStorage.getItem(key);
      if (!stored) return null;
      
      const data: ServerData = JSON.parse(stored);
      
      // Check if cache is still valid
      const now = Date.now();
      if (data.lastUpdated && (now - data.lastUpdated) < CACHE_DURATION) {
        return data;
      }
      
      // Cache expired, but return it anyway for immediate display
      return data;
    } catch (error) {
      console.error('Error loading server data from storage:', error);
      return null;
    }
  }

  /**
   * Save server data to localStorage
   */
  function saveToStorage(serverId: string, data: ServerData) {
    if (typeof window === 'undefined') return;
    
    try {
      const key = `${STORAGE_KEY_PREFIX}${serverId}`;
      localStorage.setItem(key, JSON.stringify(data));
    } catch (error) {
      console.error('Error saving server data to storage:', error);
    }
  }

  /**
   * Initialize store with server data
   */
  function initialize(data: ServerData) {
    // Load from storage first for immediate display
    const cached = loadFromStorage(data.serverId);
    
    // Update with fresh data
    const serverData: ServerData = {
      ...data,
      lastUpdated: Date.now()
    };
    
    set(serverData);
    saveToStorage(data.serverId, serverData);
    
    return serverData;
  }

  /**
   * Update server data
   */
  function updateData(updates: Partial<ServerData>) {
    update((current) => {
      if (!current) return current;
      
      const updated = {
        ...current,
        ...updates,
        lastUpdated: Date.now()
      };
      
      saveToStorage(current.serverId, updated);
      return updated;
    });
  }

  /**
   * Clear server data
   */
  function clear(serverId?: string) {
    if (serverId && typeof window !== 'undefined') {
      try {
        const key = `${STORAGE_KEY_PREFIX}${serverId}`;
        localStorage.removeItem(key);
      } catch (error) {
        console.error('Error clearing server data from storage:', error);
      }
    }
    set(null);
  }

  return {
    subscribe,
    initialize,
    updateData,
    clear,
    loadFromStorage
  };
}

export const serverStore = createServerStore();

// Derived stores for convenience
export const currentServer = derived(serverStore, ($store) => $store?.server || null);
export const currentPermissions = derived(serverStore, ($store) => $store?.permissions || null);
export const currentConfig = derived(serverStore, ($store) => $store?.config || null);

