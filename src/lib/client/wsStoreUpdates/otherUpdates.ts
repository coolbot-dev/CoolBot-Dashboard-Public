/**
 * Handlers for KB, variables, API keys, components, todos, guild config, and analytics updates
 */

import { getStores } from '$app/stores';
import { emitRealtimeRefresh } from '$lib/client/realtimeRefresh';
import { liveGuildPermissionsStore } from '$lib/stores/liveGuildPermissionsStore';
import { serverStore } from '$lib/stores/serverStore';

export function handleKbUpdated(payload: any): void {
  const { articleId, action, updatedBy, source } = payload;
  // Actions: created, updated, deleted, purged, restored, transferred, revision_restored, rated
  // Guild KB edit page refetches when it receives kb.updated (via getWSClient().onEvent) for the open article.
  console.debug('[WSStoreUpdates] KB updated:', { articleId, action });
}

export function handleVariableUpdated(payload: any, eventGuildId?: string): void {
  const { variableId, action } = payload ?? {};
  emitRealtimeRefresh({
    topic: 'variable',
    guildId: eventGuildId ?? payload?.guildId,
    entityId: typeof variableId === 'string' ? variableId : undefined,
    action: typeof action === 'string' ? action : undefined
  });
  console.debug('[WSStoreUpdates] Variable updated:', { guildId: eventGuildId ?? payload?.guildId, variableId, action });
}

export function handleApiKeyUpdated(payload: any, eventGuildId?: string): void {
  const { apiKeyId, action } = payload ?? {};
  emitRealtimeRefresh({
    topic: 'apikey',
    guildId: eventGuildId ?? payload?.guildId,
    entityId: typeof apiKeyId === 'string' ? apiKeyId : undefined,
    action: typeof action === 'string' ? action : undefined
  });
  console.debug('[WSStoreUpdates] API key updated:', { guildId: eventGuildId ?? payload?.guildId, apiKeyId, action });
}

export function handleComponentsV2Updated(payload: any, eventGuildId?: string): void {
  const { componentId, action } = payload ?? {};
  emitRealtimeRefresh({
    topic: 'componentsv2',
    guildId: eventGuildId ?? payload?.guildId,
    entityId: typeof componentId === 'string' ? componentId : undefined,
    action: typeof action === 'string' ? action : undefined
  });
  console.debug('[WSStoreUpdates] ComponentsV2 updated:', { guildId: eventGuildId ?? payload?.guildId, componentId, action });
}

export function handleTodoUpdated(payload: any): void {
  const { todoId, action } = payload ?? {};
  emitRealtimeRefresh({
    topic: 'todo',
    entityId: typeof todoId === 'string' ? todoId : undefined,
    action: typeof action === 'string' ? action : undefined
  });
  console.debug('[WSStoreUpdates] Todo updated:', { todoId, action });
}

/**
 * When guild config is saved (the only time permissions change), fetch fresh permissions
 * and update the live store so the sidebar updates without a full page reload.
 * Only runs when the event is for the server the user is currently viewing.
 */
export function handleGuildConfigUpdated(payload: any, eventGuildId?: string): void {
  const guildId = eventGuildId ?? payload?.guildId;
  if (!guildId) return;

  let currentServer: string | undefined;
  try {
    const { page } = getStores();
    const unsub = page.subscribe((p) => {
      currentServer = p.params?.server;
    });
    unsub();
  } catch {
    currentServer = undefined;
  }

  if (currentServer && guildId !== currentServer) {
    return;
  }

  console.debug('[WSStoreUpdates] Guild config saved (permissions may have changed), fetching live permissions:', guildId);

  fetch(`/api/guild-permissions/${encodeURIComponent(guildId)}`)
    .then((res) => {
      if (!res.ok) throw new Error(`Permissions fetch failed: ${res.status}`);
      return res.json();
    })
    .then((data) => {
      if (data.guildId && data.permissions) {
        const live = {
          guildId: data.guildId,
          permissions: data.permissions,
          rosterPermissions: data.rosterPermissions ?? { canCreate: false, canManage: false, canView: false },
          pollPermissions: data.pollPermissions ?? { canCreate: false, canManage: false, canView: false },
          rosterShowcaseEnabled: Boolean(data.rosterShowcaseEnabled),
          rosterVotingEnabled: Boolean(data.rosterVotingEnabled)
        };
        liveGuildPermissionsStore.set(live);
        // Keep serverStore in sync so components that read from it see updated permissions
        serverStore.updateData({
          permissions: live.permissions,
          canCreateRoster: live.rosterPermissions.canCreate,
          canManageRoster: live.rosterPermissions.canManage,
          canViewRoster: live.rosterPermissions.canView
        });
      }
    })
    .catch((err) => {
      console.warn('[WSStoreUpdates] Failed to fetch live permissions after guild config update:', err);
    });
}

export function handleAnalyticsConfigUpdated(payload: any, eventGuildId?: string): void {
  const guildId = eventGuildId ?? payload?.guildId;
  emitRealtimeRefresh({
    topic: 'analytics_config',
    guildId,
    action: typeof payload?.action === 'string' ? payload.action : 'updated'
  });
  console.debug('[WSStoreUpdates] Analytics config updated:', { guildId });
}
