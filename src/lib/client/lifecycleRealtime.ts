import { getExistingWSClient, getWSClient, type WebSocketClient } from '$lib/client/wsClient';

declare global {
  interface Window {
    __COOLBOT_API_BASE_URL__?: string;
  }
}

async function resolveWSClient(timeoutMs = 10000): Promise<WebSocketClient> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const existing = getExistingWSClient();
    if (existing) {
      await existing.waitForConnected(10000);
      return existing;
    }

    if (typeof window !== 'undefined' && window.__COOLBOT_API_BASE_URL__) {
      const created = getWSClient(window.__COOLBOT_API_BASE_URL__);
      await created.waitForConnected(10000);
      return created;
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error('WebSocket lifecycle client unavailable');
}

async function wsLifecycleRequest<T = any>(action: string, payload: Record<string, any>, timeoutMs = 15000): Promise<T> {
  const client = await resolveWSClient();
  return client.request<T>(action, payload, timeoutMs);
}

export const lifecycleRealtime = {
  stageAction(guildId: string, userId: string, payload: Record<string, unknown>) {
    return wsLifecycleRequest('lifecycle.member.stage', { guildId, userId, ...payload });
  },
  togglePause(guildId: string, userId: string, enabled: boolean, reason?: string) {
    return wsLifecycleRequest('lifecycle.member.pause', {
      guildId,
      userId,
      enabled,
      ...(reason ? { reason } : {})
    });
  },
  toggleProtect(guildId: string, userId: string, enabled: boolean, reason?: string) {
    return wsLifecycleRequest('lifecycle.member.protect', {
      guildId,
      userId,
      enabled,
      ...(reason ? { reason } : {})
    });
  },
  markActive(guildId: string, userId: string, reason?: string) {
    return wsLifecycleRequest('lifecycle.member.mark_active', {
      guildId,
      userId,
      ...(reason ? { reason } : {})
    });
  }
};
