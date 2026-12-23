import { browser } from '$app/environment';
import { get, writable } from 'svelte/store';

export interface NavItemSetting {
  label: string;
  visible: boolean;
  order: number;
}

/**
 * Settings for one "scope": a serverId string, or 'global' for the Self group.
 */
export interface ScopedSettings {
  items: NavItemSetting[];
}

/**
 * Top-level shape stored in localStorage and MongoDB.
 * Keys are serverId strings or 'global'.
 */
export type SidebarSettings = Record<string, ScopedSettings>;

const LS_KEY = 'sidebar_settings_v1';

function readFromStorage(): SidebarSettings {
  if (!browser) return {};

  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as SidebarSettings;
  } catch {
    return {};
  }
}

function writeToStorage(settings: SidebarSettings): void {
  if (!browser) return;

  try {
    localStorage.setItem(LS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota/private mode failures and keep the in-memory state.
  }
}

let syncTimeout: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(settings: SidebarSettings): void {
  if (!browser) return;

  if (syncTimeout) clearTimeout(syncTimeout);

  syncTimeout = setTimeout(async () => {
    try {
      await fetch('/api/user-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sidebarSettings: settings })
      });
    } catch {
      // Local storage already has the latest state, so network failures are non-fatal.
    }
  }, 600);
}

function createSidebarSettingsStore() {
  // Start empty so the first client render matches SSR. Client-only settings load after mount.
  const { subscribe, set, update } = writable<SidebarSettings>({});
  let hydratePromise: Promise<void> | null = null;

  async function hydrate(): Promise<void> {
    if (!browser) return;
    if (hydratePromise) return hydratePromise;

    hydratePromise = (async () => {
      const localSettings = readFromStorage();
      set(localSettings);

      try {
        const res = await fetch('/api/user-settings');
        if (!res.ok) return;

        const data = await res.json();
        if (data.sidebarSettings && typeof data.sidebarSettings === 'object') {
          const merged = { ...localSettings, ...data.sidebarSettings };
          set(merged);
          writeToStorage(merged);
        }
      } catch {
        // Degrade gracefully to local settings when the API is unavailable.
      }
    })();

    try {
      await hydratePromise;
    } finally {
      hydratePromise = null;
    }
  }

  function applyToItems<T extends { label: string }>(
    defaults: T[],
    scopeKey: string,
    currentSettings?: SidebarSettings
  ): T[] {
    const settings = currentSettings ?? get({ subscribe });
    const scoped = settings[scopeKey];
    if (!scoped || scoped.items.length === 0) return defaults;

    const settingsMap = new Map(scoped.items.map((item) => [item.label, item]));

    return defaults
      .filter((item) => {
        const setting = settingsMap.get(item.label);
        return setting ? setting.visible : true;
      })
      .sort((a, b) => {
        const orderA = settingsMap.get(a.label)?.order ?? 9999;
        const orderB = settingsMap.get(b.label)?.order ?? 9999;
        return orderA - orderB;
      });
  }

  function saveScopedSettings(scopeKey: string, items: NavItemSetting[]): void {
    update((current) => {
      const next: SidebarSettings = { ...current, [scopeKey]: { items } };
      writeToStorage(next);
      schedulePersist(next);
      return next;
    });
  }

  function resetScope(scopeKey: string): void {
    update((current) => {
      const next = { ...current };
      delete next[scopeKey];
      writeToStorage(next);
      schedulePersist(next);
      return next;
    });
  }

  function getScopedSettings(scopeKey: string): ScopedSettings | null {
    const settings = get({ subscribe });
    return settings[scopeKey] ?? null;
  }

  return {
    subscribe,
    hydrate,
    applyToItems,
    saveScopedSettings,
    resetScope,
    getScopedSettings
  };
}

export const sidebarSettings = createSidebarSettingsStore();
