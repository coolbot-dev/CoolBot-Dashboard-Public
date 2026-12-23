import { derived, get, writable } from 'svelte/store';
import { cacheManager } from '$lib/cache/cacheManager';
import { getExistingWSClient, getWSClient, type WebSocketClient } from '$lib/client/wsClient';

interface RosterCache {
  serverId: string | null;
  hasCreateOrManage: boolean;
  linkedRosters: any[];
  draftRosters: any[];
  templateRosters: any[];
  archivedRosters: any[];
  loading: boolean;
  revalidating: boolean;
  lastFetched: number | null;
}

const ROSTER_LIST_PAGE_SIZE = 200;
const MAX_ROSTER_LIST_PAGES = 100;

declare global {
  interface Window {
    __COOLBOT_API_BASE_URL__?: string;
  }
}

function getRosterId(roster: any): string | null {
  const id = roster?.snowflakeID ?? roster?.object_id ?? roster?.id;
  if (id === undefined || id === null) return null;
  const normalized = String(id).trim();
  return normalized.length > 0 ? normalized : null;
}

function normalizeRosterIdentity(roster: any): any {
  if (!roster || typeof roster !== 'object') return roster;
  const normalizedId = getRosterId(roster);
  if (!normalizedId) return roster;
  return {
    ...roster,
    snowflakeID: normalizedId,
    id: roster.id ?? normalizedId,
    object_id: roster.object_id ?? normalizedId
  };
}

