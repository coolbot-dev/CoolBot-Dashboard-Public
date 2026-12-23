import { get, writable } from 'svelte/store';
import { getExistingWSClient, getWSClient, type WebSocketClient } from '$lib/client/wsClient';

declare global {
  interface Window {
    __COOLBOT_API_BASE_URL__?: string;
  }
}

export interface TicketMessageItem {
  messageID?: string;
  authorID?: string;
  timestamp?: number;
  authorProfileURL?: string;
  content?: string;
  attachments?: string[];
}

export interface TicketItem {
  snowflakeID: string;
  number: number;
  guildId?: string;
  categoryId?: string | null;
  categoryName?: string | null;
  categorySlug?: string | null;
  lifecycleUserId?: string | null;
  lifecycleStage?: string | null;
  lifecycleKind?: string | null;
  initatiorID?: string;
  initiatorName?: string | null;
  handlerID?: string | null;
  handlerName?: string | null;
  subject?: string | null;
  status?: string;
  closeReason?: string | null;
  closedAt?: number | null;
  lastActivityAt?: number | null;
  lastActivityUserId?: string | null;
  lastActivitySide?: string | null;
  users?: Record<string, string>;
  staff?: Record<string, string>;
  messages?: TicketMessageItem[];
}

export interface TicketsState {
  serverId: string | null;
  active: TicketItem[];
  archived: TicketItem[];
  details: Record<string, TicketItem>;
  loading: boolean;
  revalidating: boolean;
  actionTicketId: string | null;
  lastFetched: number | null;
  error: string | null;
}

const initialState: TicketsState = {
  serverId: null,
  active: [],
  archived: [],
  details: {},
  loading: false,
  revalidating: false,
  actionTicketId: null,
  lastFetched: null,
  error: null
};

function getWsClient(): WebSocketClient | null {
  const existing = getExistingWSClient();
  if (existing?.isConnected()) return existing;
  if (typeof window !== 'undefined' && window.__COOLBOT_API_BASE_URL__) {
    const client = getWSClient(window.__COOLBOT_API_BASE_URL__);
    return client?.isConnected() ? client : null;
  }
  return null;
}

function sortActive(items: TicketItem[]): TicketItem[] {
  return [...items].sort((a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0) || (b.number ?? 0) - (a.number ?? 0));
}

function sortArchived(items: TicketItem[]): TicketItem[] {
  return [...items].sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0) || (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0));
}

function hasDetailedMessages(ticket: TicketItem | undefined | null): boolean {
  return Array.isArray(ticket?.messages);
}

function normalizeTicket(ticket: TicketItem): TicketItem {
  return {
    ...ticket,
    messages: Array.isArray(ticket.messages) ? ticket.messages : ticket.messages === undefined ? undefined : []
  };
}

async function httpRequest<T>(
  path: string,
  method: 'GET' | 'POST' = 'GET',
  body?: Record<string, unknown>
): Promise<T> {
  const url = method === 'GET'
    ? `/api/tickets?path=${encodeURIComponent(path)}`
    : '/api/tickets';
  const response = await fetch(url, method === 'GET'
    ? { method }
    : {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path, ...(body ?? {}) })
      });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error?.error?.message || error?.message || error?.error || response.statusText || 'Request failed');
  }

  return response.json();
}

function upsertTicket(state: TicketsState, incoming: TicketItem): TicketsState {
  const ticket = normalizeTicket(incoming);
  const details = {
    ...state.details,
    [ticket.snowflakeID]: hasDetailedMessages(ticket)
      ? ticket
      : { ...(state.details[ticket.snowflakeID] ?? {}), ...ticket }
  };

  const removeId = (items: TicketItem[]) => items.filter((item) => item.snowflakeID !== ticket.snowflakeID);
  const isClosed = ticket.status === 'CLOSED';
  const activeBase = removeId(state.active);
  const archivedBase = removeId(state.archived);

  return {
    ...state,
    active: isClosed ? sortActive(activeBase) : sortActive([...activeBase, { ...(state.details[ticket.snowflakeID] ?? {}), ...ticket }]),
    archived: isClosed ? sortArchived([...archivedBase, { ...(state.details[ticket.snowflakeID] ?? {}), ...ticket }]) : sortArchived(archivedBase),
    details
  };
}

function replaceAllTickets(state: TicketsState, active: TicketItem[], archived: TicketItem[]): TicketsState {
  const details: Record<string, TicketItem> = { ...state.details };
  for (const ticket of [...active, ...archived]) {
    details[ticket.snowflakeID] = {
      ...(details[ticket.snowflakeID] ?? {}),
      ...normalizeTicket(ticket)
    };
  }
  return {
    ...state,
    active: sortActive(active.map(normalizeTicket)),
    archived: sortArchived(archived.map(normalizeTicket)),
    details
  };
}

