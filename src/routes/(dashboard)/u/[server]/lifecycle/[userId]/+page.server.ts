import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { enforcePermission } from '$lib/permissions.js';
import { ApiResponseHandler } from '$lib/apiResponseHandler.js';
import { apiFetch } from '$lib/server/apiClient.js';

export const load: PageServerLoad = async ({ params, locals, parent, fetch, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }

  const { server, permissions } = await parent();
  enforcePermission(permissions, 'lifecycle', params.server);

  const serverId = params.server;
  const userId = params.userId;
  if (!serverId || !userId) {
    throw error(400, 'Missing server or user');
  }

  try {
    const lifecycleRes = await apiFetch(
      fetch,
      `/guilds/${serverId}/lifecycle/${userId}`,
      session,
      { useV2: true },
      cookies
    );
    if (!lifecycleRes.ok) {
      if (lifecycleRes.status === 404) throw error(404, 'Member not found');
      const err = await lifecycleRes.json().catch(() => ({}));
      throw error(lifecycleRes.status, (err as any)?.message ?? 'Failed to load member');
    }
    const memberPayload = await ApiResponseHandler.handleResponse(lifecycleRes);
    const member = (memberPayload as any)?.member ?? memberPayload;
    const compareAuthorityEnabled = (memberPayload as any)?.compareAuthorityEnabled === true;

    let compareRow: any = null;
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
          const firstReportId = Array.isArray(reports) && reports.length > 0 ? reports[0]?.reportId ?? reports[0]?.id : null;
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
              compareRow = rows.find(
                (r: any) =>
                  (r.discordUserId ?? r.discordId ?? r.id) === userId
              ) ?? null;
            }
          }
        }
      } catch {
        compareRow = null;
      }
    }

    return {
      server,
      serverId,
      userId,
      memberPayload,
      member,
      compareRow,
      basePath: 'u'
    };
  } catch (e: any) {
    if (e?.status) throw e;
    throw error(500, e?.message ?? 'Failed to load member');
  }
};
