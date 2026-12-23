import { get } from 'svelte/store';
import { apiStatus } from '$lib/stores/apiStatus';
import { wsStore } from '$lib/stores/wsStore';
import { rosterStore } from '$lib/stores/rosterStore';
import { ticketsStore } from '$lib/stores/ticketsStore';
import type { DashboardNavContext } from './nav';
import type { DashboardWidgetId } from './layoutStore';

type RosterStoreSnapshot = {
  serverId: string | null;
  linkedRosters: any[];
  draftRosters: any[];
  templateRosters: any[];
  archivedRosters: any[];
  lastFetched: number | null;
};

type CacheEntry<T> = {
  fetchedAt: number;
  data: T;
};

const cache = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

function buildKey(widgetId: DashboardWidgetId, serverId: string): string {
  return `${widgetId}:${serverId}`;
}

async function withCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const cached = cache.get(key) as CacheEntry<T> | undefined;
  if (cached && now - cached.fetchedAt < ttlMs) {
    return cached.data;
  }

  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) {
    return pending;
  }

  const next = loader()
    .then((data) => {
      cache.set(key, { data, fetchedAt: Date.now() });
      inflight.delete(key);
      return data;
    })
    .catch((error) => {
      inflight.delete(key);
      throw error;
    });

  inflight.set(key, next);
  return next;
}

function computeActivityStatus(activityMembers: any[], cutoffDays: number) {
  const now = Date.now();
  let active = 0;
  let warning = 0;
  let inactive = 0;

  for (const member of activityMembers) {
    if (member?.activity?.isActive) {
      active += 1;
      continue;
    }

    const lastActive = typeof member?.activity?.lastActive === 'string'
      ? Date.parse(member.activity.lastActive.split('[')[0])
      : NaN;

    if (!Number.isFinite(lastActive)) {
      inactive += 1;
      continue;
    }

    const daysSince = (now - lastActive) / (1000 * 60 * 60 * 24);
    const daysUntilCutoff = cutoffDays - daysSince;

    if (daysUntilCutoff <= 0) {
      inactive += 1;
    } else if (daysUntilCutoff <= 2) {
      warning += 1;
    } else {
      active += 1;
    }
  }

  return {
    total: activityMembers.length,
    active,
    warning,
    inactive,
    cutoffDays
  };
}

async function loadActivitySummary(serverId: string) {
  return withCache(buildKey('activity', serverId), 180_000, async () => {
    const response = await fetch('/api/activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serverId })
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Failed to load activity summary');
    }
    const payload = await response.json();
    const members = Array.isArray(payload?.data?.members) ? payload.data.members : [];
    const cutoffDays = Number(payload?.data?.cutoffDays ?? 7);
    return computeActivityStatus(members, cutoffDays);
  });
}

async function loadRosterSummary(context: DashboardNavContext) {
  const key = buildKey('rosters', context.serverId);
  return withCache(key, 120_000, async () => {
    const hasCreateOrManage = Boolean(context.rosterPermissions?.canCreate || context.rosterPermissions?.canManage);
    const state = get(rosterStore as any) as RosterStoreSnapshot;
    const shouldRefresh =
      state.serverId !== context.serverId ||
      !state.lastFetched ||
      Date.now() - state.lastFetched > 120_000;

    if (shouldRefresh) {
      await rosterStore.loadRosters(context.serverId, hasCreateOrManage);
    }

    const snapshot = get(rosterStore as any) as RosterStoreSnapshot;
    return {
      linked: snapshot.linkedRosters.length,
      draft: snapshot.draftRosters.length,
      template: snapshot.templateRosters.length,
      archived: snapshot.archivedRosters.length,
      total:
        snapshot.linkedRosters.length +
        snapshot.draftRosters.length +
        snapshot.templateRosters.length +
        snapshot.archivedRosters.length
    };
  });
}

async function loadTicketSummary(serverId: string) {
  const key = buildKey('tickets', serverId);
  return withCache(key, 120_000, async () => {
    const state = ticketsStore.snapshot();
    const shouldRefresh =
      state.serverId !== serverId ||
      !state.lastFetched ||
      Date.now() - state.lastFetched > 120_000;

    if (shouldRefresh) {
      await ticketsStore.loadTickets(serverId);
    }

    const snapshot = ticketsStore.snapshot();
    const stale = snapshot.active.filter((ticket) => Date.now() - (ticket.lastActivityAt ?? 0) > 24 * 60 * 60 * 1000).length;
    const unassigned = snapshot.active.filter((ticket) => !ticket.handlerID).length;

    return {
      active: snapshot.active.length,
      archived: snapshot.archived.length,
      stale,
      unassigned
    };
  });
}

