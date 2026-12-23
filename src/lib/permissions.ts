import { redirect } from '@sveltejs/kit';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { generateApiJWT } from '$lib/server/jwt';

export interface CombinedPermissions {
  voiceCoordinationEnabled?: boolean;
  voiceCoordination?: boolean;
  voiceCoordinationManage?: boolean;
  timelines: boolean;
  manage: boolean;
  rosters: boolean;
  rosterPermissions?: {
    create: boolean;
    manage: boolean;
    view: boolean;
  };
  tickets: boolean;
  ticketPermissions?: {
    view: boolean;
    manage: boolean;
    configure: boolean;
  };
  polls: boolean;
  pollPermissions?: {
    create: boolean;
    manage: boolean;
    view: boolean;
  };
  activity: boolean;
  lifecycle: boolean;
  trackr: boolean;
  ai: boolean;
  analytics: boolean;
  analyticsEnabled: boolean;
  economy: boolean;
  rsiCompare: boolean;
  guildKb?: boolean;
  guildKbEdit?: boolean;
  moderation?: boolean;
  moderationManage?: boolean;
  moderationPermissions?: {
    view: boolean;
    manage: boolean;
    act: boolean;
    configure: boolean;
  };
  /** Moderation feature has required view/manage roles, category, and report categories when reporting is on */
  moderationReady?: boolean;
  moderationReadinessMissing?: string[];
}

export interface BulkPermissionsResponse {
  [guildId: string]: CombinedPermissions;
}

function createEmptyCombinedPermissions(): CombinedPermissions {
  return {
    voiceCoordination: false,
    voiceCoordinationManage: false,
    timelines: false,
    manage: false,
    rosters: false,
    rosterPermissions: { create: false, manage: false, view: false },
    tickets: false,
    ticketPermissions: { view: false, manage: false, configure: false },
    polls: false,
    pollPermissions: { create: false, manage: false, view: false },
    activity: false,
    lifecycle: false,
    trackr: false,
    ai: false,
    analytics: false,
    analyticsEnabled: false,
    economy: false,
    rsiCompare: false,
    guildKb: false,
    guildKbEdit: false,
    moderation: false,
    moderationManage: false,
    moderationPermissions: { view: false, manage: false, act: false, configure: false },
    moderationReady: false,
    moderationReadinessMissing: []
  };
}

function normalizeCombinedPermissions(permissions: any): CombinedPermissions {
  return {
    voiceCoordination: permissions?.voiceCoordination === true,
    voiceCoordinationManage: permissions?.voiceCoordinationManage === true,
    timelines: permissions?.timelines || false,
    manage: permissions?.manage || false,
    rosters: permissions?.rosters || false,
    rosterPermissions: {
      create: permissions?.rosterPermissions?.create || false,
      manage: permissions?.rosterPermissions?.manage || false,
      view: permissions?.rosterPermissions?.view || false
    },
    tickets: permissions?.tickets || false,
    ticketPermissions: {
      view: permissions?.ticketPermissions?.view || false,
      manage: permissions?.ticketPermissions?.manage || false,
      configure: permissions?.ticketPermissions?.configure || false
    },
    polls: permissions?.polls || false,
    pollPermissions: {
      create: permissions?.pollPermissions?.create || false,
      manage: permissions?.pollPermissions?.manage || false,
      view: permissions?.pollPermissions?.view || false
    },
    activity: permissions?.activity || permissions?.lifecycle || false,
    lifecycle: permissions?.lifecycle || permissions?.activity || false,
    trackr: permissions?.trackr || false,
    ai: permissions?.ai || false,
    analytics: permissions?.analytics || false,
    analyticsEnabled: permissions?.analyticsEnabled || false,
    economy: permissions?.economy || false,
    rsiCompare: permissions?.rsiCompare ?? false,
    guildKb: permissions?.guildKb ?? false,
    guildKbEdit: permissions?.guildKbEdit ?? false,
    moderation: permissions?.moderation ?? false,
    moderationManage: permissions?.moderationManage ?? false,
    moderationPermissions: {
      view: permissions?.moderationPermissions?.view ?? false,
      manage: permissions?.moderationPermissions?.manage ?? false,
      act: permissions?.moderationPermissions?.act ?? false,
      configure: permissions?.moderationPermissions?.configure ?? false
    },
    moderationReady: permissions?.moderationReady ?? false,
    moderationReadinessMissing: Array.isArray(permissions?.moderationReadinessMissing)
      ? permissions.moderationReadinessMissing
      : []
  };
}

/**
 * Fetch combined permissions for a user on a specific server
 */
