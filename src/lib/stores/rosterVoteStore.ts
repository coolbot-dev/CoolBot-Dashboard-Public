import { get, writable } from 'svelte/store';
import { getExistingWSClient, getWSClient } from '$lib/client/wsClient';

declare global {
  interface Window {
    __COOLBOT_API_BASE_URL__?: string;
  }
}

export interface RosterVoteSlot {
  snowflakeID: string;
  guildId: string;
  scheduledAtMs: number;
  voteClosesAtMs: number | null;
  templateIds: string[];
  status: 'open' | 'closed' | 'posted';
  winnerTemplateId?: string | null;
  postedRosterId?: string | null;
  /** Discord user id — receives posted roster when this slot wins. */
  ownerUserId?: string | null;
}

export interface SlotResultRow {
  templateId: string;
  templateName?: string;
  count: number;
}

export interface VoterEntry {
  userId: string;
  templateId: string;
}

export interface SlotVoteResults {
  results: SlotResultRow[];
  myVote: { templateId: string } | null;
  leaderTemplateId: string | null;
  tie: boolean;
  totalVotes: number;
  /** Roster create/manage only: who voted for which template. */
  voterBreakdown?: VoterEntry[];
}

export interface BoardSlotSummary {
  slot: RosterVoteSlot;
  results?: {
    results?: SlotResultRow[];
    leaderTemplateId?: string | null;
    tie?: boolean;
    totalVotes?: number;
  } | null;
  leaderLabel?: string | null;
  leaderCount?: number;
}

export interface BoardStatus {
  guildId: string | null;
  channelId: string | null;
  messageId: string | null;
  messageUrl: string | null;
  updatedAtMs: number;
  linked: boolean;
  slots: BoardSlotSummary[];
}

export interface RosterVoteState {
  serverId: string | null;
  slots: RosterVoteSlot[];
  slotsLoading: boolean;
  slotResults: Record<string, SlotVoteResults>;
  selectedSlotId: string | null;
  boardStatus: BoardStatus | null;
  boardLoading: boolean;
  error: string | null;
}

const emptyResults = (): SlotVoteResults => ({
  results: [],
  myVote: null,
  leaderTemplateId: null,
  tie: false,
  totalVotes: 0,
  voterBreakdown: undefined
});

const initialState: RosterVoteState = {
  serverId: null,
  slots: [],
  slotsLoading: false,
  slotResults: {},
  selectedSlotId: null,
  boardStatus: null,
  boardLoading: false,
  error: null
};

function sortSlots(slots: RosterVoteSlot[]): RosterVoteSlot[] {
  return [...slots].sort((a, b) => (a.scheduledAtMs ?? 0) - (b.scheduledAtMs ?? 0));
}

function normalizeResults(payload: Partial<SlotVoteResults> | null | undefined): SlotVoteResults {
  const vb = payload?.voterBreakdown;
  return {
    results: Array.isArray(payload?.results) ? payload.results : [],
    myVote: payload?.myVote ?? null,
    leaderTemplateId: payload?.leaderTemplateId ?? null,
    tie: Boolean(payload?.tie),
    totalVotes: typeof payload?.totalVotes === 'number' ? payload.totalVotes : 0,
    voterBreakdown: Array.isArray(vb)
      ? vb.filter(
          (row): row is VoterEntry =>
            !!row &&
            typeof row === 'object' &&
            typeof (row as VoterEntry).userId === 'string' &&
            typeof (row as VoterEntry).templateId === 'string'
        )
      : undefined
  };
}

function normalizeBoardStatus(board: any, guildId: string): BoardStatus {
  return {
    guildId: board?.guildId ?? guildId,
    channelId: board?.channelId ?? null,
    messageId: board?.messageId ?? null,
    messageUrl: board?.messageUrl ?? null,
    updatedAtMs: typeof board?.updatedAtMs === 'number' ? board.updatedAtMs : 0,
    linked: Boolean(board?.linked),
    slots: Array.isArray(board?.slots) ? board.slots : []
  };
}

function pickDefaultSelectedSlot(slots: RosterVoteSlot[], preferredId?: string | null): string | null {
  if (preferredId && slots.some((slot) => slot.snowflakeID === preferredId)) {
    return preferredId;
  }

  const now = Date.now();
  const firstUpcomingOpen = slots.find(
    (slot) =>
      slot.status === 'open' &&
      slot.scheduledAtMs >= now &&
      (!slot.voteClosesAtMs || slot.voteClosesAtMs > now)
  );
  if (firstUpcomingOpen) return firstUpcomingOpen.snowflakeID;

  return slots[0]?.snowflakeID ?? null;
}

function pruneSlotResults(
  slotResults: Record<string, SlotVoteResults>,
  slots: RosterVoteSlot[]
): Record<string, SlotVoteResults> {
  const allowedIds = new Set(slots.map((slot) => slot.snowflakeID));
  return Object.fromEntries(Object.entries(slotResults).filter(([slotId]) => allowedIds.has(slotId)));
}

