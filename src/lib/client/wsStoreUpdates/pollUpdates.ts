import { pollStore } from '$lib/stores/pollStore';

export function handlePollVoteUpdated(payload: any): void {
  const { pollId, userId, selectedOptionIds, source, guildId } = payload;

  // Invalidate the poll to refetch vote counts
  pollStore.invalidatePoll(pollId);
}

export function handlePollClosed(payload: any): void {
  const { pollId, closedBy, source } = payload;

  // Mark poll as closed and invalidate
  pollStore.invalidatePoll(pollId);

  // Refetch poll lists if guildId is in payload
  pollStore.invalidatePollLists();
}

export function handlePollUpdated(payload: any): void {
  const { pollId, action, updatedBy, state, source } = payload;

  // Actions: created, updated, published, closed, deleted

  if (action === 'deleted') {
    // Remove from store
    pollStore.removePoll(pollId);
  } else {
    // Invalidate poll
    pollStore.invalidatePoll(pollId);

    // Refetch lists if state changed
    if (action === 'published' || action === 'closed') {
      pollStore.invalidatePollLists();
    }
  }
}
