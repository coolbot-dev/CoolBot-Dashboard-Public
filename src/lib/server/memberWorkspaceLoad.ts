import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import type { CombinedPermissions } from '$lib/permissions';
import type {
  MemberActivitySnapshot,
  MemberLifecycleSnapshot
} from '$lib/components/member/memberWorkspaceTypes';

export type MemberWorkspaceTabAvailability = {
  activity: boolean;
  lifecycle: boolean;
  moderation: boolean;
};

export type MemberWorkspacePayload = {
  serverId: string;
  userId: string;
  server: unknown;
  planSummary: unknown;
  planGating: unknown;
  tabAvailability: MemberWorkspaceTabAvailability;
  activityData: MemberActivitySnapshot | null;
  lifecycleData: MemberLifecycleSnapshot | null;
  lifecycleLoadError: string | null;
};

function canUseActivityTab(p: CombinedPermissions | null | undefined): boolean {
  return Boolean(p?.analytics && p?.analyticsEnabled);
}

function canUseLifecycleTab(p: CombinedPermissions | null | undefined): boolean {
  return Boolean(p?.lifecycle);
}

function canUseModerationTab(p: CombinedPermissions | null | undefined): boolean {
  return Boolean(p?.moderationPermissions?.view);
}

/** Server-only data for `/u/[server]/members/[userId]`. */
export async function loadMemberWorkspaceData(input: {
  fetch: typeof fetch;
  session: { user: { id: string } };
  cookies: { get: (name: string) => string | undefined };
  serverId: string;
  userId: string;
  server: unknown;
  permissions: CombinedPermissions | null | undefined;
  isOwner: boolean;
  planSummary: unknown;
  planGating: unknown;
}): Promise<MemberWorkspacePayload> {
  const {
    fetch,
    session,
    cookies,
    serverId,
    userId,
    server,
    permissions,
    planSummary,
    planGating
  } = input;

  const tabAvailability: MemberWorkspaceTabAvailability = {
    activity: canUseActivityTab(permissions),
    lifecycle: canUseLifecycleTab(permissions),
    moderation: canUseModerationTab(permissions)
  };

  let activityData: MemberActivitySnapshot | null = null;
  let lifecycleData: MemberLifecycleSnapshot | null = null;
  let lifecycleLoadError: string | null = null;

  if (tabAvailability.activity) {
    let userAnalytics = null;
    let analyticsError: string | null = null;
    try {
      const analyticsResponse = await apiFetch(
        fetch,
        `/analytics/users/${serverId}/${userId}`,
        session,
        { useV2: true },
        cookies
      );
      if (analyticsResponse.ok) {
        const raw = await analyticsResponse.json();
        userAnalytics = raw?.data ?? raw;
      } else {
        analyticsError = `Failed to load user analytics (${analyticsResponse.status})`;
      }
    } catch {
      analyticsError = 'Failed to load user analytics';
    }

    let userEvents = null;
    try {
      const eventsResponse = await apiFetch(
        fetch,
        `/analytics/users/${serverId}/${userId}/events`,
        session,
        { useV2: true },
        cookies
      );
      if (eventsResponse.ok) {
        const raw = await eventsResponse.json();
        const ev = raw?.data ?? raw;
        userEvents = ev && typeof ev === 'object' ? (ev as Record<string, any>) : null;
      }
    } catch {
      /* ignore */
    }

    let userSessions = null;
    try {
      const sessionsResponse = await apiFetch(
        fetch,
        `/analytics/users/${serverId}/${userId}/sessions`,
        session,
        { useV2: true },
        cookies
      );
      if (sessionsResponse.ok) {
        const raw = await sessionsResponse.json();
        const result = raw?.data ?? raw;
        const rawSessions = (result as any)?.sessions ?? result;
        userSessions = Array.isArray(rawSessions) ? (rawSessions as any[]) : null;
      }
    } catch {
      /* ignore */
    }

    let userProfile = null;
    try {
      const memberResponse = await fetch(`/api/bulk-members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId, memberIds: [userId] })
      });
      if (memberResponse.ok) {
        const memberData = await memberResponse.json();
        if (memberData?.data?.[userId]) {
          userProfile = memberData.data[userId];
        } else if (memberData?.data) {
          const members = Object.values(memberData.data) as unknown[];
          if (members.length > 0) userProfile = members[0];
        }
      }
    } catch {
      /* ignore */
    }

    let analyticsConfig = null;
    try {
      const configResponse = await apiFetch(
        fetch,
        `/analytics/config/${serverId}`,
        session,
        { useV2: true },
        cookies
      );
      if (configResponse.ok) {
        const raw = await configResponse.json();
        analyticsConfig = raw?.data ?? raw;
      }
    } catch {
      /* ignore */
    }

    activityData = {
      server,
      serverId,
      userId,
      userAnalytics:
        userAnalytics && typeof userAnalytics === 'object'
          ? (userAnalytics as Record<string, any>)
          : null,
      userEvents,
      userSessions,
      userProfile:
        userProfile && typeof userProfile === 'object'
          ? (userProfile as Record<string, any>)
          : null,
      analyticsConfig:
        analyticsConfig && typeof analyticsConfig === 'object'
          ? (analyticsConfig as Record<string, any>)
          : null,
      analyticsError,
      basePath: 'u'
    };
  }

  if (tabAvailability.lifecycle) {
    try {
      const lifecycleRes = await apiFetch(
        fetch,
        `/guilds/${serverId}/lifecycle/${userId}`,
        session,
        { useV2: true },
        cookies
      );
      if (lifecycleRes.ok) {
        const memberPayload = await ApiResponseHandler.handleResponse(lifecycleRes);
        const member = (memberPayload as any)?.member ?? memberPayload;
        const compareAuthorityEnabled = (memberPayload as any)?.compareAuthorityEnabled === true;

        let compareRow: unknown = null;
        if (compareAuthorityEnabled) {
          try {
            const listRes = await apiFetch(
              fetch,
              `/guilds/rsi-compare/reports?guild=${serverId}&user=${session.user.id}`,
              session,
              {},
              cookies
            );
            if (listRes.ok) {
              const listData = await ApiResponseHandler.handleResponse(listRes);
              const reports = (listData as any)?.data ?? listData ?? [];
              const firstReportId =
                Array.isArray(reports) && reports.length > 0
                  ? reports[0]?.reportId ?? reports[0]?.id
                  : null;
              if (firstReportId) {
                const reportRes = await apiFetch(
                  fetch,
                  `/guilds/rsi-compare/reports/${firstReportId}?guild=${serverId}&user=${session.user.id}`,
                  session,
                  {},
                  cookies
                );
                if (reportRes.ok) {
                  const reportData = await ApiResponseHandler.handleResponse(reportRes);
                  const report = (reportData as any)?.data ?? reportData;
                  const rows = report?.rows ?? [];
                  compareRow =
                    rows.find(
                      (r: any) => (r.discordUserId ?? r.discordId ?? r.id) === userId
                    ) ?? null;
                }
              }
            }
          } catch {
            compareRow = null;
          }
        }

        lifecycleData = {
          server,
          serverId,
          userId,
          memberPayload:
            memberPayload && typeof memberPayload === 'object'
              ? (memberPayload as Record<string, any>)
              : null,
          member: member && typeof member === 'object' ? (member as Record<string, any>) : null,
          compareRow:
            compareRow && typeof compareRow === 'object'
              ? (compareRow as Record<string, any>)
              : null,
          basePath: 'u',
          planSummary:
            planSummary && typeof planSummary === 'object'
              ? (planSummary as Record<string, any>)
              : null,
          planGating:
            planGating && typeof planGating === 'object'
              ? (planGating as Record<string, any>)
              : null
        };
      } else if (lifecycleRes.status === 404) {
        lifecycleLoadError = 'Member not found in lifecycle.';
      } else {
        lifecycleLoadError = `Failed to load lifecycle (${lifecycleRes.status})`;
      }
    } catch (e: unknown) {
      lifecycleLoadError = e instanceof Error ? e.message : 'Failed to load lifecycle';
    }
  }

  return {
    serverId,
    userId,
    server,
    planSummary,
    planGating,
    tabAvailability,
    activityData,
    lifecycleData,
    lifecycleLoadError
  };
}
