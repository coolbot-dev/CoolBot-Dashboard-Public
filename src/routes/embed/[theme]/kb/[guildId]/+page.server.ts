import { API_BASE_URL_V2 } from '$lib/server/apiClient';
import { getSiteConfig } from '$lib/config/siteConfig';

const API_BEARER_TOKEN = process.env.API_BEARER_TOKEN || '';

export async function load({ params, fetch, url }) {
	const guildId = params.guildId;
	if (!guildId) {
		return { guild: null, articles: [], error: 'Missing guild', guildId: '', meta: null };
	}
	const headers: Record<string, string> = {};
	if (API_BEARER_TOKEN) headers['Authorization'] = `Bearer ${API_BEARER_TOKEN}`;
	try {
		const [guildRes, listRes] = await Promise.all([
			fetch(`${API_BASE_URL_V2}/public/guilds/${guildId}`, { headers }),
			fetch(`${API_BASE_URL_V2}/public/guilds/${guildId}/kb`, { headers })
		]);

		if (!guildRes.ok) {
			return { guild: null, articles: [], error: 'Guild not found', guildId, meta: null };
		}
		const guildJson = await guildRes.json();
		const guild = guildJson?.data ?? guildJson;

		if (!listRes.ok) {
			return { guild, articles: [], error: 'Failed to load articles', guildId, meta: null };
		}
		const listJson = await listRes.json();
		const articles = listJson?.data ?? listJson;
		const site = getSiteConfig();
		const guildName = guild?.name ?? 'Server';
		const pageUrl = url.origin + url.pathname;
		const meta = {
			title: `${site.brandName} × ${guildName} Knowledge Base`,
			description: `Public knowledge base articles for ${guildName}.`,
			url: pageUrl,
			image: site.ogImageUrl,
			type: 'website' as const
		};
		return { guild, articles: Array.isArray(articles) ? articles : [], error: null, guildId, meta };
	} catch (e) {
		console.error('Embed KB list load error:', e);
		return { guild: null, articles: [], error: 'Failed to load', guildId, meta: null };
	}
}
