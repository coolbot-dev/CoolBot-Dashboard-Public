import { getExistingWSClient, getWSClient, type WebSocketClient } from '$lib/client/wsClient';

declare global {
  interface Window {
    __COOLBOT_API_BASE_URL__?: string;
  }
}

export type RsiCompareMemberKickPayload = {
  guildId: string;
  discordUserId: string;
  rsiMemberId?: string;
  reason?: string;
};

export type RsiCompareMemberKickSuccess = {
  guildId: string;
  rsiMemberId: string;
  discordUserId: string;
  kicked: true;
  removedFromRsiRoster: boolean;
  alreadyMissingFromRsiRoster: boolean;
  discordAuditReason: string;
};

let kickRequestCounter = 0;

function createKickRequestId(): string {
  return `rsi-kick-${Date.now()}-${++kickRequestCounter}`;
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
  throw new Error('WebSocket compare client unavailable');
}

export async function kickRsiCompareMember(
  payload: RsiCompareMemberKickPayload,
  timeoutMs = 15000
): Promise<{ requestId: string; data: RsiCompareMemberKickSuccess }> {
  const client = await resolveWSClient();
  const requestId = createKickRequestId();
  const data = await client.request<RsiCompareMemberKickSuccess>(
    'rsi_compare.member.kick',
    payload,
    { timeoutMs, requestId }
  );
  return { requestId, data };
}
