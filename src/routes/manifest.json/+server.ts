import type { RequestHandler } from './$types';
import { getSiteConfig } from '$lib/config/siteConfig';

export const GET: RequestHandler = async () => {
	const site = getSiteConfig();
	const manifest = {
		name: `${site.brandName} Mobile Dashboard`,
		short_name: site.brandName.replace(/\s+/g, ''),
		description: `Mobile dashboard for ${site.brandName} — manage rosters, timelines, and more`,
		start_url: '/m/',
		display: 'standalone',
		background_color: '#1a1a1a',
		theme_color: '#ffcc4d',
		orientation: 'portrait-primary',
		scope: '/m/',
		categories: ['productivity', 'utilities'],
		icons: [{ src: '/icon.png', sizes: '256x256', type: 'image/png' }],
		shortcuts: [
			{
				name: 'Roster List',
				short_name: 'Rosters',
				description: 'View and manage rosters',
				url: '/m/',
				icons: [{ src: '/icon.png', sizes: '256x256', type: 'image/png' }]
			}
		]
	};

	return new Response(JSON.stringify(manifest), {
		headers: {
			'Content-Type': 'application/manifest+json',
			'Cache-Control': 'public, max-age=3600, s-maxage=3600'
		}
	});
};
