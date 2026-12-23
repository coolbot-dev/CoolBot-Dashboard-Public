import { writable } from 'svelte/store';
import { cacheManager } from '$lib/cache/cacheManager';

interface GuildCache {
  guilds: Map<string, any>;
  loading: boolean;
}

function createGuildStore() {
  const { subscribe, set, update } = writable<GuildCache>({
    guilds: new Map(),
    loading: false
  });

  /**
   * Fetch guild data from API
   */
  async function fetchGuildFromAPI(guildId: string, userId: string): Promise<any | null> {
    try {
      const response = await fetch(`/api/guild?guild=${guildId}&user=${userId}`);
      if (response.ok) {
        const guild = await response.json();
        // Cache with current timestamp (guilds don't have lastUpdated in API response)
        const timestamp = Date.now();
        await cacheManager.set('guilds', guildId, guild, timestamp);
        return guild;
      }
      return null;
    } catch (error) {
      console.error(`Error fetching guild ${guildId}:`, error);
      return null;
    }
  }

  return {
    subscribe,

    /**
     * Get a guild (cached or fetch)
     */
    async getGuild(guildId: string, userId: string): Promise<any | null> {
      try {
        // Check cache first
        const cached = await cacheManager.get('guilds', guildId);
        
        if (cached && cacheManager.isOnline()) {
          // For guilds, use simple 5-minute TTL since they don't change often
          const age = Date.now() - cached.timestamp;
          const FIVE_MINUTES = 5 * 60 * 1000;
          
          if (age < FIVE_MINUTES) {
            // Update store
            update(state => {
              const newGuilds = new Map(state.guilds);
              newGuilds.set(guildId, cached.data);
              return { ...state, guilds: newGuilds };
            });
            return cached.data;
          }
        } else if (cached && !cacheManager.isOnline()) {
          // Offline: use cache regardless of age
          update(state => {
            const newGuilds = new Map(state.guilds);
            newGuilds.set(guildId, cached.data);
            return { ...state, guilds: newGuilds };
          });
          return cached.data;
        }

        // Fetch from API
        const guild = await fetchGuildFromAPI(guildId, userId);
        if (guild) {
          update(state => {
            const newGuilds = new Map(state.guilds);
            newGuilds.set(guildId, guild);
            return { ...state, guilds: newGuilds };
          });
        }
        return guild;
      } catch (error) {
        console.error('Error getting guild:', error);
        // Try to return cached version as fallback
        const cached = await cacheManager.get('guilds', guildId);
        if (cached) {
          update(state => {
            const newGuilds = new Map(state.guilds);
            newGuilds.set(guildId, cached.data);
            return { ...state, guilds: newGuilds };
          });
          return cached.data;
        }
        return null;
      }
    },

    /**
     * Invalidate a specific guild
     */
    async invalidateGuild(guildId: string) {
      await cacheManager.invalidate('guilds', guildId);
      update(state => {
        const newGuilds = new Map(state.guilds);
        newGuilds.delete(guildId);
        return { ...state, guilds: newGuilds };
      });
    },

    /**
     * Clear all data
     */
    clear() {
      set({
        guilds: new Map(),
        loading: false
      });
    }
  };
}

export const guildStore = createGuildStore();



