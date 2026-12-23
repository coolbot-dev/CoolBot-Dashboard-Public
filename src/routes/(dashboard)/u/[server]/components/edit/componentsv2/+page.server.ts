import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const load: PageServerLoad = async ({ params, url, locals, parent, cookies, fetch }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }

  const serverId = params.server;
  const componentsV2Id = url.searchParams.get('id') || params.componentsv2id || null;
  const isCreate = url.searchParams.get('create') === 'true' || !componentsV2Id;

  // Get permissions and owner info from parent layout
  const { permissions } = await parent();

  // Enforce permission: user must have manage permission
  enforcePermission(permissions, 'manage', serverId);

  // Fetch roles for action row configuration
  let roles: any[] = [];
  try {
    const rolesResponse = await apiFetch(
      fetch,
      `/guilds/roles?guild=${serverId}&user=${session.user.id}`,
      session,
      { method: 'POST' },
      cookies
    );
    
    if (rolesResponse.ok) {
      const rolesData = await ApiResponseHandler.handleResponse(rolesResponse);
      roles = ((rolesData as any)?.data || rolesData).members || [];
    }
  } catch (err) {
    console.error('Failed to fetch roles:', err);
  }

  return {
    serverId,
    componentsV2Id: componentsV2Id || null,
    isCreate,
    roles
  };
};

