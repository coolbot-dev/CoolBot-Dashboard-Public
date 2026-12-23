const PROCESSED_EVENT_TTL_MS = 1000 * 60 * 60 * 24;
const processedEvents = new Map<string, number>();

function pruneExpiredEvents(now: number): void {
  for (const [eventId, expiresAt] of processedEvents.entries()) {
    if (expiresAt <= now) {
      processedEvents.delete(eventId);
    }
  }
}

export function markStripeEventProcessed(eventId: string): boolean {
  const now = Date.now();
  pruneExpiredEvents(now);

  if (processedEvents.has(eventId)) {
    return false;
  }

  processedEvents.set(eventId, now + PROCESSED_EVENT_TTL_MS);
  return true;
}
