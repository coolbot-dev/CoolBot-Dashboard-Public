/**
 * Routes incoming WebSocket events to appropriate store handlers
 */

import type { WSEvent } from './wsClient';
import { handleRosterMemberUpdated, handleRosterUpdated, handleRosterShowcaseUpdated } from './wsStoreUpdates/rosterUpdates.js';
import {
  handleRosterVoteSlotResultsUpdated,
  handleRosterVoteSlotUpdated
} from './wsStoreUpdates/rosterVoteUpdates.js';
import { handlePollVoteUpdated, handlePollClosed, handlePollUpdated } from './wsStoreUpdates/pollUpdates.js';
import { handleWorkflowUpdated } from './wsStoreUpdates/workflowUpdates.js';
import { handleKbUpdated, handleVariableUpdated, handleApiKeyUpdated, handleComponentsV2Updated, handleTodoUpdated, handleGuildConfigUpdated, handleAnalyticsConfigUpdated } from './wsStoreUpdates/otherUpdates.js';
import { handleOpsContextUpdated } from './wsStoreUpdates/opsUpdates.js';
import { handleAuditAppended } from './wsStoreUpdates/auditUpdates.js';
import { handleRsiCompareMemberUpdated, handleGuildMemberUpdated, handleGuildMemberLeft } from './wsStoreUpdates/compareUpdates.js';
import { handleCollabSnapshot, handleCollabPresence, handleCollabCursor, handleCollabContent, handleCollabLock } from './wsCollabHandlers.js';
import { aiChatProgressStore } from '$lib/stores/aiChatProgressStore.js';
import { aiUsageNewEventStore } from '$lib/stores/aiUsageNewEventStore.js';
import { liveLogStore } from '$lib/stores/liveLogStore.js';
import type { LiveLogEntry } from '$lib/stores/liveLogStore.js';
import { ticketCategoriesStore } from '$lib/stores/ticketCategoriesStore.js';
import { ticketsStore } from '$lib/stores/ticketsStore.js';
import { moderationStore } from '$lib/stores/moderationStore.js';

function normalizeLiveLogEntry(entry: unknown): LiveLogEntry | null {
  if (!entry || typeof entry !== 'object') {
    return null;
  }

  const record = entry as Record<string, unknown>;
  return {
    level: typeof record.level === 'string' ? record.level : '',
    message: typeof record.message === 'string' ? record.message : '',
    ts: typeof record.ts === 'number' ? record.ts : Number(record.ts) || 0,
    thread: typeof record.thread === 'string' ? record.thread : ''
  };
}

function normalizeLiveLogEntries(entries: unknown): LiveLogEntry[] {
  if (!Array.isArray(entries)) {
    return [];
  }

  return entries
    .map((entry) => normalizeLiveLogEntry(entry))
    .filter((entry): entry is LiveLogEntry => entry !== null);
}

