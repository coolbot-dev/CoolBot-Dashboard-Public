import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** Redirect to main vote page (configure mode is now a toggle there). */
export const load: PageServerLoad = async ({ params }) => {
  const serverId = params.server ?? '';
  throw redirect(302, `/u/${serverId}/roster/vote`);
};
