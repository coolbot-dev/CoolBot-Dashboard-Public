import { get, set, del, clear, entries } from 'idb-keyval';

export interface CachedObject {
  data: any;
  timestamp: number;
  type: string;
  id: string;
}

export type ObjectType = 'guilds' | 'rosters' | 'rosters_archive' | 'users' | 'trackr' | 'timeline' | 'guildactivity';

/**
 * Cache manager using IndexedDB for offline-capable PWA storage
 */
class CacheManager {
  private readonly CACHE_PREFIX = 'coolbot_cache_';
  
  /**
   * Generate cache key for an object
   */
  private getCacheKey(type: ObjectType, id: string): string {
    return `${this.CACHE_PREFIX}${type}_${id}`;
  }

  /**
   * Get an object from cache
   * Returns null if not found or if expired (based on server timestamp)
   */
  async get(type: ObjectType, id: string): Promise<CachedObject | null> {
    try {
      const key = this.getCacheKey(type, id);
      const cached = await get<CachedObject>(key);
      return cached || null;
    } catch (error) {
      console.error('Cache get error:', error);
      return null;
    }
  }

  /**
   * Store an object in cache with its timestamp
   */
  async set(type: ObjectType, id: string, data: any, timestamp: number): Promise<void> {
    try {
      const key = this.getCacheKey(type, id);
      
      // Serialize to remove non-cloneable properties (Svelte proxies, functions, etc.)
      const serializedData = JSON.parse(JSON.stringify(data));
      
      const cached: CachedObject = {
        data: serializedData,
        timestamp,
        type,
        id
      };
      await set(key, cached);
    } catch (error) {
      console.error('Cache set error:', error);
    }
  }

  /**
   * Check freshness of multiple objects against server timestamps
   * Returns a map of types to arrays of IDs that need to be fetched
   */
  async checkFreshness(objects: Map<ObjectType, string[]>): Promise<Map<ObjectType, string[]>> {
    try {
      const cacheMap = new Map<string, CachedObject | null>();
      
      for (const [type, ids] of objects.entries()) {
        // Load cached objects
        for (const id of ids) {
          const cached = await this.get(type, id);
          cacheMap.set(`${type}:${id}`, cached);
        }
      }
      const expiredObjects = new Map<ObjectType, string[]>();

      // Local-only freshness: fetch if not in cache
      for (const [type, ids] of objects.entries()) {
        const expiredIds: string[] = [];

        for (const id of ids) {
          const cached = cacheMap.get(`${type}:${id}`);

          if (!cached) {
            expiredIds.push(id);
          }
        }

        if (expiredIds.length > 0) {
          expiredObjects.set(type, expiredIds);
        }
      }

      return expiredObjects;
    } catch (error) {
      console.error('Freshness check error:', error);
      // Return all as needing fetch on error
      return objects;
    }
  }

  /**
   * Invalidate (delete) a cached object
   */
  async invalidate(type: ObjectType, id: string): Promise<void> {
    try {
      const key = this.getCacheKey(type, id);
      await del(key);
    } catch (error) {
      console.error('Cache invalidate error:', error);
    }
  }

  /**
   * Clear all cached objects
   */
  async clearAll(): Promise<void> {
    try {
      await clear();
    } catch (error) {
      console.error('Cache clear error:', error);
    }
  }

  /**
   * Get all cached objects of a specific type
   */
  async getAllOfType(type: ObjectType): Promise<CachedObject[]> {
    try {
      const allEntries = await entries<string, CachedObject>();
      const prefix = `${this.CACHE_PREFIX}${type}_`;
      
      return allEntries
        .filter(([key]) => key.startsWith(prefix))
        .map(([_, value]) => value);
    } catch (error) {
      console.error('Cache getAllOfType error:', error);
      return [];
    }
  }

  /**
   * Check if we're online
   */
  isOnline(): boolean {
    return typeof navigator !== 'undefined' && navigator.onLine;
  }

  /**
   * Get cache stats for debugging
   */
  async getStats(): Promise<{
    totalEntries: number;
    byType: Record<string, number>;
    oldestTimestamp: number | null;
    newestTimestamp: number | null;
  }> {
    try {
      const allEntries = await entries<string, CachedObject>();
      const byType: Record<string, number> = {};
      let oldestTimestamp: number | null = null;
      let newestTimestamp: number | null = null;

      for (const [key, value] of allEntries) {
        if (!key.startsWith(this.CACHE_PREFIX)) continue;

        // Count by type
        const type = value.type;
        byType[type] = (byType[type] || 0) + 1;

        // Track timestamp ranges
        if (oldestTimestamp === null || value.timestamp < oldestTimestamp) {
          oldestTimestamp = value.timestamp;
        }
        if (newestTimestamp === null || value.timestamp > newestTimestamp) {
          newestTimestamp = value.timestamp;
        }
      }

      return {
        totalEntries: allEntries.filter(([k]) => k.startsWith(this.CACHE_PREFIX)).length,
        byType,
        oldestTimestamp,
        newestTimestamp
      };
    } catch (error) {
      console.error('Cache stats error:', error);
      return {
        totalEntries: 0,
        byType: {},
        oldestTimestamp: null,
        newestTimestamp: null
      };
    }
  }
}

export const cacheManager = new CacheManager();

