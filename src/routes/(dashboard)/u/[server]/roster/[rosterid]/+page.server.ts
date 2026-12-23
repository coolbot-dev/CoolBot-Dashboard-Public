import type { PageServerLoad } from "./$types";
import { redirect } from "@sveltejs/kit";

export async function load({ params, locals, parent }: PageServerLoad) {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    throw new Error("Unauthorized");
  }

  // Get data from parent layout (includes server, permissions, etc.)
  const parentData = await parent();

  // Enforce permission: user must have view roster permission
  if (!parentData.canViewRoster) {
    redirect(302, `/u/${params.server}/nothing?permission=rosters`);
  }

  return {
    ...parentData,
    rosterId: params.rosterid
  };
}

