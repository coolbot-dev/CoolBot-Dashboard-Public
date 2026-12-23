import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { AI_DISABLED_MESSAGE, getGuildAiAvailability } from '$lib/server/aiKillSwitch';

export const ssr = false;

export const load: PageServerLoad = async ({ params, locals, parent, cookies, fetch }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }

  const serverId = params.server;

  if (!serverId) {
    throw error(400, 'Server ID is required');
  }

  // Get server data, permissions, and owner info from parent layout
  const { server, serverError, permissions } = await parent();

  // Enforce permission: user must have manage permission
  enforcePermission(permissions, 'manage', serverId);

  return {
    server,
    serverId,
    serverError: server ? null : 'Failed to load server data',
    aiGloballyDisabled: (await getGuildAiAvailability(fetch, params.server, session)).disabled,
    aiDisabledReason: AI_DISABLED_MESSAGE
  };
};


