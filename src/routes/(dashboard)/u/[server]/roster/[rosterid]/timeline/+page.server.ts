import { redirect } from '@sveltejs/kit';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const load = async ({ params, locals, parent, cookies, fetch }: any) => {
  const session = await locals.getSession();

  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/roster/${params.rosterid}/timeline`)}`);
  }

  const parentData = await parent();
  if (!parentData.canViewRoster) {
    redirect(302, `/u/${params.server}/nothing?permission=rosters`);
  }

  try {
    const response = await apiFetch(
      fetch,
      `/rosters/${params.rosterid}/timeline`,
      session,
      { useV2: true },
      cookies
    );

    if (!response.ok) {
      throw new Error(`Failed to load roster timeline (${response.status})`);
    }

    const payload = await ApiResponseHandler.handleResponse<any>(response);
    return {
      ...parentData,
      rosterId: params.rosterid,
      timeline: payload,
      rosterMeta: payload?.roster ?? null
    };
  } catch (error) {
    return {
      ...parentData,
      rosterId: params.rosterid,
      timeline: { items: [], access: null, notesAccess: null },
      loadError: error instanceof Error ? error.message : 'Failed to load roster timeline'
    };
  }
};
