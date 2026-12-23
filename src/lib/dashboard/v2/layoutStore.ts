import { browser } from '$app/environment';
import { get, writable } from 'svelte/store';

export type DashboardWidgetId =
  | 'health'
  | 'quick-actions'
  | 'activity'
  | 'rosters'
  | 'tickets'
  | 'analytics'
  | 'compare'
  | 'automation';

export type DashboardWidgetSize = 'compact' | 'standard' | 'wide' | 'full';

export interface DashboardWidgetLayoutItem {
  widgetId: DashboardWidgetId;
  order: number;
  hidden: boolean;
  collapsed: boolean;
  pinned: boolean;
  size: DashboardWidgetSize;
}

export interface DashboardLayoutScope {
  items: DashboardWidgetLayoutItem[];
}

export type DashboardLayouts = Record<string, DashboardLayoutScope>;

const LS_KEY = 'dashboard_v2_layouts_v1';

function readFromStorage(): DashboardLayouts {
  if (!browser) return {};
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as DashboardLayouts;
  } catch {
    return {};
  }
}

function writeToStorage(layouts: DashboardLayouts): void {
  if (!browser) return;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(layouts));
  } catch {
    // Ignore storage failures; in-memory state remains available.
  }
}

let syncTimeout: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(layouts: DashboardLayouts): void {
  if (!browser) return;
  if (syncTimeout) clearTimeout(syncTimeout);
  syncTimeout = setTimeout(async () => {
    try {
      await fetch('/api/user-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dashboardLayouts: layouts })
      });
    } catch {
      // Local-first persistence is good enough until the next sync attempt.
    }
  }, 600);
}

function normalizeLayoutItems(items: DashboardWidgetLayoutItem[]): DashboardWidgetLayoutItem[] {
  return [...items]
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.order - b.order;
    })
    .map((item, index) => ({ ...item, order: index }));
}

function createDashboardLayoutsStore() {
  const { subscribe, set, update } = writable<DashboardLayouts>({});
  let hydratePromise: Promise<void> | null = null;

  async function hydrate(): Promise<void> {
    if (!browser) return;
    if (hydratePromise) return hydratePromise;

    hydratePromise = (async () => {
      const localLayouts = readFromStorage();
      set(localLayouts);

      try {
        const response = await fetch('/api/user-settings');
        if (!response.ok) return;
        const data = await response.json();
        if (data.dashboardLayouts && typeof data.dashboardLayouts === 'object') {
          const merged = { ...localLayouts, ...data.dashboardLayouts };
          set(merged);
          writeToStorage(merged);
        }
      } catch {
        // Fall back to local-only settings.
      }
    })();

    try {
      await hydratePromise;
    } finally {
      hydratePromise = null;
    }
  }

  function getScope(scopeKey: string): DashboardLayoutScope | null {
    const layouts = get({ subscribe });
    return layouts[scopeKey] ?? null;
  }

  function saveScope(scopeKey: string, items: DashboardWidgetLayoutItem[]): void {
    update((current) => {
      const next = {
        ...current,
        [scopeKey]: {
          items: normalizeLayoutItems(items)
        }
      };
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

  return {
    subscribe,
    hydrate,
    getScope,
    saveScope,
    resetScope
  };
}

export const dashboardLayouts = createDashboardLayoutsStore();

