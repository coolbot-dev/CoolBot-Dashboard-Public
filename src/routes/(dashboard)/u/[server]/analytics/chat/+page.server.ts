import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** Analytics chat is now a floating widget on the overview page. Redirect to overview. */
export const load: PageServerLoad = async ({ params }) => {
  redirect(302, `/u/${params.server}/analytics`);
};
