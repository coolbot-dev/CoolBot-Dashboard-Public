export function humanizeModerationActionType(actionType: string | undefined | null): string {
  const t = String(actionType ?? '').trim().toLowerCase();
  switch (t) {
    case 'warn':
      return 'Warn';
    case 'note':
      return 'Note';
    case 'timeout':
      return 'Timeout';
    case 'kick':
      return 'Kick';
    case 'ban':
      return 'Ban';
    case 'unban':
      return 'Unban';
    case 'delete_message':
      return 'Delete message';
    default:
      return t || '—';
  }
}

/** Human-readable parameters stored on a moderation action row (API / DB shape). */
export function formatModerationActionDetails(
  row: Record<string, any>,
  channelLabel?: (channelId: string) => string
): string {
  const parts: string[] = [];
  const reason = String(row.reason ?? '').trim();
  if (reason) parts.push(`Reason: ${reason}`);

  const type = String(row.actionType ?? '').toLowerCase();
  const dur = Number(row.durationMs);
  if (type === 'timeout' && Number.isFinite(dur) && dur > 0) {
    const mins = Math.max(1, Math.round(dur / 60000));
    parts.push(`Duration: ${mins} min`);
  }

  const delRaw = row.deleteMessageDays;
  if (delRaw != null && delRaw !== '') {
    const n = Number(delRaw);
    if (!Number.isNaN(n) && n > 0 && (type === 'ban' || type === 'delete_message')) {
      parts.push(`Purge messages: ${n} day(s)`);
    }
  }

  const msgId = row.targetMessageId ? String(row.targetMessageId).trim() : '';
  if (msgId) parts.push(`Message: ${msgId}`);

  const chId = row.targetChannelId ? String(row.targetChannelId).trim() : '';
  if (chId) {
    const ch = channelLabel ? channelLabel(chId) : chId;
    parts.push(`Channel: ${ch}`);
  }

  if (row.discordSuccess === false && row.discordError) {
    parts.push(`Error: ${row.discordError}`);
  }

  return parts.length ? parts.join(' · ') : '—';
}
