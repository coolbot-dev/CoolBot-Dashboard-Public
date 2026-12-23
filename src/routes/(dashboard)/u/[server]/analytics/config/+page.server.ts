import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/analytics/config`)}`);
  }

  const serverId = params.server;

  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  // Get server, permissions, and owner info from parent layout
  const { server, permissions } = await parent();

  // Enforce analytics access
  enforcePermission(permissions, 'analytics', serverId);
  enforcePermission(permissions, 'manage', serverId);

  // Fetch analytics config
  let config = null;
  let configError = null;
  
  try {
    const configResponse = await apiFetch(
      fetch,
      `/analytics/config/${serverId}`,
      session,
      { useV2: true },
      cookies
    );

    if (configResponse.ok) {
      const data = await configResponse.json();
      config = data?.data || data;
    } else {
      configError = `Failed to load config (${configResponse.status})`;
    }
  } catch (err) {
    console.error('Failed to load analytics config:', err);
    configError = 'Failed to load analytics config';
  }

  return {
    server,
    serverId,
    config,
    configError,
    basePath: 'u'
  };
};

