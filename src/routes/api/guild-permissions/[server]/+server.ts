import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { parseRosterShowcaseEnabledFromConfig } from '$lib/server/rosterFeatureFlags';
import { withVoiceAccess } from '$lib/server/voiceAccess';

/**
 * GET /api/guild-permissions/[server]
 * Returns permissions, rosterPermissions, pollPermissions, rosterShowcaseEnabled for the current user and guild.
 */
export const GET: RequestHandler = async ({ params, locals, cookies }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  const serverId = params.server;
  if (!serverId) {
    return json({ error: 'Server ID required' }, { status: 400 });
  }

  try {
    const contextRes = await apiFetch(
      fetch,
      `/guilds/${serverId}/context`,
      session,
      { useV2: true },
      cookies
    );

    if (!contextRes.ok) {
      return json({ error: 'Failed to fetch guild context' }, { status: contextRes.status });
    }

    const context = await ApiResponseHandler.handleResponse(contextRes);
    const data = (context as any)?.data ?? context ?? {};
    const permissions = await withVoiceAccess(fetch, session, serverId, data.permissions ?? null, data.config ?? null);
    const configRes = data.config ?? null;

    const rosterShowcaseEnabled = parseRosterShowcaseEnabledFromConfig(configRes);
    let rosterVotingEnabled =
      data.rosterVotingEnabled === true || data.rosterVotingEnabled === 'true';

    if (configRes?.features && Array.isArray(configRes.features)) {
      const rosterFeature = configRes.features.find(
        (f: any) => (f?.type ?? f?.name ?? '') === 'ROSTER' || (f?.type ?? f?.name ?? '') === 'Roster'
      );
      if (rosterFeature?.options) {
        const votingOpt = rosterFeature.options.find(
          (o: any) => (o?.name ?? o?.id ?? '') === 'roster_voting_enabled'
        );
        const vt = votingOpt?.values?.[0] === true || votingOpt?.values?.[0] === 'true';
        if (!rosterVotingEnabled) rosterVotingEnabled = vt;
      }
    }

    return json({
      guildId: serverId,
      permissions,
      rosterPermissions: {
        canCreate: permissions?.rosterPermissions?.create ?? false,
        canManage: permissions?.rosterPermissions?.manage ?? false,
        canView: permissions?.rosterPermissions?.view ?? false
      },
      pollPermissions: {
        canCreate: permissions?.pollPermissions?.create ?? false,
        canManage: permissions?.pollPermissions?.manage ?? false,
        canView: permissions?.pollPermissions?.view ?? false
      },
      rosterShowcaseEnabled,
      rosterVotingEnabled
    });
  } catch (err) {
    console.error('[api/guild-permissions]', err);
    return json({ error: 'Failed to fetch permissions' }, { status: 500 });
  }
};
