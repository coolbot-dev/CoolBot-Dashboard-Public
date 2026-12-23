import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params }) => {
	throw redirect(
		307,
		`/embed/light/kb/${params.guildId}/${encodeURIComponent(params.slugOrId)}`
	);
};
