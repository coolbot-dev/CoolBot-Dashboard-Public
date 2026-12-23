import type { PageServerLoad } from "./$types";
import { redirect } from "@sveltejs/kit";

export const load: PageServerLoad = async ({ params, url }) => {
  const query = url.searchParams.toString();
  const redirectPath = `/u/${params.server}/roster/new/edit${query ? `?${query}` : ""}`;
  redirect(307, redirectPath);
};
