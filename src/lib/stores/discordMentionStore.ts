import { browser } from '$app/environment';
import { derived, get, writable } from 'svelte/store';
import {
  createEmptyGuildMentionDirectory,
  type GuildMentionDirectory,
  type MentionUser
} from '$lib/utils/discordMentions';

type GuildMentionState = {
  directory: GuildMentionDirectory;
  textChannelIds: Record<string, true>;
  resourcesLoaded: boolean;
  resourcesLoading: boolean;
  hydratedUserIds: Record<string, true>;
  failedUserIds: Record<string, true>;
};

type MentionStoreState = Record<string, GuildMentionState>;

const EMPTY_STATE: GuildMentionState = {
  directory: createEmptyGuildMentionDirectory(),
  textChannelIds: {},
  resourcesLoaded: false,
  resourcesLoading: false,
  hydratedUserIds: {},
  failedUserIds: {}
};

const resourcesInFlight = new Map<string, Promise<void>>();
const pendingUserIds = new Map<string, Set<string>>();
const pendingFlushTimers = new Map<string, ReturnType<typeof setTimeout>>();
const currentGuildMentionServerIdStore = writable('');

function emptyGuildState(): GuildMentionState {
  return {
    directory: createEmptyGuildMentionDirectory(),
    textChannelIds: {},
    resourcesLoaded: false,
    resourcesLoading: false,
    hydratedUserIds: {},
    failedUserIds: {}
  };
}

function normalizeId(raw: any): string {
  return String(raw?.object_id ?? raw?.id ?? raw?.snowflakeID ?? '').trim();
}

function normalizeName(raw: any): string {
  return String(raw?.object_name ?? raw?.name ?? raw?.title ?? '').trim();
}

function normalizeMentionUser(raw: any, fallbackId = ''): MentionUser | null {
  const id = String(raw?.id ?? raw?.object_id ?? raw?.userId ?? raw?.discordId ?? fallbackId ?? '').trim();
  if (!id) return null;

  const displayName = String(
    raw?.displayName ?? raw?.object_name ?? raw?.global_name ?? raw?.user_name ?? raw?.username ?? id
  ).trim() || id;
  const username = String(
    raw?.username ?? raw?.user_name ?? raw?.global_name ?? raw?.object_name ?? displayName
  ).trim() || displayName;
  const avatarUrl = raw?.avatarUrl ?? raw?.avatar_url ?? null;

  return {
    id,
    displayName,
    username,
    avatarUrl: avatarUrl ? String(avatarUrl) : null
  };
}

function mergeGuildResources(
  current: GuildMentionState,
  payload: any,
  markLoaded: boolean
): GuildMentionState {
  const nextRoles = { ...current.directory.rolesById };
  const nextChannels = { ...current.directory.channelsById };
  const nextTextChannelIds = { ...current.textChannelIds };

  const roleBuckets = [payload?.roles];
  for (const bucket of roleBuckets) {
    if (!Array.isArray(bucket)) continue;
    for (const role of bucket) {
      const id = normalizeId(role);
      const name = normalizeName(role);
      if (id && name) nextRoles[id] = name;
    }
  }

  const channelBuckets = [
    payload?.channels,
    payload?.textChannels,
    payload?.voiceChannels,
    payload?.categoryChannels,
    payload?.forumChannels
  ];
  for (const bucket of channelBuckets) {
    if (!Array.isArray(bucket)) continue;
    for (const channel of bucket) {
      const id = normalizeId(channel);
      const name = normalizeName(channel);
      if (id && name) {
        nextChannels[id] = name;
        const channelType = Number(channel?.type ?? channel?.channel_type);
        if (channelType === 0) {
          nextTextChannelIds[id] = true;
        }
      }
    }
  }

  if (Array.isArray(payload?.textChannels)) {
    for (const channel of payload.textChannels) {
      const id = normalizeId(channel);
      if (id) {
        nextTextChannelIds[id] = true;
      }
    }
  }

  const resourcesLoaded =
    markLoaded || current.resourcesLoaded || Object.keys(nextRoles).length > 0 || Object.keys(nextChannels).length > 0;

  return {
    ...current,
    directory: {
      ...current.directory,
      rolesById: nextRoles,
      channelsById: nextChannels
    },
    textChannelIds: nextTextChannelIds,
    resourcesLoaded,
    resourcesLoading: false
  };
}

