/**
 * Ticket categories store — WebSocket-first.
 * Uses WS request/response for list, get, create, update, delete, send_panel.
 * Falls back to HTTP proxy when WebSocket is not connected.
 * Reacts to ticket_category.updated events for real-time list updates.
 */

import { get, writable } from 'svelte/store';
import { getExistingWSClient, getWSClient, type WebSocketClient } from '$lib/client/wsClient';

declare global {
  interface Window {
    __COOLBOT_API_BASE_URL__?: string;
  }
}

export interface TicketCategoryState {
  serverId: string | null;
  categories: any[];
  loading: boolean;
  revalidating: boolean;
  lastFetched: number | null;
  error: string | null;
}

const initialState: TicketCategoryState = {
  serverId: null,
  categories: [],
  loading: false,
  revalidating: false,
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

async function wsRequest<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const client = getWsClient();
  if (!client) throw new Error('WebSocket is not connected');
  return client.request<T>(action, payload);
}

function createTicketCategoriesStore() {
  const store = writable<TicketCategoryState>(initialState);
  const { subscribe, set, update } = store;

  const snapshot = (): TicketCategoryState => get(store);

  function useWs(): boolean {
    return getWsClient() != null;
  }

  async function loadCategories(serverId: string): Promise<void> {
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
      let categories: any[];
      if (useWs()) {
        const data = await wsRequest<any>('ticket_categories.list', { guildId: serverId });
        categories = Array.isArray(data) ? data : data?.items ?? data?.data ?? [];
      } else {
        const res = await fetch(
          `/api/tickets?path=${encodeURIComponent(`/guilds/${serverId}/tickets/categories`)}`
        );
        if (!res.ok) {
          const e = await res.json().catch(() => ({}));
          throw new Error(e.error?.message || e.error || res.statusText);
        }
        const data = await res.json();
        categories = Array.isArray(data) ? data : data?.data ?? [];
      }
      update((s) => ({
        ...s,
        serverId,
        categories,
        loading: false,
        revalidating: false,
        lastFetched: Date.now(),
        error: null
      }));
    } catch (e: any) {
      update((s) => ({
        ...s,
        loading: false,
        revalidating: false,
        error: e?.message ?? 'Failed to load categories'
      }));
      throw e;
    }
  }

  async function getCategory(serverId: string, categoryId: string): Promise<any> {
    if (useWs()) {
      return wsRequest<any>('ticket_categories.get', { guildId: serverId, categoryId });
    }
    const res = await fetch(
      `/api/tickets?path=${encodeURIComponent(`/guilds/${serverId}/tickets/categories/${categoryId}`)}`
    );
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error?.message || e.error || res.statusText);
    }
    const data = await res.json();
    return data?.data ?? data;
  }

  async function createCategory(serverId: string, body: Record<string, unknown>): Promise<any> {
    const payload = { guildId: serverId, ...body };
    if (useWs()) {
      return wsRequest<any>('ticket_categories.create', payload);
    }
    const data = await fetch('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: `/guilds/${serverId}/tickets/categories`, ...body })
    }).then((r) => (r.ok ? r.json() : r.json().then((e) => Promise.reject(new Error(e.error?.message || e.error)))));
    return data?.data ?? data;
  }

  async function updateCategory(
    serverId: string,
    categoryId: string,
    body: Record<string, unknown>
  ): Promise<any> {
    const payload = { guildId: serverId, categoryId, ...body };
    if (useWs()) {
      return wsRequest<any>('ticket_categories.update', payload);
    }
    const data = await fetch('/api/tickets', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: `/guilds/${serverId}/tickets/categories/${categoryId}`,
        ...body
      })
    }).then((r) => (r.ok ? r.json() : r.json().then((e) => Promise.reject(new Error(e.error?.message || e.error)))));
    return data?.data ?? data;
  }

  async function deleteCategory(serverId: string, categoryId: string): Promise<void> {
    if (useWs()) {
      await wsRequest('ticket_categories.delete', { guildId: serverId, categoryId });
    } else {
      await fetch(`/api/tickets?path=${encodeURIComponent(`/guilds/${serverId}/tickets/categories/${categoryId}`)}`, {
        method: 'DELETE'
      }).then((r) => {
        if (!r.ok) return r.json().then((e) => Promise.reject(new Error(e.error?.message || e.error)));
      });
    }
    update((s) => ({
      ...s,
      categories: s.categories.filter((c) => (c.snowflakeID ?? c.id) !== categoryId)
    }));
  }

  async function sendPanel(serverId: string, categoryId: string, channelId: string): Promise<any> {
    if (useWs()) {
      return wsRequest('ticket_categories.send_panel', {
        guildId: serverId,
        categoryId,
        channelId
      });
    } else {
      const response = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: `/guilds/${serverId}/tickets/categories/${categoryId}/send-panel`,
          channelId
        })
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error?.message || error.error || response.statusText);
      }
      return response.json();
    }
  }

  /** Apply real-time event: add/update/remove category in list */
  function applyEvent(guildId: string, categoryId: string, action: string, category?: any): void {
    const state = snapshot();
    if (state.serverId !== guildId) return;
    if (action === 'deleted') {
      update((s) => ({
        ...s,
        categories: s.categories.filter((c) => (c.snowflakeID ?? c.id) !== categoryId)
      }));
      return;
    }
    if (action === 'created' || action === 'updated') {
      const list = state.categories;
      const idx = list.findIndex((c) => (c.snowflakeID ?? c.id) === categoryId);
      const next = category ?? { snowflakeID: categoryId, id: categoryId };
      if (idx >= 0) {
        const nextList = [...list];
        nextList[idx] = { ...nextList[idx], ...next };
        update((s) => ({ ...s, categories: nextList }));
      } else {
        update((s) => ({ ...s, categories: [...s.categories, next] }));
      }
    }
  }

  return {
    subscribe,
    loadCategories,
    getCategory,
    createCategory,
    updateCategory,
    deleteCategory,
    sendPanel,
    applyEvent,
    useWs,
    snapshot
  };
}

export const ticketCategoriesStore = createTicketCategoriesStore();