function getRealtimeClient(): ReturnType<typeof getWSClient> | null {
  const existing = getExistingWSClient();
  if (existing) return existing;
  if (typeof window !== 'undefined' && window.__COOLBOT_API_BASE_URL__) {
    return getWSClient(window.__COOLBOT_API_BASE_URL__);
  }
  return null;
}

async function resolveClient(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const client = getRealtimeClient();
    if (client) {
      await client.waitForConnected(10000);
      return client;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('WebSocket client not initialized');
}

async function wsRequest<T = any>(
  action: string,
  payload: Record<string, any>,
  timeoutMs = 15000
): Promise<T> {
  const client = await resolveClient(10000);
  return client.request<T>(action, payload, timeoutMs);
}

function createRosterVoteStore() {
  const { subscribe, set, update } = writable<RosterVoteState>(initialState);

  function applySlotMutation(
    state: RosterVoteState,
    guildId: string,
    action: string,
    slotId?: string | null,
    slot?: RosterVoteSlot | null
  ): RosterVoteState {
    if (state.serverId !== guildId) return state;

    let nextSlots = [...state.slots];
    if (action === 'deleted') {
      nextSlots = nextSlots.filter((entry) => entry.snowflakeID !== slotId);
    } else if (slot) {
      const index = nextSlots.findIndex((entry) => entry.snowflakeID === slot.snowflakeID);
      if (index >= 0) nextSlots[index] = slot;
      else nextSlots.push(slot);
      nextSlots = sortSlots(nextSlots);
    }

    const nextSelectedSlotId =
      action === 'deleted' && state.selectedSlotId === slotId
        ? pickDefaultSelectedSlot(nextSlots, null)
        : pickDefaultSelectedSlot(nextSlots, state.selectedSlotId);

    const nextSlotResults =
      action === 'deleted' && slotId
        ? Object.fromEntries(
            Object.entries(state.slotResults).filter(([existingSlotId]) => existingSlotId !== slotId)
          )
        : pruneSlotResults(state.slotResults, nextSlots);

    return {
      ...state,
      slots: nextSlots,
      selectedSlotId: nextSelectedSlotId,
      slotResults: nextSlotResults
    };
  }

  return {
    subscribe,

    async loadSlots(guildId: string, fromMs: number, toMs: number) {
      update((state) => ({ ...state, serverId: guildId, slotsLoading: true, error: null }));
      try {
        const response = await wsRequest<{ slots?: RosterVoteSlot[] }>('roster.vote.slots.list', {
          guildId,
          fromMs,
          toMs
        });
        const slots = sortSlots(Array.isArray(response?.slots) ? response.slots : []);
        update((state) => ({
          ...state,
          serverId: guildId,
          slots,
          slotsLoading: false,
          error: null,
          slotResults: pruneSlotResults(state.slotResults, slots),
          selectedSlotId: pickDefaultSelectedSlot(slots, state.selectedSlotId)
        }));
        return slots;
      } catch (error: any) {
        update((state) => ({
          ...state,
          serverId: guildId,
          slotsLoading: false,
          error: error?.message ?? 'Failed to load vote slots'
        }));
        throw error;
      }
    },

    async loadSlotResults(guildId: string, slotId: string) {
      const response = await wsRequest<{
        slotId?: string;
        results?: SlotResultRow[];
        myVote?: { templateId: string } | null;
        leaderTemplateId?: string | null;
        tie?: boolean;
        totalVotes?: number;
        voterBreakdown?: VoterEntry[];
      }>('roster.vote.slot.results', { guildId, slotId });
      const nextResults = normalizeResults(response);
      update((state) => {
        if (state.serverId !== guildId) return state;
        return {
          ...state,
          slotResults: {
            ...state.slotResults,
            [slotId]: nextResults
          }
        };
      });
      return nextResults;
    },

    async ensureSlotResults(guildId: string, slotId: string, force = false) {
      const state = get({ subscribe });
      if (!force && state.serverId === guildId && state.slotResults[slotId]) {
        return state.slotResults[slotId];
      }
      return this.loadSlotResults(guildId, slotId);
    },

    async voteForSlot(guildId: string, slotId: string, templateId: string) {
      const response = await wsRequest<{
        slotId?: string;
        results?: SlotResultRow[];
        myVote?: { templateId: string } | null;
        leaderTemplateId?: string | null;
        tie?: boolean;
        totalVotes?: number;
        voterBreakdown?: VoterEntry[];
      }>('roster.vote.slot.vote', { guildId, slotId, templateId });
      const nextResults = normalizeResults(response);
      update((state) => {
        if (state.serverId !== guildId) return state;
        return {
          ...state,
          selectedSlotId: slotId,
          slotResults: {
            ...state.slotResults,
            [slotId]: nextResults
          },
          error: null
        };
      });
      return nextResults;
    },

    async loadBoardStatus(guildId: string) {
      update((state) => ({ ...state, serverId: guildId, boardLoading: true }));
      try {
        const response = await wsRequest<{ board?: BoardStatus }>('roster.vote.board.get', { guildId });
        const boardStatus = normalizeBoardStatus(response?.board, guildId);
        update((state) => ({
          ...state,
          serverId: guildId,
          boardStatus,
          boardLoading: false
        }));
        return boardStatus;
      } catch (error) {
        update((state) => ({ ...state, serverId: guildId, boardLoading: false }));
        throw error;
      }
    },

    setSelectedSlot(slotId: string | null) {
      update((state) => ({
        ...state,
        selectedSlotId: slotId
      }));
    },

    async createSlot(
      guildId: string,
      scheduledAtMs: number,
      templateIds: string[],
      voteClosesAtMs?: number,
      /** Omit to assign the dashboard user opening the WS; explicit \`null\` posts as template-organizer fallback. Discord snowflake otherwise. */
      ownerUserId?: string | null
    ) {
      const payload: Record<string, unknown> = {
        guildId,
        scheduledAtMs,
        templateIds,
        ...(typeof voteClosesAtMs === 'number' ? { voteClosesAtMs } : {})
      };
      if (ownerUserId !== undefined) {
        payload.ownerUserId = ownerUserId === null ? null : String(ownerUserId).trim();
      }
      const response = await wsRequest<{ slot?: RosterVoteSlot }>('roster.vote.slot.create', payload);
      if (response?.slot) {
        update((state) =>
          applySlotMutation(state, guildId, 'created', response.slot?.snowflakeID, response.slot)
        );
        return response.slot;
      }
      throw new Error('Vote slot was not returned from create.');
    },

    async updateSlot(
      guildId: string,
      slotId: string,
      changes: {
        scheduledAtMs?: number;
        voteClosesAtMs?: number;
        templateIds?: string[];
        /** Omit to leave unchanged; set to discord id when transferring; explicit null clears. */
        ownerUserId?: string | null;
      }
    ) {
      const response = await wsRequest<{ slot?: RosterVoteSlot }>('roster.vote.slot.update', {
        guildId,
        slotId,
        ...changes
      });
      if (response?.slot) {
        update((state) => applySlotMutation(state, guildId, 'updated', slotId, response.slot));
        return response.slot;
      }
      throw new Error('Vote slot was not returned from update.');
    },

    async deleteSlot(guildId: string, slotId: string) {
      await wsRequest('roster.vote.slot.delete', { guildId, slotId });
      update((state) => applySlotMutation(state, guildId, 'deleted', slotId, null));
    },

    applySlotUpdate(payload: {
      guildId?: string;
      action?: string;
      slotId?: string | null;
      slot?: RosterVoteSlot | null;
    }) {
      const guildId = payload?.guildId;
      if (!guildId) return;
      update((state) =>
        applySlotMutation(
          state,
          guildId,
          payload?.action ?? (payload?.slot ? 'updated' : 'deleted'),
          payload?.slotId ?? payload?.slot?.snowflakeID ?? null,
          payload?.slot ?? null
        )
      );
    },

    applySlotResultsUpdate(payload: {
      guildId?: string;
      slotId?: string;
      results?: SlotResultRow[];
      myVote?: { templateId: string } | null;
      leaderTemplateId?: string | null;
      tie?: boolean;
      totalVotes?: number;
      voterBreakdown?: VoterEntry[];
    }) {
      const guildId = payload?.guildId;
      const slotId = payload?.slotId;
      if (!guildId || !slotId) return;
      update((state) => {
        if (state.serverId !== guildId) return state;
        const existing = state.slotResults[slotId] ?? emptyResults();
        const hasVbKey = Object.prototype.hasOwnProperty.call(payload, 'voterBreakdown');
        return {
          ...state,
          slotResults: {
            ...state.slotResults,
            [slotId]: {
              results: Array.isArray(payload.results) ? payload.results : existing.results,
              myVote: payload.myVote !== undefined ? payload.myVote : existing.myVote,
              leaderTemplateId:
                payload.leaderTemplateId !== undefined
                  ? payload.leaderTemplateId
                  : existing.leaderTemplateId,
              tie: payload.tie !== undefined ? Boolean(payload.tie) : existing.tie,
              totalVotes:
                typeof payload.totalVotes === 'number' ? payload.totalVotes : existing.totalVotes,
              voterBreakdown: hasVbKey
                ? Array.isArray(payload.voterBreakdown)
                  ? payload.voterBreakdown
                  : undefined
                : existing.voterBreakdown
            }
          }
        };
      });
    },

    applyBoardStatus(guildId: string, board: BoardStatus | null) {
      update((state) => {
        if (state.serverId !== guildId) return state;
        return {
          ...state,
          boardStatus: board
        };
      });
    },

    clear() {
      set(initialState);
    }
  };
}

export const rosterVoteStore = createRosterVoteStore();

/** When true, guild vote result events refetch full slot results so manager-only voter breakdown stays correct. */
let rosterVoteManagerBreakdownRefresh = false;

export function setRosterVoteManagerBreakdownRefresh(enabled: boolean) {
  rosterVoteManagerBreakdownRefresh = enabled;
}

export function maybeReloadManagerVoteBreakdown(guildId: string, slotId: string) {
  if (!rosterVoteManagerBreakdownRefresh) return;
  const state = get(rosterVoteStore);
  if (state.serverId !== guildId) return;
  void rosterVoteStore.loadSlotResults(guildId, slotId);
}
