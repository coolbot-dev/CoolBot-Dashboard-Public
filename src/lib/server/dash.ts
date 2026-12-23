import { fetchCombinedPermissions, fetchBulkPermissions } from "$lib/permissions.js"
import { ApiResponseHandler } from "$lib/apiResponseHandler"
import { apiFetch } from "./apiClient"
import { getApiBaseUrl, getApiBearerToken } from './runtimeEnv'

/**
 * Sanitizes a server object to only include properties needed by the client
 * This prevents sensitive server information from being exposed to the client
 */
export function sanitizeServerObject(fullServer: any, includeOwnerId: boolean = false) {
  const sanitized: {
    icon_url: any;
    object_name: any;
    object_id: any;
    member_count: any;
    channel_count: any;
    role_count: any;
    ownerId?: any;
  } = {
    icon_url: fullServer.icon_url,
    object_name: fullServer.object_name,
    object_id: fullServer.object_id,
    member_count: fullServer.member_count,
    channel_count: fullServer.channel_count,
    role_count: fullServer.role_count
  };
  
  if (includeOwnerId) {
    sanitized.ownerId = fullServer.ownerId;
  }
  
  return sanitized;
}

/**
 * Sanitizes server config data to only include properties needed by the client
 * This prevents sensitive server configuration information from being exposed to the client
 */
export function sanitizeServerConfig(fullConfig: any) {
  const sanitized: {
    textChannels: Array<{ object_id: string; object_name: string }>;
    voiceChannels: Array<{ object_id: string; object_name: string }>;
    categoryChannels: Array<{ object_id: string; object_name: string }>;
    channels: Array<{ object_id: string; object_name: string }>;
    roles: Array<{ object_id: string; object_name: string }>;
  } = {
    textChannels: Array.isArray(fullConfig?.textChannels) ? fullConfig.textChannels : [],
    voiceChannels: Array.isArray(fullConfig?.voiceChannels) ? fullConfig.voiceChannels : [],
    categoryChannels: Array.isArray(fullConfig?.categoryChannels) ? fullConfig.categoryChannels : [],
    channels: Array.isArray(fullConfig?.channels) ? fullConfig.channels : [],
    roles: Array.isArray(fullConfig?.roles) ? fullConfig.roles : []
  };

  return sanitized;
}

export type PermissionTransformer = (server: any, permissions: { timelines: boolean; manage: boolean; rosters: boolean; activity: boolean }) => { timelines: boolean; manage: boolean; rosters: boolean; activity: boolean }

/**
 * Build dashboard data for a user. Accepts an optional transformer to adjust permissions per server.
 */
export async function loadDashData(
  userId: string,
  fetchFn: typeof fetch,
  transformPermissions?: PermissionTransformer,
  userIdForQueryOverride?: string,
  session?: any,
  _cookies?: any
) {
  if (!userId) {
    throw new Error("Unauthorized")
  }

  const userIdForQuery = userIdForQueryOverride || userId

  // Create a session-like object if not provided
  const sessionObj = session || { user: { id: userIdForQuery } };

  // Fetch mutual guilds using the new endpoint
  let allServers = new Map<string, any>();
  // True when the server list could not be loaded; callers must not cache such a result.
  let serversFailed = false;
  try {
    const mutualGuildsResponse = await apiFetch(
      fetchFn,
      "/guilds/mutual",
      sessionObj,
      {},
      _cookies
    );
    
    if (!mutualGuildsResponse.ok) {
      const body = await mutualGuildsResponse.text().catch(() => '');
      const url = mutualGuildsResponse.url || '[unknown]';
      console.error('[dash] Mutual guilds request failed:', {
        status: mutualGuildsResponse.status,
        statusText: mutualGuildsResponse.statusText,
        url,
        bodySlice: body?.slice?.(0, 500) ?? body
      });
      throw new Error(`Mutual guilds request failed: ${mutualGuildsResponse.status}`);
    }

    const mutualGuildsData = await ApiResponseHandler.handleResponse(mutualGuildsResponse);
    const guildsData = (mutualGuildsData as any)?.guilds || [];
    
    // Convert guilds to servers format and sanitize them
    for (const guild of guildsData) {
      const server = {
        icon_url: guild.icon_url,
        object_name: guild.object_name,
        object_id: guild.object_id,
        member_count: parseInt(guild.member_count) || 0,
        channel_count: parseInt(guild.channel_count) || 0,
        role_count: parseInt(guild.role_count) || 0
      };
      allServers.set(guild.object_id, sanitizeServerObject(server));
    }
  } catch (error) {
    console.error('Failed to fetch mutual guilds:', error);
    console.error('Error details:', error instanceof Error ? error.message : error);
    allServers = new Map<string, any>();
    serversFailed = true;
  }

  // Get permissions from bulkpermissions endpoint
  let bulkPermissions: any = {};
  
  try {
    const serverIds = Array.from(allServers.values()).map((server: any) => server.object_id);
    if (serverIds.length > 0) {
      bulkPermissions = await fetchBulkPermissions(
        userIdForQuery,
        serverIds,
        getApiBaseUrl(),
        getApiBearerToken() ?? '',
      );
    }
  } catch (error) {
    console.error('Bulk permissions failed:', error);
    // Set empty permissions for all servers
    const serverIds = Array.from(allServers.values()).map((server: any) => server.object_id);
    serverIds.forEach(serverId => {
      bulkPermissions[serverId] = {
        timelines: false,
        manage: false,
        rosters: false,
        activity: false,
        trackr: false,
        ai: false,
        analytics: false,
      };
    });
  }

  // Apply permissions to each server
  const serversWithPermissions = Array.from(allServers.values()).map((server: any) => {
    try {
      const basePermissions = bulkPermissions[server.object_id] || {
        timelines: false,
        manage: false,
        rosters: false,
        activity: false,
        trackr: false,
        ai: false,
        analytics: false,
        economy: false,
      };
      const permissions = transformPermissions
        ? transformPermissions(server, basePermissions)
        : basePermissions;
      return { ...server, permissions };
    } catch {
      return {
        ...server,
        permissions: { timelines: false, manage: false, rosters: false, activity: false, trackr: false, ai: false, analytics: false, economy: false },
      };
    }
  });

  // Derive server ID sets from permissions data
  const manageServerIds = new Set<string>();
  const rosterServerIds = new Set<string>();
  const timelineServerIds = new Set<string>();
  const activityServerIds = new Set<string>();
  const aiServerIds = new Set<string>();
  const analyticsServerIds = new Set<string>();
  const economyServerIds = new Set<string>();
  
  serversWithPermissions.forEach((server: any) => {
    if (server.permissions?.manage) manageServerIds.add(server.object_id);
    if (server.permissions?.rosters) rosterServerIds.add(server.object_id);
    if (server.permissions?.timelines) timelineServerIds.add(server.object_id);
    if (server.permissions?.activity) activityServerIds.add(server.object_id);
    if (server.permissions?.ai) aiServerIds.add(server.object_id);
    if (server.permissions?.analytics) analyticsServerIds.add(server.object_id);
    if (server.permissions?.economy) economyServerIds.add(server.object_id);
  });


  return {
    json: {
      servers: serversWithPermissions,
      serversFailed,
      manageServerIds: Array.from(manageServerIds),
      rosterServerIds: Array.from(rosterServerIds),
      timelineServerIds: Array.from(timelineServerIds),
      activityServerIds: Array.from(activityServerIds),
      aiServerIds: Array.from(aiServerIds),
      analyticsServerIds: Array.from(analyticsServerIds),
      economyServerIds: Array.from(economyServerIds),
    },
  }
}

