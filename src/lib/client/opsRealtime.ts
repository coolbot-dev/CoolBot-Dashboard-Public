import { getExistingWSClient } from '$lib/client/wsClient';
import { opsLiveContextByGuild } from '$lib/stores/opsLiveContextStore';

const pullTimers = new Map<string, ReturnType<typeof setTimeout>>();

async function wsClient() {
  const c = getExistingWSClient();
  if (!c?.isConnected()) {
    throw new Error('Realtime is not connected yet. Wait a moment and try again.');
  }
  return c;
}

export async function opsContextGet(guildId: string) {
  const c = await wsClient();
  return c.request<{ context: Record<string, unknown> }>('ops.context.get', { guildId }, 30000);
}

export async function opsRostersStart(
  guildId: string,
  payload: {
    rosterId: string;
    categoryId: string;
    pttMode: string;
  }
) {
  const c = await wsClient();
  return c.request<{ ok: boolean; message: string }>('ops.rosters.start', { guildId, ...payload }, 120000);
}

export async function opsRostersEnd(guildId: string, payload: { rosterId: string; moveToVoiceChannelId: string }) {
  const c = await wsClient();
  return c.request<{ ok: boolean; message: string }>('ops.rosters.end', { guildId, ...payload }, 120000);
}

export async function opsVoiceAction(
  guildId: string,
  payload: {
    rosterId: string;
    voiceAction: string;
    channelId: string;
    userId?: string;
    limit?: number;
  }
) {
  const c = await wsClient();
  return c.request<{ ok: boolean; message: string }>('ops.voice.action', { guildId, ...payload }, 30000);
}

export async function opsVoicePtt(
  guildId: string,
  payload: { rosterId: string; channelId: string; pttRequired: boolean }
) {
  const c = await wsClient();
  return c.request<{ ok: boolean; message: string }>('ops.voice.ptt', { guildId, ...payload }, 30000);
}

export async function opsAnnounce(
  guildId: string,
  payload: {
    channelId: string;
    title: string;
    content: string;
    mentionRoleId?: string;
    presetKey?: string;
    asEmbed: boolean;
  }
) {
  const c = await wsClient();
  return c.request<{ ok: boolean; message: string }>('ops.announce', { guildId, ...payload }, 60000);
}

export async function opsRostersPublish(guildId: string, rosterId: string) {
  const c = await wsClient();
  return c.request<{ ok: boolean; message: string }>('ops.rosters.publish', { guildId, rosterId }, 120000);
}

/**
 * Debounced full context refresh over WS (e.g. after roster.updated while on ops).
 */
export function scheduleOpsContextPullFromWs(guildId: string): void {
  if (!guildId) return;
  const prev = pullTimers.get(guildId);
  if (prev) clearTimeout(prev);
  pullTimers.set(
    guildId,
    setTimeout(() => {
      pullTimers.delete(guildId);
      void (async () => {
        try {
          const r = await opsContextGet(guildId);
          if (r?.context) {
            opsLiveContextByGuild.update((m) => ({ ...m, [guildId]: r.context as Record<string, unknown> }));
          }
        } catch {
          /* ignore */
        }
      })();
    }, 450)
  );
}
