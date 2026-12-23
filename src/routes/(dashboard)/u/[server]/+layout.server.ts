import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { parseRosterShowcaseEnabledFromConfig } from '$lib/server/rosterFeatureFlags';
import { withVoiceAccess } from '$lib/server/voiceAccess';

type ServerLayoutCacheEntry = {
  expiresAt: number;
  serverData: any;
  configData: any;
  permissions: any;
  rosterPermissions: { canCreate: boolean; canManage: boolean; canView: boolean };
  pollPermissions: { canCreate: boolean; canManage: boolean; canView: boolean };
  botNotifications: { botNotificationsChannelId?: string | null; resolvedBotNotificationsChannelId?: string | null } | null;
  rosterShowcaseEnabled?: boolean;
  rosterVotingEnabled?: boolean;
  /** Guild context API root flag (when present); used with config for voting, not for showcase */
  contextRootRosterVoting?: unknown;
};

const SERVER_LAYOUT_CACHE_TTL_MS = 20000;
const SERVER_LAYOUT_CACHE_MAX_ENTRIES = 500;
const serverLayoutCache = new Map<string, ServerLayoutCacheEntry>();

function getServerLayoutCache(cacheKey: string): ServerLayoutCacheEntry | null {
  const cached = serverLayoutCache.get(cacheKey);
  if (!cached) {
    return null;
  }

  if (cached.expiresAt <= Date.now()) {
    serverLayoutCache.delete(cacheKey);
    return null;
  }

  return cached;
}

function setServerLayoutCache(cacheKey: string, data: Omit<ServerLayoutCacheEntry, 'expiresAt'>): void {
  serverLayoutCache.set(cacheKey, {
    ...data,
    expiresAt: Date.now() + SERVER_LAYOUT_CACHE_TTL_MS
  });

  if (serverLayoutCache.size <= SERVER_LAYOUT_CACHE_MAX_ENTRIES) {
    return;
  }

  const oldestKey = serverLayoutCache.keys().next().value as string | undefined;
  if (oldestKey) {
    serverLayoutCache.delete(oldestKey);
  }
}

function truthyGuildFlag(v: unknown): boolean {
  return v === true || v === 'true';
}

/**
 * Showcase: **config.features only** (`roster_showcase`).
 * Voting: guild context root when exposed, else `config.features.roster_voting_enabled` when config is present.
 */
function rosterFeatureFlagsFromGuildContext(
  dataRoot: Record<string, unknown>,
  configData: unknown
): { rosterShowcaseEnabled: boolean; rosterVotingEnabled: boolean } {
  let rosterShowcaseEnabled = parseRosterShowcaseEnabledFromConfig(configData);

  let rosterVotingEnabled = truthyGuildFlag(dataRoot?.rosterVotingEnabled);

  const cfg = configData as { features?: unknown[] } | null | undefined;
  if (cfg?.features && Array.isArray(cfg.features)) {
    const rosterFeature = cfg.features.find(
      (f: any) => (f?.type ?? f?.name ?? '') === 'ROSTER' || (f?.type ?? f?.name ?? '') === 'Roster'
    );
    if (rosterFeature?.options) {
      const votingOpt = rosterFeature.options.find(
        (o: any) => (o?.name ?? o?.id ?? '') === 'roster_voting_enabled'
      );
      if (!rosterVotingEnabled) {
        rosterVotingEnabled =
          votingOpt?.values?.[0] === true || votingOpt?.values?.[0] === 'true';
      }
    }
  }

  return { rosterShowcaseEnabled, rosterVotingEnabled };
}

