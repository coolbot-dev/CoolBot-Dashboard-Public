import type { RequestHandler } from './$types';
import { getSiteConfig } from '$lib/config/siteConfig';

export const GET: RequestHandler = async () => {
	const siteUrl = getSiteConfig().siteUrl;
	const body = `# robots.txt
User-agent: *
Allow: /
Disallow: /u/
Disallow: /o/
Disallow: /api/
Disallow: /auth/

Allow: /commands
Allow: /privacy
Allow: /terms

Sitemap: ${siteUrl}/sitemap.xml

User-agent: AhrefsBot
Crawl-delay: 10

User-agent: SemrushBot
Crawl-delay: 10

User-agent: DotBot
Crawl-delay: 10
`;

	return new Response(body, {
		headers: {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'public, max-age=3600, s-maxage=3600'
		}
	});
};
