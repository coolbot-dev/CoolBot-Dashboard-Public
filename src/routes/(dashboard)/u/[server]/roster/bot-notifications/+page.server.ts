import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** Bot notification channel moved to Server settings (/edit#bot-notifications). */
export const load: PageServerLoad = async ({ params }) => {
	redirect(302, `/u/${params.server}/edit#bot-notifications`);
};
