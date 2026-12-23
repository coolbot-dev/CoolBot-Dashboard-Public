import { rosterStore } from '$lib/stores/rosterStore';
import { scheduleOpsContextPullFromWs } from '$lib/client/opsRealtime';

/** Normalize payload keys (server may send camelCase or snake_case) */
function norm(payload: any, key: string): string | undefined {
  const snake = key.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
  const v = payload[key] ?? payload[snake];
  return v != null ? String(v) : undefined;
}

export function handleRosterMemberUpdated(payload: any): void {
  const rosterId = norm(payload, 'rosterId');
  const action = norm(payload, 'action');
  const userId = norm(payload, 'userId');
  const status = norm(payload, 'status');
  const roleId = norm(payload, 'roleId');

  if (!rosterId) return;

  if (action === 'join' && roleId != null && status != null && userId != null) {
    const applied = rosterStore.applyMemberJoin(rosterId, userId, roleId, status);
    if (applied) return;
  }
  if (action === 'leave' && userId != null) {
    rosterStore.applyMemberLeave(rosterId, userId);
  }
  // No refetch: we only mutate in-memory + cache in the store when apply succeeds.
}

export function handleRosterUpdated(payload: any): void {
  const { rosterId, action, updatedBy, targetUserId, source } = payload;
  const rosterOrSummary = payload.roster ?? payload.rosterSummary;
  const guildIdForOps =
    typeof payload.guildId === 'string'
      ? payload.guildId
      : typeof payload.guildID === 'string'
        ? payload.guildID
        : rosterOrSummary && typeof rosterOrSummary === 'object'
          ? String((rosterOrSummary as any).guildID ?? (rosterOrSummary as any).guildId ?? '')
          : '';
  if (guildIdForOps) {
    scheduleOpsContextPullFromWs(guildIdForOps);
  }

  if (action === 'deleted' || action === 'archive_deleted') {
    rosterStore.removeRoster(rosterId);
    return;
  }
  if (rosterOrSummary != null && typeof rosterOrSummary === 'object') {
    rosterStore.applyRosterFromEvent(rosterId, action, rosterOrSummary);
    return;
  }
  if (action === 'owner_transferred' && targetUserId != null) {
    const applied = rosterStore.applyOwnerTransferred(rosterId, targetUserId);
    if (applied) return;
  }
  rosterStore.invalidateRoster(rosterId);
  if (action === 'published' || action === 'archived') {
    rosterStore.invalidateRosterLists();
  }
}

export function handleRosterShowcaseUpdated(payload: any): void {
  const { guildId, updatedBy, source } = payload;

  // Invalidate showcase data for this guild
  rosterStore.invalidateShowcase(guildId);
}
