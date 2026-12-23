import { maybeReloadManagerVoteBreakdown, rosterVoteStore } from '$lib/stores/rosterVoteStore';

export function handleRosterVoteSlotUpdated(payload: any): void {
  const guildId = payload?.guildId ?? payload?.guild_id;
  if (!guildId) return;

  rosterVoteStore.applySlotUpdate({
    guildId,
    action: payload?.action,
    slotId: payload?.slotId ?? payload?.slot_id ?? payload?.slot?.snowflakeID ?? null,
    slot: payload?.slot ?? null
  });
}

export function handleRosterVoteSlotResultsUpdated(payload: any): void {
  const guildId = payload?.guildId ?? payload?.guild_id;
  const slotId = payload?.slotId ?? payload?.slot_id;
  if (!guildId || !slotId) return;

  const update: Parameters<(typeof rosterVoteStore)['applySlotResultsUpdate']>[0] = {
    guildId,
    slotId,
    results: payload?.results,
    myVote: payload?.myVote,
    leaderTemplateId: payload?.leaderTemplateId ?? null,
    tie: payload?.tie,
    totalVotes: payload?.totalVotes
  };
  if (payload && typeof payload === 'object' && 'voterBreakdown' in payload) {
    update.voterBreakdown = payload.voterBreakdown as { userId: string; templateId: string }[];
  }
  rosterVoteStore.applySlotResultsUpdate(update);
  maybeReloadManagerVoteBreakdown(guildId, slotId);
}
