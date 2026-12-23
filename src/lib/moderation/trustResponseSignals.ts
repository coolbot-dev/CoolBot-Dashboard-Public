import {
  normalizeModerationSignalRow,
  type ModerationSignalRow
} from '$lib/stores/moderationStore';

function isActiveUnexpired(r: ModerationSignalRow): boolean {
  if (String(r.status ?? '').toLowerCase() !== 'active') return false;
  const exp = r.expiresAt;
  if (exp == null || !Number.isFinite(exp)) return true;
  return exp >= Date.now();
}

/**
 * Rows to show for Ack / active trust penalties. Prefers `activeSignals` from
 * `moderation.trust.get` (matches server-side scoring). Falls back to filtering timeline
 * `signals` when talking to an older bot.
 */
export function moderationTableSignalsFromTrustGet(
  trustRes: Record<string, unknown> | null | undefined,
  serverId: string
): ModerationSignalRow[] {
  if (!trustRes) return [];
  if (Object.prototype.hasOwnProperty.call(trustRes, 'activeSignals')) {
    const raw = trustRes['activeSignals'];
    if (!Array.isArray(raw)) return [];
    return raw
      .map((x) => normalizeModerationSignalRow(serverId, x as Record<string, unknown>))
      .filter((r): r is ModerationSignalRow => r != null);
  }
  const timeline = Array.isArray(trustRes['signals']) ? trustRes['signals'] : [];
  return timeline
    .map((x) => normalizeModerationSignalRow(serverId, x as Record<string, unknown>))
    .filter((r): r is ModerationSignalRow => r != null)
    .filter(isActiveUnexpired);
}

/** Fast count for overview strips when only `activeSignals.length` is needed (avoids normalizing every row). */
export function activeSignalCountFromTrustGet(
  trustRes: Record<string, unknown> | null | undefined,
  serverId: string
): number {
  if (!trustRes) return 0;
  if (Object.prototype.hasOwnProperty.call(trustRes, 'activeSignals')) {
    const raw = trustRes['activeSignals'];
    return Array.isArray(raw) ? raw.length : 0;
  }
  return moderationTableSignalsFromTrustGet(trustRes, serverId).length;
}
