/**
 * Generic collaboration store for tracking room state across all entity types
 * Maintains presence, locks, and cursors for each subscribed room
 */

import { writable, derived, type Readable } from 'svelte/store';
import type {
  EntityTarget,
  RoomState,
  PresenceEntry,
  LockEntry,
  CursorEntry,
  CollabSnapshotPayload,
} from '$lib/types/collaboration';
import { makeRoomKey, parseRoomKey } from '$lib/types/collaboration';

export interface RemoteContentUpdate {
  content: string;
  userId: string;
  ts: number;
}

interface CollaborationStoreState {
  rooms: Map<string, RoomState>;
  subscribedTargets: EntityTarget[];
  /** Key: makeRoomKey(entityType, entityId) + ':' + field. Value: latest remote content for that field. */
  remoteContent: Map<string, RemoteContentUpdate>;
}

function makeContentKey(entityType: string, entityId: string, field: string): string {
  return `${makeRoomKey(entityType, entityId)}:${field}`;
}

function createCollaborationStore() {
  const { subscribe, set, update } = writable<CollaborationStoreState>({
    rooms: new Map(),
    subscribedTargets: [],
    remoteContent: new Map(),
  });

  return {
    subscribe,

    /**
     * Initialize a room from server snapshot
     */
    initializeRoom(payload: CollabSnapshotPayload) {
      update((state) => {
        const key = makeRoomKey(payload.entityType, payload.entityId);
        const presenceMap = new Map(Object.entries(payload.presence || {}));
        const locksMap = new Map(Object.entries(payload.locks || {}));

        const room: RoomState = {
          entityType: payload.entityType,
          entityId: payload.entityId,
          presence: presenceMap,
          locks: locksMap,
          cursors: new Map(),
        };

        state.rooms.set(key, room);
        return state;
      });
    },

    /**
     * Update presence for a user in a room
     */
    updatePresence(entityType: string, entityId: string, userId: string, entry: PresenceEntry) {
      update((state) => {
        const key = makeRoomKey(entityType, entityId);
        const room = state.rooms.get(key);

        if (!room) return state;

        const newPresence = new Map(room.presence);
        const newCursors = new Map(room.cursors);

        // Remove user if offline
        if (entry.status === 'offline') {
          newPresence.delete(userId);
          // Also remove their cursors
          newCursors.delete(userId);
        } else {
          newPresence.set(userId, entry);
        }

        const newRoom = { ...room, presence: newPresence, cursors: newCursors };
        const newRooms = new Map(state.rooms);
        newRooms.set(key, newRoom);
        return { ...state, rooms: newRooms };
      });
    },

    /**
     * Update cursor for a user in a room.
     * Only one active cursor per user (latest field); moving to a new field replaces the previous.
     * Uses new Map/object refs so derived stores (collabCursors) notify subscribers.
     */
    updateCursor(entityType: string, entityId: string, userId: string, entry: CursorEntry) {
      update((state) => {
        const key = makeRoomKey(entityType, entityId);
        const room = state.rooms.get(key);

        if (!room) return state;

        const newCursors = new Map(room.cursors);
        newCursors.set(userId, [entry]);
        const newRoom = { ...room, cursors: newCursors };
        const newRooms = new Map(state.rooms);
        newRooms.set(key, newRoom);
        return { ...state, rooms: newRooms };
      });
    },

    /**
     * Acquire a lock for a section in a room
     */
    acquireLock(entityType: string, entityId: string, section: string, entry: LockEntry) {
      update((state) => {
        const key = makeRoomKey(entityType, entityId);
        const room = state.rooms.get(key);

        if (!room) return state;

        const newLocks = new Map(room.locks);
        newLocks.set(section, entry);
        const newRoom = { ...room, locks: newLocks };
        const newRooms = new Map(state.rooms);
        newRooms.set(key, newRoom);
        return { ...state, rooms: newRooms };
      });
    },

    /**
     * Release a lock for a section in a room
     */
    releaseLock(entityType: string, entityId: string, section: string) {
      update((state) => {
        const key = makeRoomKey(entityType, entityId);
        const room = state.rooms.get(key);

        if (!room) return state;

        const newLocks = new Map(room.locks);
        newLocks.delete(section);
        const newRoom = { ...room, locks: newLocks };
        const newRooms = new Map(state.rooms);
        newRooms.set(key, newRoom);
        return { ...state, rooms: newRooms };
      });
    },

    /**
     * Get room state for an entity
     */
    getRoom(entityType: string, entityId: string): RoomState | undefined {
      let room: RoomState | undefined;
      const unsubscribe = subscribe((state) => {
        const key = makeRoomKey(entityType, entityId);
        room = state.rooms.get(key);
      });
      unsubscribe();
      return room;
    },

    /**
     * Update subscribed targets
     */
    setSubscribedTargets(targets: EntityTarget[]) {
      update((state) => ({
        ...state,
        subscribedTargets: targets,
      }));
    },

    /**
     * Add a subscribed target
     */
    addSubscribedTarget(target: EntityTarget) {
      update((state) => {
        if (state.subscribedTargets.some((t) => t.entityType === target.entityType && t.entityId === target.entityId)) {
          return state;
        }
        return {
          ...state,
          subscribedTargets: [...state.subscribedTargets, target],
        };
      });
    },

    /**
     * Remove a subscribed target
     */
    removeSubscribedTarget(target: EntityTarget) {
      update((state) => ({
        ...state,
        subscribedTargets: state.subscribedTargets.filter(
          (t) => !(t.entityType === target.entityType && t.entityId === target.entityId)
        ),
      }));
    },

    /**
     * Set latest remote content for a field (from collab.content event)
     */
    setRemoteContent(entityType: string, entityId: string, field: string, remoteUpdate: RemoteContentUpdate) {
      update((state) => {
        const key = makeContentKey(entityType, entityId, field);
        const next = new Map(state.remoteContent);
        next.set(key, remoteUpdate);
        return { ...state, remoteContent: next };
      });
    },

    /**
     * Clear all room data and subscriptions
     */
    clear() {
      set({
        rooms: new Map(),
        subscribedTargets: [],
        remoteContent: new Map(),
      });
    },
  };
}

