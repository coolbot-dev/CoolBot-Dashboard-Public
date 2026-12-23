import { writable } from 'svelte/store';

export interface ModerationCaseRow {
  snowflakeID: string;
  guildId: string;
  caseNumber: number;
  status: string;
  priority: string;
  type: string;
  summary?: string;
  caseChannelId?: string;
  updatedAt?: number;
}

export interface ModerationReportRow {
  snowflakeID: string;
  guildId: string;
  status: string;
  category?: string;
  reportedUserId?: string;
  reporterUserId?: string;
  /** Discord display name at report time (may be stale). */
  reporterDisplayName?: string;
  reportedDisplayName?: string;
  createdAt?: number;
  caseId?: string;
}

export interface ModerationMessageRow {
  snowflakeID: string;
  guildId: string;
  channelId?: string;
  authorUserId?: string;
  contentRaw?: string;
  pastContents?: string[];
  createdAt?: number;
  deleted?: boolean;
  deletedAt?: number;
}

/** WebSocket summary row for moderation.anomaly.signal / list merge */
export interface ModerationSignalRow {
  snowflakeID: string;
  guildId: string;
  userId?: string;
  signalType?: string;
  severity?: string;
  status?: string;
  scoreImpact?: number;
  expiresAt?: number;
  source?: string;
  llmLabel?: string;
  llmConfidence?: number;
  detectedAt?: number;
  /** Subsystem that produced the signal (mirrors metadata.feature when present). */
  feature?: string;
  metadata?: Record<string, unknown>;
}

/** Stable id across REST full rows (`snowflakeID`), realtime events (`signalId`), and legacy keys. */
export function pickModerationSignalSnowflakeId(raw: Record<string, unknown>): string {
  const v =
    raw.snowflakeID ??
    raw.snowflakeId ??
    raw.signalId ??
    raw.signal_id ??
    (raw._id as unknown);
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' && Number.isFinite(v)) return String(Math.trunc(v));
  return '';
}

/** 0–1 fraction or 0–100 percent from CoolBot trust profile. */
export function formatTrustConfidenceDisplay(confidence: unknown): string {
  if (confidence == null || confidence === '') return '—';
  const c = typeof confidence === 'number' ? confidence : Number(confidence);
  if (!Number.isFinite(c)) return '—';
  if (c >= 0 && c <= 1) return `${Math.round(c * 100)}%`;
  if (c > 1 && c <= 100) return `${Math.round(c)}%`;
  return '—';
}

/** Normalize API/WS signal payloads into ModerationSignalRow. */
export function normalizeModerationSignalRow(guildId: string, raw: Record<string, unknown>): ModerationSignalRow | null {
  const id = pickModerationSignalSnowflakeId(raw);
  if (!id) return null;
  const meta =
    raw.metadata && typeof raw.metadata === 'object'
      ? (raw.metadata as Record<string, unknown>)
      : undefined;
  const featureFromMeta =
    meta && typeof meta.feature === 'string' ? (meta.feature as string) : undefined;
  return {
    snowflakeID: id,
    guildId,
    userId: typeof raw.userId === 'string' ? raw.userId : undefined,
    signalType: typeof raw.signalType === 'string' ? raw.signalType : undefined,
    severity: typeof raw.severity === 'string' ? raw.severity : undefined,
    status: typeof raw.status === 'string' ? raw.status : undefined,
    scoreImpact: typeof raw.scoreImpact === 'number' ? raw.scoreImpact : Number(raw.scoreImpact) || undefined,
    expiresAt:
      typeof raw.expiresAt === 'number'
        ? raw.expiresAt
        : Number(raw.expiresAt) ||
          (typeof raw.expires_at === 'number' ? raw.expires_at : Number(raw.expires_at)) ||
          undefined,
    source: typeof raw.source === 'string' ? raw.source : undefined,
    llmLabel: typeof raw.llmLabel === 'string' ? raw.llmLabel : undefined,
    llmConfidence:
      typeof raw.llmConfidence === 'number' ? raw.llmConfidence : Number(raw.llmConfidence) || undefined,
    detectedAt:
      typeof raw.detectedAt === 'number'
        ? raw.detectedAt
        : Number(raw.detectedAt) ||
          (typeof raw.detected_at === 'number' ? raw.detected_at : Number(raw.detected_at)) ||
          undefined,
    feature: featureFromMeta ?? inferFeatureFromSource(typeof raw.source === 'string' ? raw.source : undefined),
    metadata: meta
  };
}

