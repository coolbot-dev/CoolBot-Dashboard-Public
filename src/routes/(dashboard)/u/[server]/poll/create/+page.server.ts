import type { PageServerLoad } from "./$types";
import { redirect } from "@sveltejs/kit";

export const load: PageServerLoad = async ({ params, parent }) => {
  const { canCreatePoll, canManagePoll } = await parent();

  if (!canCreatePoll && !canManagePoll) {
    redirect(302, `/u/${params.server}/nothing?permission=polls`);
  }

  return {};
};
