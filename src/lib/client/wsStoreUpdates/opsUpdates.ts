import { opsLiveContextByGuild } from '$lib/stores/opsLiveContextStore';

export function handleOpsContextUpdated(payload: Record<string, unknown>, guildId: string): void {
  const ctx = payload.context;
  if (ctx && typeof ctx === 'object') {
    opsLiveContextByGuild.update((m) => ({ ...m, [guildId]: ctx as Record<string, unknown> }));
  }
}
