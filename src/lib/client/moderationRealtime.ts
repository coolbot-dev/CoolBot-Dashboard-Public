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
  throw new Error('WebSocket moderation client unavailable');
}

async function wsModerationRequest<T = any>(action: string, payload: Record<string, any>, timeoutMs = 15000): Promise<T> {
  const client = await resolveWSClient();
  return client.request<T>(action, payload, timeoutMs);
}

export const moderationRealtime = {
  getContext(guildId: string) {
    return wsModerationRequest<any>('moderation.context.get', { guildId });
  },
  listCases(guildId: string, limit = 50) {
    return wsModerationRequest<any>('moderation.cases.list', { guildId, limit });
  },
  getCase(guildId: string, caseId: string) {
    return wsModerationRequest<any>('moderation.cases.get', { guildId, caseId });
  },
  createCase(guildId: string, body: Record<string, any>) {
    return wsModerationRequest<any>('moderation.cases.create', { guildId, ...body });
  },
  updateCase(guildId: string, caseId: string, body: Record<string, any>) {
    return wsModerationRequest<any>('moderation.cases.update', { guildId, caseId, ...body });
  },
  closeCase(guildId: string, caseId: string, closeReason?: string, resolution?: string) {
    return wsModerationRequest<any>('moderation.cases.close', { guildId, caseId, closeReason, resolution });
  },
  reopenCase(guildId: string, caseId: string) {
    return wsModerationRequest<any>('moderation.cases.reopen', { guildId, caseId });
  },
  deleteCase(guildId: string, caseId: string) {
    return wsModerationRequest<any>('moderation.cases.delete', { guildId, caseId });
  },
  createCaseFromReport(guildId: string, reportId: string, body?: Record<string, any>) {
    return wsModerationRequest<any>('moderation.reports.createCase', { guildId, reportId, ...(body ?? {}) });
  },
  attachReportToCase(
    guildId: string,
    reportId: string,
    caseId: string,
    body?: { triageReason?: string }
  ) {
    return wsModerationRequest<any>('moderation.reports.attachToCase', {
      guildId,
      reportId,
      caseId,
      ...(body ?? {})
    });
  },
  deleteEvidence(guildId: string, evidenceId: string) {
    return wsModerationRequest<any>('moderation.evidence.delete', { guildId, evidenceId });
  },
  listReports(guildId: string, limit = 50) {
    return wsModerationRequest<any>('moderation.reports.list', { guildId, limit });
  },
  getReport(guildId: string, reportId: string) {
    return wsModerationRequest<any>('moderation.reports.get', { guildId, reportId });
  },
  createReport(guildId: string, body: Record<string, any>) {
    return wsModerationRequest<any>('moderation.reports.create', { guildId, ...body });
  },
  updateReport(guildId: string, reportId: string, body: Record<string, any>) {
    return wsModerationRequest<any>('moderation.reports.update', { guildId, reportId, ...body });
  },
  /** List actions for a case, for a target user (moderation history), or latest guild-wide when both omitted. */
  listActions(
    guildId: string,
    opts: { caseId?: string; targetUserId?: string; limit?: number } = {}
  ) {
    const { caseId, targetUserId, limit = 50 } = opts;
    return wsModerationRequest<any>('moderation.actions.list', { guildId, caseId, targetUserId, limit });
  },
  executeAction(guildId: string, body: Record<string, any>) {
    return wsModerationRequest<any>('moderation.actions.execute', { guildId, ...body });
  },
  attachEvidence(guildId: string, body: Record<string, any>) {
    return wsModerationRequest<any>('moderation.evidence.attach', { guildId, ...body });
  },
  searchMessages(guildId: string, filters: Record<string, any>) {
    return wsModerationRequest<any>('moderation.messages.search', { guildId, ...filters });
  },
  getMessage(guildId: string, messageId: string) {
    return wsModerationRequest<any>('moderation.messages.get', { guildId, messageId });
  },
  markMessageDeleted(guildId: string, messageId: string) {
    return wsModerationRequest<any>('moderation.messages.mark_deleted', { guildId, messageId });
  },
  getConfig(guildId: string) {
    return wsModerationRequest<any>('moderation.config.get', { guildId });
  },
  updateConfig(guildId: string, body: Record<string, any>) {
    return wsModerationRequest<any>('moderation.config.update', { guildId, ...body });
  },
  getTrust(guildId: string, userId: string, limit = 200) {
    return wsModerationRequest<any>('moderation.trust.get', { guildId, userId, limit });
  },
  /** Moderator-only: compute trust for up to `limit` cached guild members (analytics + membership). */
  bootstrapTrustScores(guildId: string, limit = 500) {
    return wsModerationRequest<{ rescored: number; capRequested: number }>('moderation.trust.bootstrap', {
      guildId,
      limit: Math.max(1, Math.min(5000, limit))
    });
  },
  listSignals(
    guildId: string,
    opts: {
      userId?: string;
      /** @deprecated Prefer `statuses` for multi-select */
      status?: string;
      statuses?: string[];
      /** Epoch ms — only rows with detectedAt >= this */
      sinceDetectedAt?: number;
      enrichedOnly?: boolean;
      limit?: number;
    } = {}
  ) {
    const { userId, status, statuses, enrichedOnly, sinceDetectedAt, limit = 50 } = opts;
    const payload: Record<string, unknown> = { guildId, limit };
    if (userId) payload.userId = userId;
    const normStatuses = (statuses ?? [])
      .map((s) => String(s).trim().toLowerCase())
      .filter(Boolean);
    if (normStatuses.length > 0) {
      payload.statuses = normStatuses;
    } else if (status && status !== 'all') {
      payload.status = status;
    }
    if (sinceDetectedAt != null && Number.isFinite(sinceDetectedAt)) {
      payload.sinceDetectedAt = sinceDetectedAt;
    }
    if (enrichedOnly === true) payload.enrichedOnly = true;
    return wsModerationRequest<any>('moderation.signals.list', payload);
  },
  acknowledgeSignal(guildId: string, signalId: string, note?: string) {
    return wsModerationRequest<any>('moderation.signals.ack', { guildId, signalId, ...(note ? { note } : {}) });
  }
};