function inferFeatureFromSource(source: string | undefined): string | undefined {
  if (!source || typeof source !== 'string') return undefined;
  if (source.startsWith('feature_')) return source.slice('feature_'.length);
  return undefined;
}

export function formatSignalFeature(row: ModerationSignalRow): string {
  if (row.feature && row.feature.trim()) return row.feature.trim();
  if (row.metadata && typeof row.metadata.feature === 'string' && row.metadata.feature.trim()) {
    return row.metadata.feature.trim();
  }
  const src = inferFeatureFromSource(row.source);
  if (src) return src;
  return 'messages';
}

export interface ModerationTrustSnapshot {
  userId: string;
  trustScore?: number;
  riskTier?: string;
  confidence?: number;
  lastScoredAt?: number;
}

type ModerationGuildState = {
  context?: any;
  config?: any;
  cases: ModerationCaseRow[];
  reports: ModerationReportRow[];
  actions: any[];
  evidenceByCase: Record<string, any[]>;
  messages: ModerationMessageRow[];
  signals: ModerationSignalRow[];
  trustByUserId: Record<string, ModerationTrustSnapshot>;
};

function emptyState(): ModerationGuildState {
  return {
    cases: [],
    reports: [],
    actions: [],
    evidenceByCase: {},
    messages: [],
    signals: [],
    trustByUserId: {}
  };
}

function upsertById<T extends { snowflakeID: string }>(rows: T[], next: T): T[] {
  const idx = rows.findIndex((row) => row.snowflakeID === next.snowflakeID);
  if (idx === -1) return [next, ...rows];
  const copy = [...rows];
  copy[idx] = { ...copy[idx], ...next };
  return copy;
}

