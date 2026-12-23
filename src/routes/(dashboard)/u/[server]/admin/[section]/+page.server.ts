import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { enforcePermission } from '$lib/permissions';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { administrationSections, type AdministrationPayload } from '$lib/admin/guildAdministration';

export const load: PageServerLoad = async ({ params, parent, locals, fetch, cookies }) => {
  const { permissions } = await parent();
  enforcePermission(permissions, 'manage', params.server);
  if (!administrationSections.has(params.section)) error(404, 'Administration page not found');
  const session = await locals.getSession();
  const response = await apiFetch(fetch, `/guilds/${params.server}/admin/${params.section}`, session, { useV2: true }, cookies);
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    error(response.status, payload?.error?.message ?? 'Unable to load guild administration');
  }
  const payload = await ApiResponseHandler.handleResponse<AdministrationPayload>(response);
  return { serverId: params.server, section: params.section, payload };
};
