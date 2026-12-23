import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const load: PageServerLoad = async ({ params, locals, parent, cookies, fetch }) => {
  const session = await locals.getSession();

  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/safety`)}`);
  }

  const { server, permissions } = await parent();
  enforcePermission(permissions, 'manage', params.server);

  try {
    const response = await apiFetch(
      fetch,
      `/guilds/${params.server}/safety-report`,
      session,
      { useV2: true },
      cookies
    );

    if (!response.ok) {
      throw error(response.status, `Failed to load safety report (${response.status})`);
    }

    const report = await ApiResponseHandler.handleResponse(response);

    return {
      server,
      permissions,
      serverId: params.server,
      report,
      basePath: 'u'
    };
  } catch (err) {
    return {
      server,
      permissions,
      serverId: params.server,
      report: null,
      basePath: 'u',
      loadError: err instanceof Error ? err.message : 'Failed to load safety report'
    };
  }
};