function createDiscordMentionStore() {
  const store = writable<MentionStoreState>({});
  const { subscribe, update, set } = store;

  function ensureGuild(serverId: string): GuildMentionState {
    return get(store)[serverId] ?? emptyGuildState();
  }

  function patchGuild(serverId: string, updater: (current: GuildMentionState) => GuildMentionState) {
    if (!serverId) return;
    update((state) => ({
      ...state,
      [serverId]: updater(state[serverId] ?? emptyGuildState())
    }));
  }

  async function flushPendingUsers(serverId: string) {
    if (!browser || !serverId) return;

    pendingFlushTimers.delete(serverId);
    const queued = pendingUserIds.get(serverId);
    if (!queued || queued.size === 0) return;

    const ids = [...queued];
    pendingUserIds.delete(serverId);

    for (let index = 0; index < ids.length; index += 100) {
      const chunk = ids.slice(index, index + 100);
      try {
        const response = await fetch('/api/bulk-members', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ serverId, memberIds: chunk })
        });

        if (!response.ok) {
          patchGuild(serverId, (current) => {
            const failedUserIds = { ...current.failedUserIds };
            chunk.forEach((id) => {
              failedUserIds[id] = true;
            });
            return {
              ...current,
              failedUserIds
            };
          });
          continue;
        }

        const payload = await response.json();
        const members = payload?.data ?? {};
        patchGuild(serverId, (current) => {
          const nextUsers = { ...current.directory.usersById };
          const hydratedUserIds = { ...current.hydratedUserIds };
          const failedUserIds = { ...current.failedUserIds };

          chunk.forEach((id) => {
            const normalized = normalizeMentionUser(members[id], id);
            if (normalized) {
              nextUsers[id] = normalized;
              hydratedUserIds[id] = true;
              delete failedUserIds[id];
            } else {
              failedUserIds[id] = true;
            }
          });

          return {
            ...current,
            directory: {
              ...current.directory,
              usersById: nextUsers
            },
            hydratedUserIds,
            failedUserIds
          };
        });
      } catch {
        patchGuild(serverId, (current) => {
          const failedUserIds = { ...current.failedUserIds };
          chunk.forEach((id) => {
            failedUserIds[id] = true;
          });
          return {
            ...current,
            failedUserIds
          };
        });
      }
    }
  }

  return {
    subscribe,

    seedGuild(serverId: string, serverLikeData: any) {
      if (!serverId || !serverLikeData) return;
      patchGuild(serverId, (current) => mergeGuildResources(current, serverLikeData, false));
    },

    mergeUsers(serverId: string, userDirectoryLikeData: Record<string, any> | any[] | null | undefined) {
      if (!serverId || !userDirectoryLikeData) return;

      patchGuild(serverId, (current) => {
        const nextUsers = { ...current.directory.usersById };
        const hydratedUserIds = { ...current.hydratedUserIds };
        const failedUserIds = { ...current.failedUserIds };

        if (Array.isArray(userDirectoryLikeData)) {
          userDirectoryLikeData.forEach((entry) => {
            const normalized = normalizeMentionUser(entry);
            if (!normalized) return;
            nextUsers[normalized.id] = normalized;
            hydratedUserIds[normalized.id] = true;
            delete failedUserIds[normalized.id];
          });
        } else {
          Object.entries(userDirectoryLikeData).forEach(([userId, entry]) => {
            const normalized = normalizeMentionUser(entry, userId);
            if (!normalized) return;
            nextUsers[normalized.id] = normalized;
            hydratedUserIds[normalized.id] = true;
            delete failedUserIds[normalized.id];
          });
        }

        return {
          ...current,
          directory: {
            ...current.directory,
            usersById: nextUsers
          },
          hydratedUserIds,
          failedUserIds
        };
      });
    },

    async ensureGuildResources(serverId: string) {
      if (!browser || !serverId) return;
      const current = ensureGuild(serverId);
      if (current.resourcesLoaded || current.resourcesLoading || resourcesInFlight.has(serverId)) {
        return resourcesInFlight.get(serverId) ?? Promise.resolve();
      }

      patchGuild(serverId, (entry) => ({ ...entry, resourcesLoading: true }));

      const request = fetch('/api/guild-full', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId })
      })
        .then(async (response) => {
          if (!response.ok) {
            patchGuild(serverId, (entry) => ({ ...entry, resourcesLoading: false }));
            return;
          }

          const payload = await response.json();
          patchGuild(serverId, (entry) => mergeGuildResources(entry, payload?.data ?? payload, true));
        })
        .catch(() => {
          patchGuild(serverId, (entry) => ({ ...entry, resourcesLoading: false }));
        })
        .finally(() => {
          resourcesInFlight.delete(serverId);
        });

      resourcesInFlight.set(serverId, request);
      return request;
    },

    async ensureUsers(serverId: string, userIds: string[]) {
      if (!browser || !serverId || userIds.length === 0) return;

      const current = ensureGuild(serverId);
      const queue = pendingUserIds.get(serverId) ?? new Set<string>();

      userIds.forEach((userId) => {
        const normalized = String(userId ?? '').trim();
        if (!normalized) return;
        if (current.hydratedUserIds[normalized] || current.failedUserIds[normalized]) return;
        queue.add(normalized);
      });

      if (queue.size === 0) return;
      pendingUserIds.set(serverId, queue);

      if (!pendingFlushTimers.has(serverId)) {
        const timer = setTimeout(() => {
          void flushPendingUsers(serverId);
        }, 20);
        pendingFlushTimers.set(serverId, timer);
      }
    },

    guildMentionState(serverId: string) {
      return derived(store, ($state) => $state[serverId] ?? EMPTY_STATE);
    },

    getGuildMentionDirectory(serverId: string) {
      return derived(store, ($state) => ($state[serverId] ?? EMPTY_STATE).directory);
    },

    getGuildMentionStateSnapshot(serverId: string) {
      return serverId ? get(store)[serverId] ?? EMPTY_STATE : EMPTY_STATE;
    },

    setCurrentGuildMentionServer(serverId: string) {
      currentGuildMentionServerIdStore.set(String(serverId ?? '').trim());
    },

    getCurrentGuildMentionDirectory() {
      const serverId = get(currentGuildMentionServerIdStore);
      return serverId ? (get(store)[serverId] ?? EMPTY_STATE).directory : EMPTY_STATE.directory;
    },

    reset() {
      set({});
      currentGuildMentionServerIdStore.set('');
      resourcesInFlight.clear();
      pendingUserIds.clear();
      pendingFlushTimers.forEach((timer) => clearTimeout(timer));
      pendingFlushTimers.clear();
    }
  };
}

export const discordMentionStore = createDiscordMentionStore();
export const seedGuild = discordMentionStore.seedGuild;
export const mergeUsers = discordMentionStore.mergeUsers;
export const ensureGuildResources = discordMentionStore.ensureGuildResources;
export const ensureUsers = discordMentionStore.ensureUsers;
export const guildMentionState = discordMentionStore.guildMentionState;
export const getGuildMentionDirectory = discordMentionStore.getGuildMentionDirectory;
export const getGuildMentionStateSnapshot = discordMentionStore.getGuildMentionStateSnapshot;
export const setCurrentGuildMentionServer = discordMentionStore.setCurrentGuildMentionServer;
export const getCurrentGuildMentionDirectory = discordMentionStore.getCurrentGuildMentionDirectory;
export const currentGuildMentionServerId = { subscribe: currentGuildMentionServerIdStore.subscribe };
export const resetDiscordMentionStore = discordMentionStore.reset;

