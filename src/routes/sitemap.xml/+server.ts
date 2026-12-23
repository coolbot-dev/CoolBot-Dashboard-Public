import type { RequestHandler } from './$types';
import { getSiteConfig } from '$lib/config/siteConfig';

const staticPages = [
  { url: '', changefreq: 'daily', priority: '1.0' },
  { url: '/commands', changefreq: 'weekly', priority: '0.8' },
  { url: '/privacy', changefreq: 'monthly', priority: '0.3' },
  { url: '/terms', changefreq: 'monthly', priority: '0.3' },
];

export const GET: RequestHandler = async () => {
  const SITE_URL = getSiteConfig().siteUrl;
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9
        http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">
${staticPages
  .map(
    (page) => `  <url>
    <loc>${SITE_URL}${page.url}</loc>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  return new Response(sitemap, {
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
};






