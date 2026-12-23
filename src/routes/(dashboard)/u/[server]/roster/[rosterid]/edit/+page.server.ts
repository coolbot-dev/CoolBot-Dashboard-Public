import type { PageServerLoad } from "./$types";
import { redirect } from "@sveltejs/kit";
import { env } from "$env/dynamic/private";

export async function load({ params, locals, parent, url }: PageServerLoad) {
  const session = await locals.getSession();
  const isNewRoster = params.rosterid === "new";

  const sightengineGenaiEnabled = Boolean(
    env.SIGHTENGINE_API_USER?.trim() && env.SIGHTENGINE_API_SECRET?.trim()
  );
  
  if (!session?.user?.id) {
    const callbackUrl = `${url.pathname}${url.search}`;
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }

  // Get data from parent layout (includes server, permissions, etc.)
  const parentData = await parent();

  if (isNewRoster) {
    if (!parentData.canCreateRoster && !parentData.canManageRoster) {
      redirect(302, `/u/${params.server}/nothing?permission=rosters`);
    }

    return {
      ...parentData,
      rosterId: params.rosterid,
      sightengineGenaiEnabled
    };
  }

  // Fast path: managers are allowed directly without extra roster ownership lookup
  if (parentData.canManageRoster) {
    return {
      ...parentData,
      rosterId: params.rosterid,
      sightengineGenaiEnabled
    };
  }

  // Managers are allowed immediately. Non-managers may still be allowed at runtime
  // if they are the roster owner (validated in websocket/backend and client guard).
  if (!parentData.canManageRoster && !parentData.canViewRoster) {
    redirect(302, `/u/${params.server}/roster/list`);
  }

  return {
    ...parentData,
    rosterId: params.rosterid,
    sightengineGenaiEnabled
  };
}


