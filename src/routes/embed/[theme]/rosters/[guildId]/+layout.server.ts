import { getSiteConfig } from '$lib/config/siteConfig';

/**
 * Progressive loading: return immediately with minimal data for fast FCP.
 * Heavy roster cards are loaded client-side via /api/embed/rosters/[guildId].
 */
export async function load({ params, url }) {
	const guildId = params.guildId;
	if (!guildId) {
		return { guild: null, pageTitle: null, pageDescription: null, logoUrl: null, cards: null, error: 'Missing guild', guildId: '', meta: null };
	}
	const site = getSiteConfig();
	const pageUrl = url.origin + url.pathname;
	const meta = {
		title: `${site.brandName} Rosters`,
		description: 'Public roster showcase.',
		url: pageUrl,
		image: site.ogImageUrl,
		type: 'website' as const
	};
	return {
		guild: null,
		pageTitle: null,
		pageDescription: null,
		logoUrl: null,
		cards: null,
		error: null,
		guildId,
		meta
	};
}
