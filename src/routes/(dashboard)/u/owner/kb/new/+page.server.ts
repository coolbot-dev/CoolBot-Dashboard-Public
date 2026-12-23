import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** Owner KB new article uses the same editor at new/edit. */
export const load: PageServerLoad = async ({ url }) => {
	const query = url.search.toString();
	throw redirect(302, `/u/owner/kb/new/edit${query ? `?${query}` : ''}`);
};
