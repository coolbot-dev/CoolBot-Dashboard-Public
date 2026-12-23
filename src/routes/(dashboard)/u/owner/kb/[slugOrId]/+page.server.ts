import { redirect, error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** Owner KB view/edit is at [slugOrId]/edit; redirect so old links work. */
export const load: PageServerLoad = async ({ params, url }) => {
	const slugOrId = params.slugOrId;
	if (!slugOrId) throw error(400, 'Missing slug or id');
	const query = url.search.toString();
	throw redirect(302, `/u/owner/kb/${encodeURIComponent(slugOrId)}/edit${query ? `?${query}` : ''}`);
};
