import { redirect } from '@sveltejs/kit';
import type { LayoutLoad } from './$types';

const THEMES = ['light', 'dark', 'grey', 'classic', 'league'] as const;

export const load: LayoutLoad = ({ params, url }) => {
	const theme = (params.theme ?? '').toLowerCase();
	if (!THEMES.includes(theme as (typeof THEMES)[number])) {
		const rest = url.pathname.slice(`/embed/${params.theme}`.length) || '/kb';
		throw redirect(307, `/embed/light${rest}`);
	}
	return { theme: theme as (typeof THEMES)[number] };
};
