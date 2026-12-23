import { API_BASE_URL_V2 } from '$lib/server/apiClient';
import { getSiteConfig } from '$lib/config/siteConfig';

const API_BEARER_TOKEN = process.env.API_BEARER_TOKEN || '';
const DESCRIPTION_MAX_LEN = 200;

function plainSnippet(html: string, maxLen: number): string {
	if (!html || typeof html !== 'string') return '';
	const text = html
		.replace(/<script\b[\s\S]*?<\/script>/gi, '')
		.replace(/<style\b[\s\S]*?<\/style>/gi, '')
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	if (text.length <= maxLen) return text;
	return text.slice(0, maxLen - 3) + '...';
}

export async function load({ params, fetch, url }) {
	const guildId = params.guildId;
	const slugOrId = params.slugOrId;
	if (!guildId || !slugOrId) {
		return { article: null, guild: null, error: 'Missing guild or article', meta: null };
	}
	const headers: Record<string, string> = {};
	if (API_BEARER_TOKEN) headers['Authorization'] = `Bearer ${API_BEARER_TOKEN}`;
	try {
		const [guildRes, articleRes] = await Promise.all([
			fetch(`${API_BASE_URL_V2}/public/guilds/${guildId}`, { headers }),
			fetch(`${API_BASE_URL_V2}/public/guilds/${guildId}/kb/${encodeURIComponent(slugOrId)}`, { headers })
		]);

		let guild = null;
		if (guildRes.ok) {
			const guildJson = await guildRes.json();
			guild = guildJson?.data ?? guildJson;
		}

		if (!articleRes.ok) {
			return { article: null, guild, error: 'Article not found', guildId, slugOrId, meta: null };
		}
		const articleJson = await articleRes.json();
		const article = articleJson?.data ?? articleJson;
		const pageUrl = url.origin + url.pathname;
		const title = article?.title ?? 'Article';
		const guildName = guild?.name ?? 'Knowledge Base';
		const description =
			article?.summary?.trim() ||
			plainSnippet(article?.content ?? '', DESCRIPTION_MAX_LEN) ||
			`${title} — ${guildName} Knowledge Base`;
		const site = getSiteConfig();
		const meta = {
			title: `${title} — ${guildName}`,
			description,
			url: pageUrl,
			image: site.ogImageUrl,
			type: 'article' as const,
			publishedTime: article?.createdAt ?? undefined,
			modifiedTime: article?.updatedAt ?? undefined
		};
		return { article, guild, error: null, guildId, slugOrId, meta };
	} catch (e) {
		console.error('Embed KB article load error:', e);
		return { article: null, guild: null, error: 'Failed to load', guildId, slugOrId, meta: null };
	}
}
