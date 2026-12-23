/**
 * Generic collaboration event handlers
 * Routes collab.* events to the collaboration store
 * Works for any entity type (rosters, polls, KB articles, etc.)
 */

import { collaborationStore } from '$lib/stores/collaborationStore';
import type {
  CollabSnapshotPayload,
  CollabPresencePayload,
  CollabCursorPayload,
  CollabContentPayload,
  CollabLockPayload,
  PresenceEntry,
} from '$lib/types/collaboration';

/**
 * Normalize presence entries from server (may send updatedAt; client expects ts).
 */
function normalizeSnapshotPresence(
  presence: Record<string, { userId?: string; status?: string; ts?: number; updatedAt?: number }> | undefined
): Record<string, PresenceEntry> {
  if (!presence || typeof presence !== 'object') return {};
  const out: Record<string, PresenceEntry> = {};
  for (const [userId, entry] of Object.entries(presence)) {
    if (!entry) continue;
    const ts = entry.ts ?? entry.updatedAt ?? 0;
    const status = (entry.status as PresenceEntry['status']) ?? 'active';
    out[userId] = { userId: entry.userId ?? userId, status, ts };
  }
  return out;
}

/**
 * Handle collab.snapshot event - initializes room state from server
 */
export function handleCollabSnapshot(payload: any): void {
  try {
    const raw = payload as CollabSnapshotPayload & {
      presence?: Record<string, { userId?: string; status?: string; ts?: number; updatedAt?: number }>;
    };
    const snapshot: CollabSnapshotPayload = {
      entityType: raw.entityType,
      entityId: raw.entityId,
      presence: normalizeSnapshotPresence(raw.presence),
      locks: raw.locks ?? {},
    };
    collaborationStore.initializeRoom(snapshot);
    // Apply snapshot content so joiners get latest collab state
    const contentByField = (raw as { content?: Record<string, { content?: string; userId?: string; ts?: number }> }).content;
    if (contentByField && typeof contentByField === 'object') {
      for (const [field, entry] of Object.entries(contentByField)) {
        if (entry && typeof entry === 'object' && field) {
          collaborationStore.setRemoteContent(raw.entityType, raw.entityId, field, {
            content: entry.content ?? '',
            userId: entry.userId ?? '__snapshot__',
            ts: entry.ts ?? Date.now(),
          });
        }
      }
    }
    console.debug('[Collab] Room initialized:', {
      entityType: snapshot.entityType,
      entityId: snapshot.entityId,
      presenceCount: Object.keys(snapshot.presence).length,
      lockCount: Object.keys(snapshot.locks).length,
    });
  } catch (error) {
    console.error('[Collab] Error handling snapshot:', error);
  }
}

/**
 * Handle collab.presence event - update user presence in room
 */
export function handleCollabPresence(payload: any): void {
  try {
    const presenceEvent = payload as CollabPresencePayload;
    collaborationStore.updatePresence(
      presenceEvent.entityType,
      presenceEvent.entityId,
      presenceEvent.userId,
      {
        userId: presenceEvent.userId,
        status: presenceEvent.status,
        ts: presenceEvent.ts,
      }
    );
    console.debug('[Collab] Presence updated:', {
      entityType: presenceEvent.entityType,
      entityId: presenceEvent.entityId,
      userId: presenceEvent.userId,
      status: presenceEvent.status,
    });
  } catch (error) {
    console.error('[Collab] Error handling presence:', error);
  }
}

/**
 * Handle collab.cursor event - track user cursor position
 */
export function handleCollabCursor(payload: any): void {
  try {
    const cursorEvent = payload as CollabCursorPayload;
    let context = cursorEvent.context;
    // Fallback when server omits context: use position as vcGroupIndex for vcGroups field
    if (!context && cursorEvent.field === 'vcGroups' && typeof cursorEvent.position === 'number') {
      context = { vcGroupIndex: cursorEvent.position, roleId: undefined };
    }
    collaborationStore.updateCursor(
      cursorEvent.entityType,
      cursorEvent.entityId,
      cursorEvent.userId,
      {
        userId: cursorEvent.userId,
        field: cursorEvent.field,
        position: cursorEvent.position ?? 0,
        selectionStart: cursorEvent.selectionStart ?? 0,
        selectionEnd: cursorEvent.selectionEnd ?? 0,
        ts: cursorEvent.ts ?? Date.now(),
        ...(context && typeof context === 'object' ? { context } : {}),
      }
    );
    if (cursorEvent.field === 'vcGroups') {
      console.debug('[Collab VC] Received vcGroups cursor', {
        userId: cursorEvent.userId,
        context: cursorEvent.context ?? null,
      });
    }
    console.debug('[Collab] Cursor updated:', {
      entityType: cursorEvent.entityType,
      entityId: cursorEvent.entityId,
      userId: cursorEvent.userId,
      field: cursorEvent.field,
      context: cursorEvent.context ?? null,
    });
  } catch (error) {
    console.error('[Collab] Error handling cursor:', error);
  }
}

/**
 * Handle collab.content event - latest remote content for a field (instant text sync)
 */
export function handleCollabContent(payload: unknown): void {
  try {
    const contentEvent = payload as CollabContentPayload;
    collaborationStore.setRemoteContent(
      contentEvent.entityType,
      contentEvent.entityId,
      contentEvent.field,
      {
        content: contentEvent.content ?? '',
        userId: contentEvent.userId,
        ts: contentEvent.ts ?? Date.now(),
      }
    );
    console.debug('[Collab] Content updated:', {
      entityType: contentEvent.entityType,
      entityId: contentEvent.entityId,
      field: contentEvent.field,
      userId: contentEvent.userId,
    });
  } catch (error) {
    console.error('[Collab] Error handling content:', error);
  }
}

/**
 * Handle collab.lock event - track section locks
 */
export function handleCollabLock(payload: any): void {
  try {
    const lockEvent = payload as CollabLockPayload;

    if (lockEvent.locked) {
      collaborationStore.acquireLock(
        lockEvent.entityType,
        lockEvent.entityId,
        lockEvent.section,
        {
          userId: lockEvent.userId,
          expiresAt: lockEvent.expiresAt || Date.now() + 30000,
        }
      );
    } else {
      collaborationStore.releaseLock(lockEvent.entityType, lockEvent.entityId, lockEvent.section);
    }
    console.debug('[Collab] Lock updated:', {
      entityType: lockEvent.entityType,
      entityId: lockEvent.entityId,
      section: lockEvent.section,
      locked: lockEvent.locked,
      userId: lockEvent.userId,
    });
  } catch (error) {
    console.error('[Collab] Error handling lock:', error);
  }
}
