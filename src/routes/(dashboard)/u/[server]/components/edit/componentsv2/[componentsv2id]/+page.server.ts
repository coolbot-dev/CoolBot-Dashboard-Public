import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
  // Redirect to the query param version for consistency
  throw redirect(302, `/u/${params.server}/components/edit/componentsv2?id=${params.componentsv2id}`);
};

