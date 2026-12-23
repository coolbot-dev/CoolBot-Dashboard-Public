import { guildAuditStore, type GuildAuditEntry } from '$lib/stores/guildAuditStore';

export function handleAuditAppended(payload: any, eventGuildId?: string): void {
  const entry = payload?.entry as GuildAuditEntry | undefined;
  const guildId = eventGuildId ?? entry?.guildId ?? payload?.guildId;

  if (!guildId || !entry) {
    return;
  }

  guildAuditStore.prependEntry(guildId, {
    ...entry,
    guildId
  });
}