export const collaborationStore = createCollaborationStore();

/**
 * Derived store for presence in a specific room
 */
export function collabPresence(
  entityType: string,
  entityId: string
): Readable<Map<string, PresenceEntry>> {
  return derived(collaborationStore, ($store) => {
    const room = $store.rooms.get(makeRoomKey(entityType, entityId));
    return room?.presence || new Map();
  });
}

/**
 * Derived store for locks in a specific room
 */
export function collabLocks(
  entityType: string,
  entityId: string
): Readable<Map<string, LockEntry>> {
  return derived(collaborationStore, ($store) => {
    const room = $store.rooms.get(makeRoomKey(entityType, entityId));
    return room?.locks || new Map();
  });
}

/**
 * Derived store for cursors in a specific room
 */
export function collabCursors(
  entityType: string,
  entityId: string
): Readable<Map<string, CursorEntry[]>> {
  return derived(collaborationStore, ($store) => {
    const room = $store.rooms.get(makeRoomKey(entityType, entityId));
    return room?.cursors || new Map();
  });
}

/**
 * Derived store for active users (non-offline presence) in a specific room
 */
export function collabActiveUsers(
  entityType: string,
  entityId: string
): Readable<Map<string, PresenceEntry>> {
  return derived(collabPresence(entityType, entityId), ($presence) => {
    const active = new Map<string, PresenceEntry>();
    $presence.forEach((entry, userId) => {
      if (entry.status !== 'offline') {
        active.set(userId, entry);
      }
    });
    return active;
  });
}

/**
 * Derived store for latest remote content for a specific field (for instant text sync)
 */
export function collabRemoteContent(
  entityType: string,
  entityId: string,
  field: string
): Readable<RemoteContentUpdate | undefined> {
  return derived(collaborationStore, ($store) => {
    const key = makeContentKey(entityType, entityId, field);
    return $store.remoteContent.get(key);
  });
}
