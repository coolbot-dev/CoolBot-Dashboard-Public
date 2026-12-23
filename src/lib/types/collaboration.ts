/**
 * Generic collaboration types for extensible entity-based collaboration
 * Works for rosters, polls, KB articles, and any future entity type
 */

/**
 * Entity target - identifies a collaboration room
 */
export interface EntityTarget {
  entityType: string;
  entityId: string;
}

/**
 * Collaboration room key derived from EntityTarget
 */
export function makeRoomKey(entityType: string, entityId: string): string {
  return `${entityType}:${entityId}`;
}

export function parseRoomKey(key: string): EntityTarget {
  const [entityType, entityId] = key.split(':');
  return { entityType, entityId };
}

/**
 * Presence entry for a single user in a collaboration room
 */
export interface PresenceEntry {
  userId: string;
  status: 'active' | 'idle' | 'offline';
  ts: number;
}

/**
 * Lock entry for a section in a collaboration room
 */
export interface LockEntry {
  userId: string;
  expiresAt: number;
}

/**
 * Optional context for structured fields (e.g. vcGroups: which group/role is focused)
 */
export interface CollabCursorContext {
  vcGroupIndex?: number;
  roleId?: string;
}

/**
 * Cursor entry for a user editing a field
 */
export interface CursorEntry {
  userId: string;
  field: string;
  position: number;
  selectionStart: number;
  selectionEnd: number;
  ts: number;
  /** Optional context for structured fields (e.g. vcGroups) */
  context?: CollabCursorContext;
}

/**
 * Complete room state - keyed by section for locks, by userId for presence/cursors
 */
export interface RoomState {
  entityType: string;
  entityId: string;
  presence: Map<string, PresenceEntry>;
  locks: Map<string, LockEntry>;
  cursors: Map<string, CursorEntry[]>; // Map of userId -> array of cursor entries
}

/**
 * Collaboration snapshot payload from server
 */
export interface CollabSnapshotPayload {
  entityType: string;
  entityId: string;
  presence: Record<string, PresenceEntry>;
  locks: Record<string, LockEntry>;
}

/**
 * Collaboration presence event payload from server
 */
export interface CollabPresencePayload {
  entityType: string;
  entityId: string;
  userId: string;
  status: 'active' | 'idle' | 'offline';
  ts: number;
}

/**
 * Collaboration cursor event payload from server
 */
export interface CollabCursorPayload {
  entityType: string;
  entityId: string;
  userId: string;
  field: string;
  position: number;
  selectionStart: number;
  selectionEnd: number;
  ts: number;
  /** Optional context for structured fields (e.g. vcGroups) */
  context?: CollabCursorContext;
}

/**
 * Collaboration lock event payload from server
 */
export interface CollabLockPayload {
  entityType: string;
  entityId: string;
  section: string;
  userId: string;
  locked: boolean;
  expiresAt?: number;
}

/**
 * Collaboration content event payload from server (instant text sync)
 */
export interface CollabContentPayload {
  entityType: string;
  entityId: string;
  userId: string;
  field: string;
  content: string;
  ts: number;
}