async function loadAnalyticsSummary(serverId: string) {
  return withCache(buildKey('analytics', serverId), 180_000, async () => {
    const response = await fetch('/api/v2/analytics/guild', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serverId })
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Failed to load analytics summary');
    }

    const payload = await response.json();
    const data = payload?.data ?? {};

    return {
      memberCount: Number(data.memberCountEvaluated ?? 0),
      activeMembers30d: Number(data.activeMembers30d ?? 0),
      churnRate30d: Number(data.churnRate30d ?? 0),
      totalJoins30d: Number(data.totalJoins30d ?? 0),
      totalLeaves30d: Number(data.totalLeaves30d ?? 0)
    };
  });
}

async function loadCompareSummary(serverId: string) {
  return withCache(buildKey('compare', serverId), 120_000, async () => {
    const response = await fetch(`/api/compare/config?guild=${encodeURIComponent(serverId)}`);
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Failed to load compare summary');
    }

    const payload = await response.json();
    const data = payload?.data ?? {};
    const roleMappings = data?.roleMappings && typeof data.roleMappings === 'object'
      ? Object.keys(data.roleMappings).length
      : 0;

    return {
      configured: Boolean(data?.orgSlug),
      orgSlug: data?.orgSlug ?? null,
      roleMappings,
      storedRosterAt: typeof data?.storedRosterAt === 'number' ? data.storedRosterAt : null,
      storedHtmlAt: typeof data?.storedHtmlAt === 'number' ? data.storedHtmlAt : null
    };
  });
}

async function loadAutomationSummary(context: DashboardNavContext) {
  return withCache(buildKey('automation', context.serverId), 180_000, async () => {
    const requests: Promise<any>[] = [];

    if (context.permissions?.manage === true) {
      requests.push(
        fetch(`/api/workflows?path=${encodeURIComponent(`/workflows/byguild/${context.serverId}`)}`)
          .then(async (response) => {
            if (!response.ok) throw new Error('Failed to load workflows');
            return response.json();
          })
          .catch(() => null)
      );
    } else {
      requests.push(Promise.resolve(null));
    }

    if (context.permissions?.ai === true) {
      requests.push(
        fetch(`/api/guilds/ai/state?guild=${encodeURIComponent(context.serverId)}`)
          .then(async (response) => {
            if (!response.ok) throw new Error('Failed to load AI state');
            return response.json();
          })
          .catch(() => null)
      );
    } else {
      requests.push(Promise.resolve(null));
    }

    const [workflowPayload, aiPayload] = await Promise.all(requests);
    const workflows = Array.isArray(workflowPayload)
      ? workflowPayload
      : Array.isArray(workflowPayload?.data)
        ? workflowPayload.data
        : [];

    const aiConfig = aiPayload?.aiConfig ?? null;
    const models = Array.isArray(aiPayload?.models) ? aiPayload.models : [];
    const prompts = aiPayload?.prompts && typeof aiPayload.prompts === 'object'
      ? Object.keys(aiPayload.prompts).length
      : 0;

    return {
      workflowCount: workflows.length,
      enabledWorkflowCount: workflows.filter((workflow: any) => workflow?.enabled !== false).length,
      aiEnabled: Boolean(aiConfig),
      aiModelCount: models.length,
      promptCount: prompts
    };
  });
}

function loadHealthSummary(context: DashboardNavContext) {
  const api = get(apiStatus);
  const ws = get(wsStore);
  const visiblePermissions = Object.entries(context.permissions ?? {}).filter(([, value]) => value === true).length;

  return Promise.resolve({
    apiStatus: api.status,
    apiOnline: api.isOnline,
    apiLastError: api.lastError?.message ?? null,
    wsState: ws.state,
    wsError: ws.lastError,
    visiblePermissions
  });
}

export async function loadDashboardWidgetData(widgetId: DashboardWidgetId, context: DashboardNavContext): Promise<any> {
  switch (widgetId) {
    case 'health':
      return loadHealthSummary(context);
    case 'activity':
      return loadActivitySummary(context.serverId);
    case 'rosters':
      return loadRosterSummary(context);
    case 'tickets':
      return loadTicketSummary(context.serverId);
    case 'analytics':
      return loadAnalyticsSummary(context.serverId);
    case 'compare':
      return loadCompareSummary(context.serverId);
    case 'automation':
      return loadAutomationSummary(context);
    case 'quick-actions':
      return Promise.resolve(null);
    default:
      return Promise.resolve(null);
  }
}

export function formatRelativeTimestamp(timestamp: number | null | undefined): string {
  if (!timestamp) return 'Never';
  const diffMs = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