function createTicketsStore() {
  const store = writable<TicketsState>(initialState);
  const { subscribe, update } = store;

  const snapshot = (): TicketsState => get(store);

  function useWs(): boolean {
    return getWsClient() != null;
  }

  async function loadTickets(serverId: string): Promise<void> {
    if (!serverId) return;
    const state = snapshot();
    const hasCached = state.serverId === serverId && state.lastFetched != null;
    update((s) => ({
      ...s,
      serverId,
      loading: !hasCached,
      revalidating: hasCached,
      error: null
    }));

    try {
      const data = await httpRequest<{ active?: TicketItem[]; archived?: TicketItem[] }>(
        `/guilds/${serverId}/tickets`
      );
      const active = Array.isArray(data?.active) ? data.active : [];
      const archived = Array.isArray(data?.archived) ? data.archived : [];
      update((s) => ({
        ...replaceAllTickets(s, active, archived),
        serverId,
        loading: false,
        revalidating: false,
        lastFetched: Date.now(),
        error: null
      }));
    } catch (error: unknown) {
      update((s) => ({
        ...s,
        loading: false,
        revalidating: false,
        error: error instanceof Error ? error.message : 'Failed to load tickets'
      }));
      throw error;
    }
  }

  async function getTicket(serverId: string, ticketId: string, force = false): Promise<TicketItem | null> {
    if (!serverId || !ticketId) return null;
    const existing = snapshot().details[ticketId];
    if (!force && hasDetailedMessages(existing)) {
      return existing;
    }

    const ticket = await httpRequest<TicketItem>(`/guilds/${serverId}/tickets/${ticketId}`);
    update((s) => upsertTicket({ ...s, serverId }, ticket));
    return snapshot().details[ticketId] ?? ticket;
  }

  async function runTicketAction(
    serverId: string,
    ticketId: string,
    route: string,
    body?: Record<string, unknown>
  ): Promise<TicketItem> {
    update((s) => ({ ...s, actionTicketId: ticketId, error: null }));
    try {
      const ticket = await httpRequest<TicketItem>(`/guilds/${serverId}/tickets/${ticketId}/${route}`, 'POST', body);
      update((s) => ({
        ...upsertTicket({ ...s, serverId }, ticket),
        actionTicketId: null
      }));
      return snapshot().details[ticketId] ?? ticket;
    } catch (error) {
      update((s) => ({
        ...s,
        actionTicketId: null,
        error: error instanceof Error ? error.message : `Failed to ${route.replace('-', ' ')}`
      }));
      throw error;
    }
  }

  async function takeTicket(serverId: string, ticketId: string): Promise<TicketItem> {
    return runTicketAction(serverId, ticketId, 'take');
  }

  async function transferTicket(serverId: string, ticketId: string, userId: string): Promise<TicketItem> {
    return runTicketAction(serverId, ticketId, 'transfer', { userId });
  }

  async function involveUser(serverId: string, ticketId: string, userId: string): Promise<TicketItem> {
    return runTicketAction(serverId, ticketId, 'involve', { userId });
  }

  async function removeUser(serverId: string, ticketId: string, userId: string): Promise<TicketItem> {
    return runTicketAction(serverId, ticketId, 'remove-user', { userId });
  }

  async function closeTicket(serverId: string, ticketId: string, reason: string): Promise<TicketItem> {
    return runTicketAction(serverId, ticketId, 'close', { reason });
  }

  async function approveApplication(serverId: string, ticketId: string, reason?: string): Promise<TicketItem> {
    return runTicketAction(serverId, ticketId, 'approve-application', reason ? { reason } : {});
  }

  async function rejectApplication(serverId: string, ticketId: string, reason?: string): Promise<TicketItem> {
    return runTicketAction(serverId, ticketId, 'reject-application', reason ? { reason } : {});
  }

  function applyEvent(guildId: string, ticketId: string, action: string, ticket?: TicketItem): void {
    const state = snapshot();
    if (state.serverId !== guildId) return;

    if (action === 'deleted') {
      update((s) => {
        const nextDetails = { ...s.details };
        delete nextDetails[ticketId];
        return {
          ...s,
          active: s.active.filter((item) => item.snowflakeID !== ticketId),
          archived: s.archived.filter((item) => item.snowflakeID !== ticketId),
          details: nextDetails
        };
      });
      return;
    }

    if (ticket) {
      update((s) => upsertTicket(s, ticket));
      return;
    }

    void getTicket(guildId, ticketId, true).catch(() => {});
  }

  return {
    subscribe,
    loadTickets,
    getTicket,
    takeTicket,
    transferTicket,
    involveUser,
    removeUser,
    closeTicket,
    approveApplication,
    rejectApplication,
    applyEvent,
    useWs,
    snapshot
  };
}

export const ticketsStore = createTicketsStore();