function createModerationStore() {
  const { subscribe, update, set } = writable<Record<string, ModerationGuildState>>({});

  return {
    subscribe,
    resetGuild(guildId: string, state?: Partial<ModerationGuildState>) {
      update((all) => ({
        ...all,
        [guildId]: {
          ...emptyState(),
          ...(state ?? {})
        }
      }));
    },
    setCases(guildId: string, cases: ModerationCaseRow[]) {
      update((all) => ({
        ...all,
        [guildId]: { ...(all[guildId] ?? emptyState()), cases: cases ?? [] }
      }));
    },
    setContext(guildId: string, context: any) {
      update((all) => ({
        ...all,
        [guildId]: { ...(all[guildId] ?? emptyState()), context }
      }));
    },
    setConfig(guildId: string, config: any) {
      update((all) => ({
        ...all,
        [guildId]: { ...(all[guildId] ?? emptyState()), config }
      }));
    },
    upsertCase(guildId: string, row: ModerationCaseRow) {
      update((all) => {
        const current = all[guildId] ?? emptyState();
        return {
          ...all,
          [guildId]: { ...current, cases: upsertById(current.cases, row) }
        };
      });
    },
    removeEvidence(guildId: string, caseId: string, evidenceId: string) {
      if (!caseId || !evidenceId) return;
      update((all) => {
        const current = all[guildId] ?? emptyState();
        const list = (current.evidenceByCase?.[caseId] ?? []).filter((e: any) => e?.snowflakeID !== evidenceId);
        return {
          ...all,
          [guildId]: {
            ...current,
            evidenceByCase: { ...(current.evidenceByCase ?? {}), [caseId]: list }
          }
        };
      });
    },
    removeCase(guildId: string, caseId: string) {
      if (!caseId) return;
      update((all) => {
        const current = all[guildId] ?? emptyState();
        const nextEvidence = { ...(current.evidenceByCase ?? {}) };
        delete nextEvidence[caseId];
        return {
          ...all,
          [guildId]: {
            ...current,
            cases: current.cases.filter((c) => c.snowflakeID !== caseId),
            evidenceByCase: nextEvidence
          }
        };
      });
    },
    setReports(guildId: string, reports: ModerationReportRow[]) {
      update((all) => ({
        ...all,
        [guildId]: { ...(all[guildId] ?? emptyState()), reports: reports ?? [] }
      }));
    },
    setActions(guildId: string, actions: any[]) {
      update((all) => ({
        ...all,
        [guildId]: { ...(all[guildId] ?? emptyState()), actions: actions ?? [] }
      }));
    },
    upsertAction(guildId: string, row: any) {
      if (!row?.snowflakeID) return;
      update((all) => {
        const current = all[guildId] ?? emptyState();
        return {
          ...all,
          [guildId]: { ...current, actions: upsertById(current.actions as any[], row) }
        };
      });
    },
    setEvidenceByCase(guildId: string, caseId: string, evidence: any[]) {
      update((all) => {
        const current = all[guildId] ?? emptyState();
        return {
          ...all,
          [guildId]: {
            ...current,
            evidenceByCase: {
              ...(current.evidenceByCase ?? {}),
              [caseId]: evidence ?? []
            }
          }
        };
      });
    },
    pushEvidence(guildId: string, caseId: string, evidence: any) {
      if (!caseId || !evidence) return;
      update((all) => {
        const current = all[guildId] ?? emptyState();
        const existing = current.evidenceByCase?.[caseId] ?? [];
        return {
          ...all,
          [guildId]: {
            ...current,
            evidenceByCase: {
              ...(current.evidenceByCase ?? {}),
              [caseId]: [evidence, ...existing]
            }
          }
        };
      });
    },
    upsertReport(guildId: string, row: ModerationReportRow) {
      update((all) => {
        const current = all[guildId] ?? emptyState();
        return {
          ...all,
          [guildId]: { ...current, reports: upsertById(current.reports, row) }
        };
      });
    },
    setMessages(guildId: string, messages: ModerationMessageRow[]) {
      update((all) => ({
        ...all,
        [guildId]: { ...(all[guildId] ?? emptyState()), messages: messages ?? [] }
      }));
    },
    upsertMessage(guildId: string, row: ModerationMessageRow) {
      update((all) => {
        const current = all[guildId] ?? emptyState();
        return {
          ...all,
          [guildId]: { ...current, messages: upsertById(current.messages, row) }
        };
      });
    },
    upsertSignal(guildId: string, row: ModerationSignalRow) {
      if (!row?.snowflakeID) return;
      update((all) => {
        const current = all[guildId] ?? emptyState();
        return {
          ...all,
          [guildId]: { ...current, signals: upsertById(current.signals, row) }
        };
      });
    },
    setSignals(guildId: string, rows: ModerationSignalRow[]) {
      update((all) => ({
        ...all,
        [guildId]: { ...(all[guildId] ?? emptyState()), signals: rows ?? [] }
      }));
    },
    setTrustSnapshot(guildId: string, snapshot: ModerationTrustSnapshot) {
      if (!snapshot?.userId) return;
      update((all) => {
        const current = all[guildId] ?? emptyState();
        return {
          ...all,
          [guildId]: {
            ...current,
            trustByUserId: { ...current.trustByUserId, [snapshot.userId]: snapshot }
          }
        };
      });
    },
    clear() {
      set({});
    }
  };
}

export const moderationStore = createModerationStore();

