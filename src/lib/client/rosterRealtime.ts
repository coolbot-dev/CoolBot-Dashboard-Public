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
  throw new Error('WebSocket roster client unavailable');
}

async function wsRosterRequest<T = any>(action: string, payload: Record<string, any>, timeoutMs = 15000): Promise<T> {
  const client = await resolveWSClient();
  return client.request<T>(action, payload, timeoutMs);
}

export async function getRosterBannedWords(guildId: string, rosterId?: string): Promise<{
  bannedWords: string[];
  whitelistRoleNames: string[];
  whitelistVcGroupNames: string[];
}> {
  const normalize = (data: any) => ({
    bannedWords: Array.isArray(data?.bannedWords) ? data.bannedWords : [],
    whitelistRoleNames: Array.isArray(data?.whitelistRoleNames) ? data.whitelistRoleNames : [],
    whitelistVcGroupNames: Array.isArray(data?.whitelistVcGroupNames) ? data.whitelistVcGroupNames : []
  });

  try {
    const data = await wsRosterRequest<any>('roster.banned-words', { guildId });
    return normalize(data);
  } catch (error: any) {
    const message = `${String(error?.message || '')} ${String(error || '')}`.toLowerCase();
    const missingRosterId = message.includes('missing_roster_id') || message.includes('rosterid is required') || message.includes('missing rosterid');

    // Compatibility with older realtime backend that incorrectly requires rosterId for this action.
    if (missingRosterId && rosterId) {
      try {
        const retry = await wsRosterRequest<any>('roster.banned-words', { guildId, rosterId });
        return normalize(retry);
      } catch {
        console.warn('[rosterRealtime] roster.banned-words retry with rosterId failed, returning empty defaults');
      }
    }

    if (missingRosterId) {
      console.warn('[rosterRealtime] roster.banned-words rejected by backend, returning empty defaults');
      return normalize(null);
    }
    throw error;
  }
}

export async function getRosterFeedback(rosterId: string): Promise<{
  feedback: any[];
  averageRating: number;
  totalFeedback: number;
}> {
  const data = await wsRosterRequest<any>('roster.feedback', { rosterId, mode: 'get' });
  return {
    feedback: Array.isArray(data?.feedback) ? data.feedback : [],
    averageRating: typeof data?.averageRating === 'number' ? data.averageRating : 0,
    totalFeedback: typeof data?.totalFeedback === 'number' ? data.totalFeedback : 0
  };
}

export async function deleteRosterFeedback(rosterId: string, feedbackId: string): Promise<void> {
  await wsRosterRequest('roster.feedback', { rosterId, feedbackId, mode: 'delete' });
}

export async function getRosterFeedbackSummary(rosterIds: string[]): Promise<Record<string, { count: number; averageRating: number | null }>> {
  const data = await wsRosterRequest<any>('roster.feedback', { mode: 'summary', rosterIds });
  return data?.summaries || {};
}

export async function getRosterChangelog(rosterId: string, guildId?: string): Promise<any[]> {
  try {
    const payload: Record<string, any> = { rosterId };
    if (guildId) payload.guildId = guildId;
    const data = await wsRosterRequest<any>('roster.changelog', payload);
    return Array.isArray(data?.items) ? data.items : [];
  } catch (error: any) {
    const message = `${String(error?.message || '')} ${String(error || '')}`.toLowerCase();
    if (message.includes('not_found: guild not found')) {
      console.warn('[rosterRealtime] roster.changelog guild not found, returning empty changelog');
      return [];
    }
    throw error;
  }
}

export type UpdateRosterOptions = {
  /** When true, server applies client memberIDs/tentativeMemberIDs instead of preserving DB sign-ups. */
  applyMembershipChanges?: boolean;
};

export async function updateRoster(
  rosterId: string,
  roster: any,
  options?: UpdateRosterOptions
): Promise<any> {
  const payload: Record<string, unknown> = { rosterId, roster };
  if (options?.applyMembershipChanges) {
    payload.applyMembershipChanges = true;
  }
  const data = await wsRosterRequest<any>('roster.update', payload);
  return data?.roster ?? null;
}

export async function createRoster(roster: any): Promise<any> {
  const data = await wsRosterRequest<any>('roster.create', { roster });
  return data?.roster ?? null;
}

export async function deleteRoster(rosterId: string, archive: boolean): Promise<void> {
  const action = archive ? 'roster.archive' : 'roster.delete';
  await wsRosterRequest(action, { rosterId });
}

export async function joinRosterRole(rosterId: string, roleId: string, tentative = false): Promise<void> {
  await wsRosterRequest('roster.join', { rosterId, roleId, tentative });
}

export async function leaveRosterRole(rosterId: string): Promise<void> {
  await wsRosterRequest('roster.leave', { rosterId });
}

export async function switchRosterRole(rosterId: string, roleId: string): Promise<void> {
  await wsRosterRequest('roster.switch', { rosterId, roleId, tentative: false });
}

export async function transferRosterOwnership(rosterId: string, newOwnerId: string): Promise<void> {
  await wsRosterRequest('roster.transfer', { rosterId, newOwnerId });
}