export const load: LayoutServerLoad = async ({ params, locals, cookies, parent }) => {
  const startedAt = Date.now();
  const recordTiming = (locals as any).recordTiming as
    | ((name: string, dur: number, desc?: string) => void)
    | undefined;

  const parentStart = Date.now();
  const parentData = await parent();
  recordTiming?.('u_server_parent', Date.now() - parentStart, 'u_server_parent_load');

  const sessionStart = Date.now();
  const session = parentData?.session ?? await locals.getSession();
  recordTiming?.('u_server_session', Date.now() - sessionStart, 'u_server_session_lookup');

  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }

  const serverId = params.server;
  const fallbackServerData =
    parentData?.servers?.find?.((server: any) => server.object_id === serverId) ?? null;

  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  const fanoutStart = Date.now();
  const isOwner = parentData.isOwner ?? false;
  const cacheKey = `${session.user.id}:${serverId}:user:ctx5`;
  const cachedFanout = getServerLayoutCache(cacheKey);

  let serverData: any;
  let configData: any;
  let permissions: any;
  let rosterPermissions: { canCreate: boolean; canManage: boolean; canView: boolean };
  let pollPermissions: { canCreate: boolean; canManage: boolean; canView: boolean };
  let botNotifications: { botNotificationsChannelId?: string | null; resolvedBotNotificationsChannelId?: string | null } | null =
    null;

  let guildContextExtras: Record<string, unknown> = {};

  if (cachedFanout) {
    serverData = cachedFanout.serverData ?? fallbackServerData;
    configData = cachedFanout.configData;
    permissions = cachedFanout.permissions;
    rosterPermissions = cachedFanout.rosterPermissions;
    pollPermissions = cachedFanout.pollPermissions;
    botNotifications = cachedFanout.botNotifications ?? null;
    guildContextExtras = {
      rosterVotingEnabled: cachedFanout.contextRootRosterVoting
    };
    recordTiming?.('u_server_fanout_cache_hit', 0, 'u_server_data_permissions_cache_hit');
  } else {
    recordTiming?.('u_server_fanout_cache_miss', 0, 'u_server_data_permissions_cache_miss');
    const contextRes = await apiFetch(
      fetch,
      `/guilds/${serverId}/context`,
      session,
      { useV2: true },
      cookies
    );
    if (contextRes.ok) {
      try {
        const context = await ApiResponseHandler.handleResponse(contextRes);
        const data = (context as any)?.data ?? context;
        guildContextExtras = {
          rosterVotingEnabled: data?.rosterVotingEnabled
        };
        serverData = data?.guild ?? fallbackServerData;
        configData = data?.config ?? null;
        permissions = data?.permissions ?? null;
        botNotifications = data?.botNotifications ?? null;
      } catch (err) {
        console.warn('Guild context response parsing failed (non-critical):', (err as Error).message);
        serverData = fallbackServerData;
        configData = null;
        permissions = null;
        botNotifications = null;
      }
    } else {
      console.warn('Failed to load guild context (non-critical):', contextRes.status);
      serverData = fallbackServerData;
      configData = null;
      permissions = null;
      botNotifications = null;
    }

    rosterPermissions = {
      canCreate: permissions?.rosterPermissions?.create ?? false,
      canManage: permissions?.rosterPermissions?.manage ?? false,
      canView: permissions?.rosterPermissions?.view ?? false
    };
    pollPermissions = {
      canCreate: permissions?.pollPermissions?.create ?? false,
      canManage: permissions?.pollPermissions?.manage ?? false,
      canView: permissions?.pollPermissions?.view ?? false
    };

    const rf = rosterFeatureFlagsFromGuildContext(guildContextExtras, configData);

    setServerLayoutCache(cacheKey, {
      serverData,
      configData,
      permissions,
      rosterPermissions,
      pollPermissions,
      botNotifications,
      rosterShowcaseEnabled: rf.rosterShowcaseEnabled,
      rosterVotingEnabled: rf.rosterVotingEnabled,
      contextRootRosterVoting: guildContextExtras.rosterVotingEnabled
    });
  }

  recordTiming?.('u_server_fanout', Date.now() - fanoutStart, 'u_server_data_permissions_fanout');

  const { rosterShowcaseEnabled, rosterVotingEnabled } = rosterFeatureFlagsFromGuildContext(
    guildContextExtras,
    configData
  );

  const voiceAccessStart = Date.now();
  permissions = await withVoiceAccess(fetch, session, serverId, permissions, configData);
  recordTiming?.('u_server_voice_access', Date.now() - voiceAccessStart, 'u_server_voice_access');
  recordTiming?.('u_server_layout_load', Date.now() - startedAt, 'u_server_layout_total');

  return {
    session,
    server: serverData,
    config: configData,
    permissions,
    rosterPermissions,
    pollPermissions,
    serverId,
    userId: session.user.id,
    basePath: 'u',
    lastUpdated: Date.now(),
    isOwner,
    rosterShowcaseEnabled,
    rosterVotingEnabled,
    botNotifications,
    servers: Array.isArray(parentData?.servers) ? parentData.servers : []
  };
};
