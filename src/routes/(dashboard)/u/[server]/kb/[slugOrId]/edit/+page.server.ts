import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const load: PageServerLoad = async ({ params, parent, url, cookies, fetch }) => {
  const parentData = await parent();
  const serverId = params.server;
  const slugOrId = params.slugOrId;
  const permissions = parentData.permissions as Record<string, boolean> | null;
  const session = parentData.session as { user?: { id?: string } } | null;

  enforcePermission(permissions ?? undefined, 'guildKb', serverId);

  const isCreate = slugOrId === 'new';
  const titleFromQuery = url.searchParams.get('title') ?? undefined;

  let currentUserDiscordId: string | null = null;
  if (session?.user?.id && permissions?.guildKbEdit) {
    try {
      const res = await apiFetch(fetch, '/convert_id', session, {}, cookies);
      if (res.ok) {
        const result = await ApiResponseHandler.handleResponse(res);
        currentUserDiscordId = (typeof result === 'string' ? result : String(result)).trim() || null;
      }
    } catch {
      // ignore
    }
  }

  return {
    serverId,
    slugOrId,
    isCreate,
    titleFromQuery,
    canEdit: permissions?.guildKbEdit ?? false,
    apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:8080',
    currentUserDiscordId,
  };
};