export async function fetchCombinedPermissions(
  userId: string,
  serverId: string,
  apiBaseUrl: string,
  apiBearerToken: string,
  extraHeaders?: Record<string, string>
): Promise<CombinedPermissions> {
  try {
    // Generate JWT token for API authentication
    const jwtToken = generateApiJWT(userId);
    
    const response = await fetch(
      `${apiBaseUrl}/users/memberships/combinedpermissions?guild=${serverId}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${jwtToken}`,
          ...(extraHeaders || {}),
        },
      }
    );

    if (!response.ok) {
      return createEmptyCombinedPermissions();
    }

    const permissions = (await ApiResponseHandler.handleResponse(response)) as Record<string, any>;
    return normalizeCombinedPermissions(permissions);
  } catch (error) {
    console.error('Failed to fetch permissions:', error);
    return createEmptyCombinedPermissions();
  }
}

/**
 * Fetch combined permissions for a user on multiple servers using bulk endpoint
 */
export async function fetchBulkPermissions(
  userId: string,
  guildIds: string[],
  apiBaseUrl: string,
  apiBearerToken: string,
  extraHeaders?: Record<string, string>
): Promise<BulkPermissionsResponse> {
  try {
    if (guildIds.length === 0) {
      return {};
    }

    // Generate JWT token for API authentication
    const jwtToken = generateApiJWT(userId);
    
    const guildsParam = guildIds.join(',');
    const response = await fetch(
      `${apiBaseUrl}/users/memberships/bulkpermissions?guilds=${guildsParam}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${jwtToken}`,
          ...(extraHeaders || {}),
        },
      }
    );

    if (!response.ok) {
      console.error('Bulk permissions request failed:', response.status, response.statusText);
      // Return empty permissions for all guilds
      const emptyPermissions: BulkPermissionsResponse = {};
      guildIds.forEach(guildId => {
        emptyPermissions[guildId] = createEmptyCombinedPermissions();
      });
      return emptyPermissions;
    }

    const permissions = (await ApiResponseHandler.handleResponse(response)) as Record<string, any>;
    
    // Ensure all requested guilds have permissions, even if not returned by API
    const result: BulkPermissionsResponse = {};
    guildIds.forEach(guildId => {
      result[guildId] = permissions[guildId]
        ? normalizeCombinedPermissions(permissions[guildId])
        : createEmptyCombinedPermissions();
    });

    return result;
  } catch (error) {
    console.error('Failed to fetch bulk permissions:', error);
    // Return empty permissions for all guilds
    const emptyPermissions: BulkPermissionsResponse = {};
    guildIds.forEach(guildId => {
      emptyPermissions[guildId] = createEmptyCombinedPermissions();
    });
    return emptyPermissions;
  }
}

/**
 * Helper function to get permissions for a single server using bulk endpoint
 * This can be useful for consistency or when you might need to extend to multiple servers later
 */
export async function fetchCombinedPermissionsBulk(
  userId: string,
  serverId: string,
  apiBaseUrl: string,
  apiBearerToken: string,
  extraHeaders?: Record<string, string>
): Promise<CombinedPermissions> {
  const bulkResult = await fetchBulkPermissions(userId, [serverId], apiBaseUrl, apiBearerToken, extraHeaders);
  return bulkResult[serverId] || createEmptyCombinedPermissions();
}

/**
 * Check if a user has a specific permission on a server
 */
export function hasPermission(
  permissions: CombinedPermissions,
  permissionType: keyof CombinedPermissions
): boolean {
  return Boolean(permissions[permissionType]);
}

/**
 * Get all permissions for a user on a server
 */
export function getAllPermissions(permissions: CombinedPermissions): CombinedPermissions {
  return permissions;
}

/**
 * Server-side permission enforcement helper
 * Redirects to nothing page if user lacks required permission
 */
export function enforcePermission(
  permissions: CombinedPermissions | null | undefined,
  requiredPermission: keyof CombinedPermissions,
  serverId: string,
  basePath: string = 'u'
) {
  // Guard against missing permissions (e.g. on direct load when parent data isn't ready)
  if (!permissions || !permissions[requiredPermission]) {
    // Redirect to nothing page when user has no access (new URL structure)
    redirect(302, `/${basePath}/${serverId}/nothing?permission=${requiredPermission}`);
  }
}

/**
 * Moderation overview, cases, reports, messages, etc.: requires combined-permissions
 * {@link CombinedPermissions.moderationPermissions.view} (view_role / manage paths on the API).
 */
export function enforceModerationView(
  permissions: CombinedPermissions | null | undefined,
  serverId: string,
  basePath: string = 'u',
  cookies?: { get: (name: string) => string | undefined },
  isOwner?: boolean
) {
  const ownerModeEnabled = cookies?.get('owner-mode-enabled') === 'true';
  if (ownerModeEnabled && isOwner) {
    return;
  }
  if (!permissions?.moderationPermissions?.view) {
    redirect(302, `/${basePath}/${serverId}/nothing?permission=moderationView`);
  }
}
