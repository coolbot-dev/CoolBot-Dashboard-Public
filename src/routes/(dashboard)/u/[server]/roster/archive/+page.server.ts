import type { PageServerLoad } from "./$types";
import { redirect } from "@sveltejs/kit";
import { apiFetch } from "$lib/server/apiClient";
import { ApiResponseHandler } from "$lib/apiResponseHandler";

export const load: PageServerLoad = async ({ params, locals, parent, cookies, fetch }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/roster/archive`)}`);
  }

  const parentData = await parent();

  if (!parentData.canCreateRoster && !parentData.canManageRoster) {
    redirect(302, `/u/${params.server}/nothing?permission=rosters`);
  }

  const guildId = (parentData.server as any)?.object_id || params.server;
  let timelineLabels: { labels: string[]; rosterLabels: Record<string, string[]> } = {
    labels: [],
    rosterLabels: {}
  };

  try {
    const response = await apiFetch(
      fetch,
      `/guilds/${guildId}/rosters/timeline-labels`,
      session,
      { useV2: true },
      cookies
    );
    if (response.ok) {
      timelineLabels = await ApiResponseHandler.handleResponse(response);
    }
  } catch {
    /* optional */
  }

  return {
    ...parentData,
    timelineLabels
  };
};
