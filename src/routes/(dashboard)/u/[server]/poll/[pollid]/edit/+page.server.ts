import type { PageServerLoad } from "./$types";
import { redirect } from "@sveltejs/kit";

export async function load({ params, parent }) {
  const parentData = await parent();

  if (!parentData.canViewPoll) {
    redirect(302, `/u/${params.server}/nothing?permission=polls`);
  }

  return {
    ...parentData,
    pollId: params.pollid
  };
}
