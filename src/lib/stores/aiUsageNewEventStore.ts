import { writable } from 'svelte/store';

export interface AiUsageNewEventPayload {
  guildId: string;
  event: {
    timestamp: number;
    feature?: string;
    model?: string;
    totalTokens?: number;
    creditsUsed?: number;
    userId?: string;
    inputTokens?: number;
    outputTokens?: number;
    requestId?: string;
  };
}

const initialState: AiUsageNewEventPayload | null = null;

function createAiUsageNewEventStore() {
  const { subscribe, set } = writable<AiUsageNewEventPayload | null>(initialState);

  return {
    subscribe,
    /** Called by WS dispatcher when ai.usage.new is received. */
    setNewEvent: (guildId: string, event: AiUsageNewEventPayload['event']) => {
      set({ guildId, event });
    }
  };
}

export const aiUsageNewEventStore = createAiUsageNewEventStore();
