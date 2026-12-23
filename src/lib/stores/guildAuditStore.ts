import { derived, writable } from 'svelte/store';

export type GuildAuditChange = {
  field: string;
  oldValue?: string | null;
  newValue?: string | null;
};

export type GuildAuditEntry = {
  snowflakeID?: string;
  guildId: string;
  entityType: string;
  entityId?: string | null;
  entityLabel?: string | null;
  action: string;
  actorUserId?: string | null;
  actorKind?: string | null;
  source: string;
  changes?: GuildAuditChange[];
  metadata?: Record<string, unknown>;
  createdAt: number;
};

type GuildAuditStateEntry = {
  loading: boolean;
  entries: GuildAuditEntry[];
  hasMore: boolean;
  nextBefore: number | null;
  lastUpdated: number;
};

type GuildAuditState = Record<string, GuildAuditStateEntry>;

function createEmptyGuildState(): GuildAuditStateEntry {
  return {
    loading: false,
    entries: [],
    hasMore: false,
    nextBefore: null,
    lastUpdated: Date.now()
  };
}

function mergeEntries(existing: GuildAuditEntry[], incoming: GuildAuditEntry[]): GuildAuditEntry[] {
  const byId = new Map<string, GuildAuditEntry>();

  for (const entry of [...existing, ...incoming]) {
    if (!entry) {
      continue;
    }

    const key = entry.snowflakeID || `${entry.guildId}:${entry.entityType}:${entry.entityId ?? ''}:${entry.action}:${entry.createdAt}`;
    byId.set(key, entry);
  }

  return [...byId.values()].sort((left, right) => (right.createdAt ?? 0) - (left.createdAt ?? 0));
}

function createGuildAuditStore() {
  const { subscribe, update, set } = writable<GuildAuditState>({});

  function ensureGuild(current: GuildAuditState, guildId: string): GuildAuditStateEntry {
    return current[guildId] ?? createEmptyGuildState();
  }

  return {
    subscribe,
    reset: () => set({}),
    setLoading(guildId: string, loading: boolean) {
      update((current) => {
        const existing = ensureGuild(current, guildId);
        return {
          ...current,
          [guildId]: {
            ...existing,
            loading,
            lastUpdated: Date.now()
          }
        };
      });
    },
    setEntries(guildId: string, entries: GuildAuditEntry[], hasMore = false, nextBefore: number | null = null) {
      update((current) => {
        const existing = ensureGuild(current, guildId);
        return {
          ...current,
          [guildId]: {
            ...existing,
            entries: mergeEntries([], entries ?? []),
            hasMore,
            nextBefore,
            lastUpdated: Date.now()
          }
        };
      });
    },
    appendOlder(guildId: string, entries: GuildAuditEntry[], hasMore = false, nextBefore: number | null = null) {
      update((current) => {
        const existing = ensureGuild(current, guildId);
        return {
          ...current,
          [guildId]: {
            ...existing,
            entries: mergeEntries(existing.entries, entries ?? []),
            hasMore,
            nextBefore,
            lastUpdated: Date.now()
          }
        };
      });
    },
    prependEntry(guildId: string, entry: GuildAuditEntry) {
      if (!entry) {
        return;
      }

      update((current) => {
        const existing = ensureGuild(current, guildId);
        return {
          ...current,
          [guildId]: {
            ...existing,
            entries: mergeEntries([entry], existing.entries),
            lastUpdated: Date.now()
          }
        };
      });
    }
  };
}

export const guildAuditStore = createGuildAuditStore();

export const guildAuditState = (guildId: string) =>
  derived(guildAuditStore, ($store) => $store[guildId] ?? createEmptyGuildState());