function dedupeById(rosters: any[]): any[] {
  const seen = new Set<string>();
  return rosters.filter((roster) => {
    const id = getRosterId(roster);
    if (!id) return false;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function sortByStartTimeDesc(rosters: any[]): any[] {
  return [...rosters].sort((a, b) => (b?.startTime || 0) - (a?.startTime || 0));
}

function hasFullArchivedRosterDetail(roster: any): boolean {
  if (!roster || typeof roster !== 'object') return false;
  const hasVcGroups = Boolean(
    roster.vcGroups && typeof roster.vcGroups === 'object' && Object.keys(roster.vcGroups).length > 0
  );
  const hasVoiceTimelines = Boolean(
    roster.voiceTimelines && typeof roster.voiceTimelines === 'object' && Object.keys(roster.voiceTimelines).length > 0
  );
  return hasVcGroups || hasVoiceTimelines;
}

function createRosterStore() {
  const initialState: RosterCache = {
    serverId: null,
    hasCreateOrManage: false,
    linkedRosters: [],
    draftRosters: [],
    templateRosters: [],
    archivedRosters: [],
    loading: false,
    revalidating: false,
    lastFetched: null
  };

  const store = writable<RosterCache>(initialState);
  const { subscribe, set, update } = store;
  let listRequestInFlight: Promise<RosterCache> | null = null;
  let listRequestKeyInFlight: string | null = null;
  const rosterRefreshInFlight = new Map<string, Promise<any | null>>();
  const archivedRosterRefreshInFlight = new Map<string, Promise<any | null>>();

  const snapshot = (): RosterCache => get(store);

  function getRealtimeClient(): WebSocketClient | null {
    const existing = getExistingWSClient();
    if (existing) return existing;

    if (typeof window !== 'undefined' && window.__COOLBOT_API_BASE_URL__) {
      return getWSClient(window.__COOLBOT_API_BASE_URL__);
    }

    return null;
  }

  async function resolveRealtimeClient(timeoutMs = 10000): Promise<WebSocketClient> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const wsClient = getRealtimeClient();
      if (wsClient) return wsClient;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('WebSocket client not initialized');
  }

  async function wsRequest<T = any>(action: string, payload: Record<string, any>, timeoutMs = 15000): Promise<T> {
    const wsClient = await resolveRealtimeClient(10000);
    await wsClient.waitForConnected(10000);
    return wsClient.request<T>(action, payload, timeoutMs);
  }

  async function fetchRosterListPages(payload: Record<string, any>): Promise<any[]> {
    const allItems: any[] = [];
    let page = 1;

    while (page <= MAX_ROSTER_LIST_PAGES) {
      const data = await wsRequest<any>('roster.list', {
        ...payload,
        page,
        pageSize: ROSTER_LIST_PAGE_SIZE
      });
      const items = Array.isArray(data?.items) ? data.items : [];
      allItems.push(...items);

      if (data?.hasMore !== true || items.length === 0) {
        return allItems;
      }

      page += 1;
    }

    console.warn(
      `[rosterStore] Stopped roster pagination after ${MAX_ROSTER_LIST_PAGES} pages for guild ${payload.guildId}`
    );
    return allItems;
  }

  function isRosterNotFoundError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return message.includes('NOT_FOUND') && message.includes('Roster not found');
  }

  function removeRosterEverywhere(state: RosterCache, rosterId: string): RosterCache {
    const normalizedRosterId = String(rosterId);
    return {
      ...state,
      linkedRosters: state.linkedRosters.filter((r) => getRosterId(r) !== normalizedRosterId),
      draftRosters: state.draftRosters.filter((r) => getRosterId(r) !== normalizedRosterId),
      templateRosters: state.templateRosters.filter((r) => getRosterId(r) !== normalizedRosterId),
      archivedRosters: state.archivedRosters.filter((r) => getRosterId(r) !== normalizedRosterId)
    };
  }

  function applyRosterToState(state: RosterCache, roster: any, hasCreateOrManage: boolean): RosterCache {
    const normalizedRoster = normalizeRosterIdentity(roster);
    const rosterId = getRosterId(normalizedRoster);
    if (!rosterId) return state;

    const removed = removeRosterEverywhere(state, rosterId);

    if (normalizedRoster.archived) {
      if (!hasCreateOrManage) return removed;
      return {
        ...removed,
        archivedRosters: sortByStartTimeDesc(dedupeById([...removed.archivedRosters, normalizedRoster]))
      };
    }

    if (normalizedRoster.template) {
      if (!hasCreateOrManage) return removed;
      return {
        ...removed,
        templateRosters: sortByStartTimeDesc(dedupeById([...removed.templateRosters, normalizedRoster]))
      };
    }

    if (normalizedRoster.draft) {
      if (!hasCreateOrManage) return removed;
      return {
        ...removed,
        draftRosters: sortByStartTimeDesc(dedupeById([...removed.draftRosters, normalizedRoster]))
      };
    }

    return {
      ...removed,
      linkedRosters: sortByStartTimeDesc(dedupeById([...removed.linkedRosters, normalizedRoster]))
    };
  }

  async function cacheRosterLists(rosters: any[], archived: boolean): Promise<void> {
    const cacheType = archived ? 'rosters_archive' : 'rosters';
    const ts = Date.now();
    await Promise.all(
      rosters.map(async (roster) => {
        const id = getRosterId(roster);
        if (!id) return;
        await cacheManager.set(cacheType, id, roster, ts);
      })
    );
  }

  function partitionRosters(items: any[], hasCreateOrManage: boolean): Pick<RosterCache, 'linkedRosters' | 'draftRosters' | 'templateRosters'> {
    const linkedRosters: any[] = [];
    const draftRosters: any[] = [];
    const templateRosters: any[] = [];

    for (const roster of items) {
      const normalized = normalizeRosterIdentity(roster);
      if (!normalized || normalized.archived) continue;
      if (normalized.template) {
        if (hasCreateOrManage) templateRosters.push(normalized);
        continue;
      }
      if (normalized.draft) {
        if (hasCreateOrManage) draftRosters.push(normalized);
        continue;
      }
      linkedRosters.push(normalized);
    }

    return {
      linkedRosters: sortByStartTimeDesc(dedupeById(linkedRosters)),
      draftRosters: sortByStartTimeDesc(dedupeById(draftRosters)),
      templateRosters: sortByStartTimeDesc(dedupeById(templateRosters))
    };
  }

  function findRosterInState(state: RosterCache, rosterId: string, archived = false): any | null {
    const normalizedId = String(rosterId);
    const source = archived
      ? state.archivedRosters
      : [...state.linkedRosters, ...state.draftRosters, ...state.templateRosters];
    const found = source.find((roster) => getRosterId(roster) === normalizedId);
    return found ? normalizeRosterIdentity(found) : null;
  }

  /**
   * Apply roster.member.updated "join" to in-memory roster: add userId to roleId (confirmed or tentative).
   * Returns true if roster was found and patched; false otherwise.
   */
  function applyMemberJoin(rosterId: string, userId: string, roleId: string, status: string): boolean {
    const normalizedId = String(rosterId);
    let applied = false;
    update((state) => {
      const roster = findRosterInState(state, rosterId, false) ?? findRosterInState(state, rosterId, true);
      if (!roster) return state;
      const rosterCopy = JSON.parse(JSON.stringify(roster)) as any;
      const tentative = status === 'tentative';
      const vcGroups = rosterCopy.vcGroups ?? rosterCopy.VcGroups;
      if (!vcGroups || typeof vcGroups !== 'object') return state;
      for (const vcGroup of Object.values(vcGroups) as any[]) {
        const roles = vcGroup?.roles ?? vcGroup?.Roles;
        if (!roles || typeof roles !== 'object') continue;
        // Top-level role, or roleId may be a sub-role id
        let role = roles[roleId];
        if (!role) {
          for (const r of Object.values(roles) as any[]) {
            const subRoles = r?.subRoles ?? r?.SubRoles;
            if (subRoles && typeof subRoles === 'object' && subRoles[roleId]) {
              role = subRoles[roleId];
              break;
            }
          }
        }
        if (!role) continue;
        const arr = tentative ? (role.tentativeMemberIDs ??= []) : (role.memberIDs ??= []);
        if (!Array.isArray(arr)) continue;
        if (!arr.includes(userId)) arr.push(userId);
        if (tentative && role.memberIDs && Array.isArray(role.memberIDs)) {
          const idx = role.memberIDs.indexOf(userId);
          if (idx !== -1) role.memberIDs.splice(idx, 1);
        } else if (!tentative && role.tentativeMemberIDs && Array.isArray(role.tentativeMemberIDs)) {
          const idx = role.tentativeMemberIDs.indexOf(userId);
          if (idx !== -1) role.tentativeMemberIDs.splice(idx, 1);
        }
        applied = true;
        break;
      }
      if (!applied) return state;
      return applyRosterToState(state, rosterCopy, state.hasCreateOrManage);
    });
    if (applied) {
      const state = snapshot();
      const r = findRosterInState(state, rosterId, false) ?? findRosterInState(state, rosterId, true);
      if (r) {
        cacheManager.set('rosters', normalizedId, r, Date.now()).catch(() => {});
        cacheManager.set('rosters_archive', normalizedId, r, Date.now()).catch(() => {});
      }
    }
    return applied;
  }

  /**
   * Apply roster.member.updated "leave" to in-memory roster: remove userId from all roles.
   * Returns true if roster was found and patched; false otherwise.
   */
  function applyMemberLeave(rosterId: string, userId: string): boolean {
    const normalizedId = String(rosterId);
    let applied = false;
    function removeFromRole(role: any): boolean {
      let did = false;
      if (role?.memberIDs && Array.isArray(role.memberIDs)) {
        const idx = role.memberIDs.indexOf(userId);
        if (idx !== -1) {
          role.memberIDs.splice(idx, 1);
          did = true;
        }
      }
      if (role?.tentativeMemberIDs && Array.isArray(role.tentativeMemberIDs)) {
        const idx = role.tentativeMemberIDs.indexOf(userId);
        if (idx !== -1) {
          role.tentativeMemberIDs.splice(idx, 1);
          did = true;
        }
      }
      return did;
    }
    update((state) => {
      const roster = findRosterInState(state, rosterId, false) ?? findRosterInState(state, rosterId, true);
      if (!roster) return state;
      const rosterCopy = JSON.parse(JSON.stringify(roster)) as any;
      const vcGroups = rosterCopy.vcGroups ?? rosterCopy.VcGroups;
      if (vcGroups && typeof vcGroups === 'object') {
        for (const vcGroup of Object.values(vcGroups) as any[]) {
          const roles = vcGroup?.roles ?? vcGroup?.Roles;
          if (!roles || typeof roles !== 'object') continue;
          for (const role of Object.values(roles) as any[]) {
            if (removeFromRole(role)) applied = true;
            const subRoles = role?.subRoles ?? role?.SubRoles;
            if (subRoles && typeof subRoles === 'object') {
              for (const subRole of Object.values(subRoles) as any[]) {
                if (removeFromRole(subRole)) applied = true;
              }
            }
          }
        }
      }
      if (!applied) return state;
      return applyRosterToState(state, rosterCopy, state.hasCreateOrManage);
    });
    if (applied) {
      const state = snapshot();
      const r = findRosterInState(state, rosterId, false) ?? findRosterInState(state, rosterId, true);
      if (r) {
        cacheManager.set('rosters', normalizedId, r, Date.now()).catch(() => {});
        cacheManager.set('rosters_archive', normalizedId, r, Date.now()).catch(() => {});
      }
    }
    return applied;
  }

  /**
   * Apply roster.updated "owner_transferred" to in-memory roster: set ownerID to targetUserId.
   * Returns true if roster was found and patched; false otherwise.
   */
  function applyOwnerTransferred(rosterId: string, targetUserId: string): boolean {
    const normalizedId = String(rosterId);
    let applied = false;
    update((state) => {
      const roster = findRosterInState(state, rosterId, false) ?? findRosterInState(state, rosterId, true);
      if (!roster) return state;
      const rosterCopy = JSON.parse(JSON.stringify(roster)) as any;
      rosterCopy.ownerID = targetUserId;
      rosterCopy.ownerId = targetUserId;
      applied = true;
      return applyRosterToState(state, rosterCopy, state.hasCreateOrManage);
    });
    if (applied) {
      const state = snapshot();
      const r = findRosterInState(state, rosterId, false) ?? findRosterInState(state, rosterId, true);
      if (r) {
        cacheManager.set('rosters', normalizedId, r, Date.now()).catch(() => {});
        cacheManager.set('rosters_archive', normalizedId, r, Date.now()).catch(() => {});
      }
    }
    return applied;
  }

  /**
   * Apply roster.updated event payload to store (delta-sync). When roster/rosterSummary is present, merge into state and cache without refetch.
   * Returns true if roster was applied from payload; false if caller should invalidate (e.g. legacy event without roster).
   */
  function applyRosterFromEvent(rosterId: string, action: string, rosterOrSummary: any): boolean {
    const normalizedId = String(rosterId);
    if (action === 'deleted' || action === 'archive_deleted') {
      update((s) => removeRosterEverywhere(s, normalizedId));
      cacheManager.invalidate('rosters', normalizedId).catch(() => {});
      cacheManager.invalidate('rosters_archive', normalizedId).catch(() => {});
      return true;
    }
    if (!rosterOrSummary || typeof rosterOrSummary !== 'object') {
      return false;
    }
    const roster = normalizeRosterIdentity(rosterOrSummary);
    const hasCreateOrManage = snapshot().hasCreateOrManage;
    update((state) => applyRosterToState(state, roster, hasCreateOrManage));
    const cacheType = roster.archived ? 'rosters_archive' : 'rosters';
    cacheManager.set(cacheType, normalizedId, roster, Date.now()).catch(() => {});
    return true;
  }

  async function loadFromWebSocket(
    serverId: string,
    hasCreateOrManage: boolean,
    fetchArchived: boolean,
    existingArchivedRosters: any[] = []
  ): Promise<RosterCache> {
    const listPayload = { guildId: serverId };
    const activePromise = fetchRosterListPages(listPayload);
    // Backend allows archived list for any user with canViewRoster; don't gate on create/manage
    const archivedPromise = fetchArchived
      ? fetchRosterListPages({ ...listPayload, archived: true })
      : Promise.resolve([]);

    const [activeItems, archivedItems] = await Promise.all([activePromise, archivedPromise]);

    const normalizedArchived = fetchArchived
      ? sortByStartTimeDesc(dedupeById(archivedItems.map(normalizeRosterIdentity).filter(Boolean)))
      : existingArchivedRosters;
    const partitioned = partitionRosters(activeItems, hasCreateOrManage);

    await Promise.all([
      cacheRosterLists(
        [...partitioned.linkedRosters, ...partitioned.draftRosters, ...partitioned.templateRosters],
        false
      ),
      fetchArchived ? cacheRosterLists(normalizedArchived, true) : Promise.resolve()
    ]);

    return {
      serverId,
      hasCreateOrManage,
      linkedRosters: partitioned.linkedRosters,
      draftRosters: partitioned.draftRosters,
      templateRosters: partitioned.templateRosters,
      archivedRosters: normalizedArchived,
      loading: false,
      revalidating: false,
      lastFetched: Date.now()
    };
  }

  return {
    subscribe,

    async loadRosters(serverId: string, hasCreateOrManage: boolean) {
      if (!serverId) return;

      const state = snapshot();
      const hasCachedData = state.serverId === serverId && state.lastFetched != null;
      update((s) => ({
        ...s,
        serverId,
        hasCreateOrManage,
        loading: !hasCachedData,
        revalidating: hasCachedData
      }));

      try {
        const requestKey = `${serverId}:${hasCreateOrManage ? '1' : '0'}`;
        if (!listRequestInFlight || listRequestKeyInFlight !== requestKey) {
          listRequestKeyInFlight = requestKey;
          listRequestInFlight = loadFromWebSocket(serverId, hasCreateOrManage, true).finally(() => {
            listRequestInFlight = null;
            listRequestKeyInFlight = null;
          });
        }
        const loaded = await listRequestInFlight;
        set(loaded);
      } catch (error) {
        console.error('[rosterStore] Error loading rosters via websocket:', error);
        update((state) => ({ ...state, loading: false, revalidating: false }));
        throw error;
      }
    },

    async revalidateRosters(serverId: string, hasCreateOrManage: boolean, includeArchived = false) {
      if (!serverId) return;

      update((state) => ({ ...state, serverId, hasCreateOrManage, revalidating: true }));
      try {
        const requestKey = `${serverId}:${hasCreateOrManage ? '1' : '0'}:${includeArchived ? '1' : '0'}`;
        const existingArchived = includeArchived ? [] : snapshot().archivedRosters;
        if (!listRequestInFlight || listRequestKeyInFlight !== requestKey) {
          listRequestKeyInFlight = requestKey;
          listRequestInFlight = loadFromWebSocket(
            serverId,
            hasCreateOrManage,
            includeArchived,
            existingArchived
          ).finally(() => {
            listRequestInFlight = null;
            listRequestKeyInFlight = null;
          });
        }
        const loaded = await listRequestInFlight;
        set(loaded);
      } catch (error) {
        console.error('[rosterStore] Error revalidating rosters via websocket:', error);
        update((state) => ({ ...state, revalidating: false }));
        throw error;
      }
    },

    async getRoster(rosterId: string, serverId: string): Promise<any | null> {
      const normalizedId = String(rosterId);
      const inArchivedState = findRosterInState(snapshot(), normalizedId, true);
      if (inArchivedState) {
        return this.getArchivedRoster(normalizedId, serverId);
      }

      try {
        const inState = findRosterInState(snapshot(), normalizedId, false);
        if (inState) {
          const hasCreateOrManage = snapshot().hasCreateOrManage;
          queueMicrotask(() => {
            this.refreshRosterInBackground(normalizedId, hasCreateOrManage).catch((error) => {
              console.error('Error refreshing roster in background:', error);
            });
          });
          return inState;
        }

        const cached = await cacheManager.get('rosters', normalizedId);
        if (cached?.data) {
          const hasCreateOrManage = snapshot().hasCreateOrManage;
          queueMicrotask(() => {
            this.refreshRosterInBackground(normalizedId, hasCreateOrManage).catch((error) => {
              console.error('Error refreshing roster in background:', error);
            });
          });
          return normalizeRosterIdentity(cached.data);
        }

        const response = await wsRequest<any>('roster.get', {
          rosterId: normalizedId,
          archived: false,
          guildId: serverId
        });
        const roster = normalizeRosterIdentity(response?.roster);
        if (!roster) return null;

        await cacheManager.set('rosters', normalizedId, roster, Date.now());
        update((state) => applyRosterToState(state, roster, true));
        return roster;
      } catch (error) {
        if (!isRosterNotFoundError(error)) {
          console.error('Error getting roster via websocket:', error);
        }
        await cacheManager.invalidate('rosters', normalizedId);
        return this.getArchivedRoster(normalizedId, serverId);
      }
    },

    async getRosterOrArchived(
      rosterId: string,
      serverId: string,
      options?: { archived?: boolean }
    ): Promise<any | null> {
      const normalizedId = String(rosterId);
      if (options?.archived === true) {
        return this.getArchivedRoster(normalizedId, serverId);
      }
      if (options?.archived === false) {
        return this.getRoster(normalizedId, serverId);
      }
      if (findRosterInState(snapshot(), normalizedId, true)) {
        return this.getArchivedRoster(normalizedId, serverId);
      }
      return this.getRoster(normalizedId, serverId);
    },

    async getArchivedRoster(rosterId: string, serverId: string): Promise<any | null> {
      try {
        const inState = findRosterInState(snapshot(), rosterId, true);
        if (inState) {
          const hasCreateOrManage = snapshot().hasCreateOrManage;
          if (!hasFullArchivedRosterDetail(inState)) {
            queueMicrotask(() => {
              this.refreshArchivedRosterInBackground(rosterId, hasCreateOrManage).catch((error) => {
                console.error('Error refreshing archived roster in background:', error);
              });
            });
          }
          return inState;
        }

        const cached = await cacheManager.get('rosters_archive', rosterId);
        if (cached?.data) {
          const normalizedCached = normalizeRosterIdentity(cached.data);
          const hasCreateOrManage = snapshot().hasCreateOrManage;
          if (!hasFullArchivedRosterDetail(normalizedCached)) {
            queueMicrotask(() => {
              this.refreshArchivedRosterInBackground(rosterId, hasCreateOrManage).catch((error) => {
                console.error('Error refreshing archived roster in background:', error);
              });
            });
          }
          return normalizedCached;
        }

        const response = await wsRequest<any>('roster.get', { rosterId, archived: true, guildId: serverId });
        const roster = normalizeRosterIdentity(response?.roster);
        if (!roster) return null;

        await cacheManager.set('rosters_archive', rosterId, roster, Date.now());
        update((state) => applyRosterToState(state, { ...roster, archived: true }, true));
        return roster;
      } catch (error) {
        console.error('Error getting archived roster via websocket:', error);
        const cached = await cacheManager.get('rosters_archive', rosterId);
        return normalizeRosterIdentity(cached?.data) || null;
      }
    },

    async refreshRosterInBackground(rosterId: string, hasCreateOrManage = true): Promise<any | null> {
      if (rosterRefreshInFlight.has(rosterId)) {
        return rosterRefreshInFlight.get(rosterId)!;
      }

      const request = (async () => {
      try {
        const serverId = snapshot().serverId;
        if (!serverId) return null;
        const response = await wsRequest<any>('roster.get', { rosterId, archived: false, guildId: serverId });
        const roster = normalizeRosterIdentity(response?.roster);
        if (!roster) return null;
        await cacheManager.set('rosters', rosterId, roster, Date.now());
        update((state) => applyRosterToState(state, roster, hasCreateOrManage));
        return roster;
      } catch (error) {
        if (isRosterNotFoundError(error)) {
          await cacheManager.invalidate('rosters', rosterId);
          return this.refreshArchivedRosterInBackground(rosterId, hasCreateOrManage);
        }
        console.error('Error refreshing roster via websocket:', error);
        return null;
      }
      })();

      rosterRefreshInFlight.set(rosterId, request);
      return request.finally(() => {
        rosterRefreshInFlight.delete(rosterId);
      });
    },

    async refreshArchivedRosterInBackground(rosterId: string, hasCreateOrManage = true): Promise<any | null> {
      if (archivedRosterRefreshInFlight.has(rosterId)) {
        return archivedRosterRefreshInFlight.get(rosterId)!;
      }

      const request = (async () => {
      try {
        const serverId = snapshot().serverId;
        if (!serverId) return null;
        const response = await wsRequest<any>('roster.get', { rosterId, archived: true, guildId: serverId });
        const roster = normalizeRosterIdentity(response?.roster);
        if (!roster) return null;
        await cacheManager.set('rosters_archive', rosterId, roster, Date.now());
        update((state) => applyRosterToState(state, { ...roster, archived: true }, hasCreateOrManage));
        return roster;
      } catch (error) {
        console.error('Error refreshing archived roster via websocket:', error);
        return null;
      }
      })();

      archivedRosterRefreshInFlight.set(rosterId, request);
      return request.finally(() => {
        archivedRosterRefreshInFlight.delete(rosterId);
      });
    },

    async deleteOrArchiveRoster(rosterId: string, archive: boolean): Promise<{ success: boolean; error?: string }> {
      try {
        const state = snapshot();
        if (!state.serverId) {
          return { success: false, error: 'Missing server context for roster mutation' };
        }

        const action = archive ? 'roster.archive' : 'roster.delete';
        await wsRequest(action, { guildId: state.serverId, rosterId });

        await Promise.all([
          cacheManager.invalidate('rosters', rosterId),
          cacheManager.invalidate('rosters_archive', rosterId)
        ]);

        update((current) => removeRosterEverywhere(current, rosterId));
        return { success: true };
      } catch (error: any) {
        console.error('Error mutating roster via websocket:', error);
        return { success: false, error: error?.message || 'Roster websocket mutation failed' };
      }
    },

    invalidate() {
      const current = snapshot();
      if (current.serverId) {
        queueMicrotask(() => {
          this.revalidateRosters(current.serverId as string, current.hasCreateOrManage, true).catch((error) => {
            console.error('Roster revalidation error:', error);
          });
        });
      }
    },

    async invalidateRoster(rosterId: string) {
      await Promise.all([
        cacheManager.invalidate('rosters', rosterId),
        cacheManager.invalidate('rosters_archive', rosterId)
      ]);

      const current = snapshot();
      const rosterInArchive = current.archivedRosters.some((r) => getRosterId(r) === String(rosterId));
      if (rosterInArchive) {
        queueMicrotask(() => {
          this.refreshArchivedRosterInBackground(rosterId, current.hasCreateOrManage).catch((error) => {
            console.error('Roster archived targeted refresh error:', error);
          });
        });
        return;
      }

      const rosterInActive = [
        ...current.linkedRosters,
        ...current.draftRosters,
        ...current.templateRosters
      ].some((r) => getRosterId(r) === String(rosterId));

      if (rosterInActive) {
        queueMicrotask(() => {
          this.refreshRosterInBackground(rosterId, current.hasCreateOrManage).catch((error) => {
            console.error('Roster targeted refresh error:', error);
          });
        });
      }
    },

    invalidateRosterLists() {
      const current = snapshot();
      if (current.serverId) {
        queueMicrotask(() => {
          this.revalidateRosters(current.serverId as string, current.hasCreateOrManage, true).catch((error) => {
            console.error('Roster list revalidation error:', error);
          });
        });
      }
    },

    invalidateShowcase(guildId: string) {
      console.debug('[rosterStore] Showcase invalidated for guild:', guildId);
    },

    removeRoster(rosterId: string) {
      update((s) => removeRosterEverywhere(s, rosterId));
    },

    applyRosterFromEvent(rosterId: string, action: string, rosterOrSummary: any) {
      const applied = applyRosterFromEvent(rosterId, action, rosterOrSummary);
      if (!applied) {
        this.invalidateRoster(rosterId);
        if (action === 'published' || action === 'archived') {
          this.invalidateRosterLists();
        }
      }
    },

    applyMemberJoin(rosterId: string, userId: string, roleId: string, status: string): boolean {
      return applyMemberJoin(rosterId, userId, roleId, status);
    },

    applyMemberLeave(rosterId: string, userId: string): boolean {
      return applyMemberLeave(rosterId, userId);
    },

    applyOwnerTransferred(rosterId: string, targetUserId: string): boolean {
      return applyOwnerTransferred(rosterId, targetUserId);
    },

    clear() {
      set(initialState);
    }
  };
}

const rosterStore = createRosterStore();

export const allRosters = derived(rosterStore, ($store) => [
  ...$store.linkedRosters,
  ...$store.draftRosters,
  ...$store.templateRosters
]);

export const activeRosters = derived(rosterStore, ($store) => [
  ...$store.linkedRosters,
  ...$store.draftRosters
]);

export { rosterStore };
