import { error, redirect } from '@sveltejs/kit';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

const MAX_ROSTERS = 10;

export const load = async ({ params, locals, parent, cookies, fetch, url }: any) => {
  const session = await locals.getSession();

  if (!session?.user?.id) {
    redirect(
      307,
      `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/roster/archive/attendance`)}`
    );
  }

  const parentData = await parent();
  if (!parentData.canCreateRoster && !parentData.canManageRoster) {
    redirect(302, `/u/${params.server}/nothing?permission=rosters`);
  }

  const rostersParam = url.searchParams.get('rosters') ?? url.searchParams.get('roster') ?? '';
  const rosterIds = rostersParam
    .split(',')
    .map((id: string) => id.trim())
    .filter(Boolean);

  if (rosterIds.length === 0) {
    throw error(400, 'Select at least one archived roster to compare.');
  }
  if (rosterIds.length > MAX_ROSTERS) {
    throw error(400, `You can compare at most ${MAX_ROSTERS} rosters at once.`);
  }

  const guildId = (parentData.server as any)?.object_id || params.server;
  const query = encodeURIComponent(rosterIds.join(','));

  try {
    const response = await apiFetch(
      fetch,
      `/guilds/${guildId}/rosters/archive/attendance-compare?rosters=${query}`,
      session,
      { useV2: true },
      cookies
    );

    if (!response.ok) {
      const text = await response.text();
      throw error(response.status, text || 'Failed to load attendance compare');
    }

    const compare = await ApiResponseHandler.handleResponse<any>(response);

    return {
      ...parentData,
      compare,
      rosterIds
    };
  } catch (e: any) {
    if (e?.status) throw e;
    throw error(500, e instanceof Error ? e.message : 'Failed to load attendance compare');
  }
};
