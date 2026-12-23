import type { PageServerLoad } from "./$types";
import { redirect } from "@sveltejs/kit";

export async function load({ params, locals, parent }: PageServerLoad) {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/roster/archive/${params.rosterid}`)}`);
  }

  // Get parent data (includes permissions)
  const parentData = await parent();
  
  // Redirect users without manage or create permissions
  if (!parentData.canManageRoster && !parentData.canCreateRoster) {
    redirect(302, `/u/${params.server}/nothing?permission=rosters`);
  }

  return {
    ...parentData,
    rosterId: params.rosterid
  };
}