export function dispatchWSEvent(event: WSEvent): void {
  const { eventType, payload: rawPayload } = event;
  // Server may send payload as JSON string (e.g. event envelope); normalize to object
  const payload =
    typeof rawPayload === 'string'
      ? (() => {
          try {
            return JSON.parse(rawPayload) as Record<string, unknown>;
          } catch {
            return {};
          }
        })()
      : (rawPayload ?? {});

  try {
    switch (eventType) {
      // Roster events
      case 'roster.member.updated':
        handleRosterMemberUpdated(payload);
        break;
      case 'roster.updated':
        handleRosterUpdated(payload);
        break;
      case 'roster.showcase.updated':
        handleRosterShowcaseUpdated(payload);
        break;
      case 'roster.vote.slot.updated':
        handleRosterVoteSlotUpdated(payload);
        break;
      case 'roster.vote.slot.results.updated':
        handleRosterVoteSlotResultsUpdated(payload);
        break;

      // Poll events
      case 'poll.vote.updated':
        handlePollVoteUpdated(payload);
        break;
      case 'poll.closed':
        handlePollClosed(payload);
        break;
      case 'poll.updated':
        handlePollUpdated(payload);
        break;

      // Workflow events
      case 'workflow.updated':
        handleWorkflowUpdated(payload, event.guildId);
        break;

      // KB, variables, API keys, etc.
      case 'kb.updated':
        handleKbUpdated(payload);
        break;
      case 'variable.updated':
        handleVariableUpdated(payload, event.guildId);
        break;
      case 'apikey.updated':
        handleApiKeyUpdated(payload, event.guildId);
        break;
      case 'componentsv2.updated':
        handleComponentsV2Updated(payload, event.guildId);
        break;
      case 'todo.updated':
        handleTodoUpdated(payload);
        break;
      case 'guild.config.updated':
        handleGuildConfigUpdated(payload, event.guildId);
        break;
      case 'guild.permissions.updated':
        handleGuildConfigUpdated(payload, event.guildId);
        break;
      case 'analytics.config.updated':
        handleAnalyticsConfigUpdated(payload, event.guildId);
        break;
      case 'audit.appended':
        handleAuditAppended(payload, event.guildId);
        break;

      case 'rsi_compare.member.updated':
        handleRsiCompareMemberUpdated(payload);
        break;
      case 'guild.member.updated':
        handleGuildMemberUpdated(payload);
        break;
      case 'guild.member.left':
        handleGuildMemberLeft(payload);
        break;
      case 'ops.context.updated':
        if (event.guildId) {
          handleOpsContextUpdated(payload, event.guildId);
        }
        break;

      case 'moderation.case.created':
      case 'moderation.case.updated':
      case 'moderation.case.closed':
        if (event.guildId && payload && typeof payload === 'object' && payload.caseId) {
          moderationStore.upsertCase(event.guildId, {
            snowflakeID: String(payload.caseId),
            guildId: event.guildId,
            caseNumber: Number(payload.caseNumber ?? 0),
            status: typeof payload.status === 'string' ? payload.status : 'open',
            priority: typeof payload.priority === 'string' ? payload.priority : 'normal',
            type: typeof payload.type === 'string' ? payload.type : 'other',
            summary: typeof payload.summary === 'string' ? payload.summary : undefined,
            caseChannelId:
              typeof payload.caseChannelId === 'string'
                ? payload.caseChannelId
                : typeof (payload as any).ticketChannelId === 'string'
                  ? (payload as any).ticketChannelId
                  : undefined,
            updatedAt: typeof payload.updatedAt === 'number' ? payload.updatedAt : Date.now()
          });
        }
        break;
      case 'moderation.case.deleted':
        if (event.guildId && payload && typeof payload === 'object' && payload.caseId) {
          moderationStore.removeCase(event.guildId, String(payload.caseId));
        }
        break;
      case 'moderation.evidence.removed':
        if (event.guildId && payload && typeof payload === 'object' && payload.caseId && payload.evidenceId) {
          moderationStore.removeEvidence(event.guildId, String(payload.caseId), String(payload.evidenceId));
        }
        break;
      case 'moderation.report.created':
      case 'moderation.report.updated':
        if (event.guildId && payload && typeof payload === 'object' && payload.reportId) {
          moderationStore.upsertReport(event.guildId, {
            snowflakeID: String(payload.reportId),
            guildId: event.guildId,
            status: typeof payload.status === 'string' ? payload.status : 'new',
            category: typeof payload.category === 'string' ? payload.category : undefined,
            reportedUserId: typeof payload.reportedUserId === 'string' ? payload.reportedUserId : undefined,
            reporterUserId: typeof payload.reporterUserId === 'string' ? payload.reporterUserId : undefined,
            createdAt: Date.now()
          });
        }
        break;
      case 'moderation.message.updated':
      case 'moderation.message.deleted':
        if (event.guildId && payload && typeof payload === 'object' && payload.messageId) {
          moderationStore.upsertMessage(event.guildId, {
            snowflakeID: String(payload.messageId),
            guildId: event.guildId,
            deleted: payload.deleted === true || eventType === 'moderation.message.deleted',
            deletedAt: typeof payload.deletedAt === 'number' ? payload.deletedAt : undefined
          });
        }
        break;
      case 'moderation.action.created':
        if (event.guildId && payload && typeof payload === 'object' && payload.actionId) {
          moderationStore.upsertAction(event.guildId, {
            snowflakeID: String(payload.actionId),
            guildId: event.guildId,
            caseId: typeof payload.caseId === 'string' ? payload.caseId : undefined,
            actionType: typeof payload.actionType === 'string' ? payload.actionType : 'note',
            targetUserId: typeof payload.targetUserId === 'string' ? payload.targetUserId : undefined,
            actorUserId: typeof payload.actorUserId === 'string' ? payload.actorUserId : undefined,
            targetMessageId: typeof payload.targetMessageId === 'string' ? payload.targetMessageId : undefined,
            targetChannelId: typeof payload.targetChannelId === 'string' ? payload.targetChannelId : undefined,
            reason: typeof payload.reason === 'string' ? payload.reason : undefined,
            durationMs: typeof payload.durationMs === 'number' ? payload.durationMs : undefined,
            deleteMessageDays:
              typeof payload.deleteMessageDays === 'number' ? payload.deleteMessageDays : undefined,
            discordSuccess: payload.discordSuccess === true,
            discordError: typeof payload.discordError === 'string' ? payload.discordError : undefined,
            executedAt: typeof payload.executedAt === 'number' ? payload.executedAt : undefined,
            updatedAt: typeof payload.updatedAt === 'number' ? payload.updatedAt : Date.now()
          });
        }
        break;
      case 'moderation.evidence.added':
        if (event.guildId && payload && typeof payload === 'object' && payload.caseId && payload.evidenceId) {
          moderationStore.pushEvidence(event.guildId, String(payload.caseId), {
            snowflakeID: String(payload.evidenceId),
            caseId: String(payload.caseId),
            sourceType: typeof payload.sourceType === 'string' ? payload.sourceType : 'manual_note',
            sourceId: typeof payload.sourceId === 'string' ? payload.sourceId : undefined
          });
        }
        break;
      case 'moderation.config.updated':
        if (event.guildId && payload && typeof payload === 'object' && payload.config && typeof payload.config === 'object') {
          moderationStore.setConfig(event.guildId, payload.config);
        }
        break;
      case 'moderation.trust.updated':
        if (payload && typeof payload === 'object') {
          const gid =
            (typeof (payload as any).guildId === 'string' ? (payload as any).guildId : null) ?? event.guildId;
          const uid = typeof (payload as any).userId === 'string' ? (payload as any).userId : null;
          if (gid && uid) {
            moderationStore.setTrustSnapshot(gid, {
              userId: uid,
              trustScore: typeof (payload as any).trustScore === 'number' ? (payload as any).trustScore : undefined,
              riskTier: typeof (payload as any).riskTier === 'string' ? (payload as any).riskTier : undefined,
              confidence: typeof (payload as any).confidence === 'number' ? (payload as any).confidence : undefined,
              lastScoredAt: typeof (payload as any).lastScoredAt === 'number' ? (payload as any).lastScoredAt : undefined
            });
          }
        }
        break;
      case 'moderation.anomaly.signal':
        if (payload && typeof payload === 'object') {
          const gid =
            (typeof (payload as any).guildId === 'string' ? (payload as any).guildId : null) ?? event.guildId;
          const sid =
            typeof (payload as any).signalId === 'string'
              ? (payload as any).signalId
              : typeof (payload as any).signal_id === 'string'
                ? (payload as any).signal_id
                : null;
          if (gid && sid) {
            const metaRaw = (payload as any).metadata;
            const metadata =
              metaRaw && typeof metaRaw === 'object' ? (metaRaw as Record<string, unknown>) : undefined;
            const featureFromMeta =
              metadata && typeof metadata.feature === 'string' ? (metadata.feature as string) : undefined;
            moderationStore.upsertSignal(gid, {
              snowflakeID: sid,
              guildId: gid,
              userId:
                typeof (payload as any).userId === 'string'
                  ? (payload as any).userId
                  : typeof (payload as any).user_id === 'string'
                    ? (payload as any).user_id
                    : undefined,
              signalType:
                typeof (payload as any).signalType === 'string'
                  ? (payload as any).signalType
                  : typeof (payload as any).signal_type === 'string'
                    ? (payload as any).signal_type
                    : undefined,
              severity: typeof (payload as any).severity === 'string' ? (payload as any).severity : undefined,
              status:
                typeof (payload as any).status === 'string'
                  ? (payload as any).status
                  : 'active',
              scoreImpact:
                typeof (payload as any).scoreImpact === 'number'
                  ? (payload as any).scoreImpact
                  : typeof (payload as any).score_impact === 'number'
                    ? (payload as any).score_impact
                    : undefined,
              expiresAt:
                typeof (payload as any).expiresAt === 'number'
                  ? (payload as any).expiresAt
                  : typeof (payload as any).expires_at === 'number'
                    ? (payload as any).expires_at
                    : undefined,
              source: typeof (payload as any).source === 'string' ? (payload as any).source : undefined,
              llmLabel:
                typeof (payload as any).llmLabel === 'string'
                  ? (payload as any).llmLabel
                  : typeof (payload as any).llm_label === 'string'
                    ? (payload as any).llm_label
                    : undefined,
              llmConfidence:
                typeof (payload as any).llmConfidence === 'number'
                  ? (payload as any).llmConfidence
                  : typeof (payload as any).llm_confidence === 'number'
                    ? (payload as any).llm_confidence
                    : undefined,
              detectedAt:
                typeof (payload as any).detectedAt === 'number'
                  ? (payload as any).detectedAt
                  : typeof (payload as any).detected_at === 'number'
                    ? (payload as any).detected_at
                    : undefined,
              metadata,
              feature: featureFromMeta
            });
          }
        }
        break;

      case 'ticket_category.updated':
        if (event.guildId && payload && typeof payload === 'object' && payload.categoryId) {
          ticketCategoriesStore.applyEvent(
            event.guildId,
            String(payload.categoryId),
            typeof payload.action === 'string' ? payload.action : 'updated',
            typeof payload.category === 'object' && payload.category !== null ? payload.category : undefined
          );
        }
        break;

      case 'ticket.updated':
        if (event.guildId && payload && typeof payload === 'object' && payload.ticketId) {
          ticketsStore.applyEvent(
            event.guildId,
            String(payload.ticketId),
            typeof payload.action === 'string' ? payload.action : 'updated',
            typeof payload.ticket === 'object' && payload.ticket !== null ? payload.ticket as any : undefined
          );
        }
        break;

      case 'ai.usage.new':
        if (event.guildId && payload && typeof payload === 'object') {
          aiUsageNewEventStore.setNewEvent(event.guildId, {
            timestamp: payload.timestamp,
            feature: payload.feature,
            model: payload.model,
            totalTokens: payload.totalTokens,
            creditsUsed: payload.creditsUsed,
            userId: payload.userId,
            inputTokens: payload.inputTokens,
            outputTokens: payload.outputTokens,
            requestId: payload.requestId
          });
        }
        break;

      // Collaboration events (generic, work for any entity type)
      case 'collab.snapshot':
        handleCollabSnapshot(payload);
        break;
      case 'collab.presence':
        handleCollabPresence(payload);
        break;
      case 'collab.cursor':
        handleCollabCursor(payload);
        break;
      case 'collab.content':
        handleCollabContent(payload);
        break;
      case 'collab.lock':
        handleCollabLock(payload);
        break;

      case 'ai.chat.progress':
        if (payload && typeof payload === 'object') {
          aiChatProgressStore.upsert({
            guildId: event.guildId ?? (typeof payload.guildId === 'string' ? payload.guildId : undefined),
            feature: typeof payload.feature === 'string' ? payload.feature : undefined,
            requestId: typeof payload.requestId === 'string' ? payload.requestId : undefined,
            phase: typeof payload.phase === 'string' ? payload.phase : undefined,
            name: typeof payload.name === 'string' ? payload.name : undefined,
            length: typeof payload.length === 'number' ? payload.length : undefined,
            content: typeof payload.content === 'string' ? payload.content : undefined
          });
        }
        break;

      case 'log.snapshot': {
        const lines = normalizeLiveLogEntries(
          payload?.lines && Array.isArray(payload.lines)
            ? payload.lines
            : Array.isArray(payload)
              ? payload
              : []
        );
        const chunkIndex = payload?.chunkIndex as number | undefined;
        const totalChunks = payload?.totalChunks as number | undefined;
        if (typeof chunkIndex === 'number' && typeof totalChunks === 'number' && totalChunks > 1) {
          if (chunkIndex === 0) liveLogStore.setLines(lines);
          else liveLogStore.appendLines(lines);
        } else {
          liveLogStore.setLines(lines);
        }
        break;
      }
      case 'log.entry': {
        const liveLogEntry = normalizeLiveLogEntry(payload);
        if (liveLogEntry) {
          liveLogStore.appendLine(liveLogEntry);
        }
        break;
      }

      default:
        console.debug('[WSDispatcher] Unknown event type:', eventType);
    }
  } catch (error) {
    console.error(`[WSDispatcher] Error handling ${eventType}:`, error);
  }
}
