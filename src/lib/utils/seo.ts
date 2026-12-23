/**
 * SEO utility functions for generating meta tags and structured data
 */

import type { SiteConfig } from '$lib/config/siteConfig';

export interface SEOData {
  title?: string;
  description?: string;
  keywords?: string;
  image?: string;
  url?: string;
  type?: 'website' | 'article' | 'profile';
  author?: string;
  publishedTime?: string;
  modifiedTime?: string;
}

const DEFAULT_DESCRIPTION =
	'Cool Bot is a powerful Discord bot for managing rosters, tracking member activity, analytics, and streamlining guild operations.';

export function defaultDescription(brandName: string): string {
	return `${brandName} is a powerful Discord bot for managing rosters, tracking member activity, analytics, and streamlining guild operations.`;
}

/**
 * Generate comprehensive meta tags for a page
 */
export function generateMetaTags(site: SiteConfig, data: SEOData = {}): string {
	const {
		title = `${site.brandName} - Advanced Discord Bot for Guild Management`,
		description = defaultDescription(site.brandName),
		keywords = 'discord bot, roster management, guild management, activity tracking, discord analytics',
		image = site.ogImageUrl,
		url = site.siteUrl,
		type = 'website',
		author = site.brandName
	} = data;

	return `
    <!-- Primary Meta Tags -->
    <title>${escapeHtml(title)}</title>
    <meta name="title" content="${escapeHtml(title)}" />
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="keywords" content="${escapeHtml(keywords)}" />
    <meta name="author" content="${escapeHtml(author)}" />
    
    <!-- Canonical URL -->
    <link rel="canonical" href="${escapeHtml(url)}" />
    
    <!-- Open Graph / Facebook -->
    <meta property="og:type" content="${type}" />
    <meta property="og:url" content="${escapeHtml(url)}" />
    <meta property="og:site_name" content="${escapeHtml(site.brandName)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${escapeHtml(image)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:locale" content="en_US" />
    ${data.publishedTime ? `<meta property="article:published_time" content="${data.publishedTime}" />` : ''}
    ${data.modifiedTime ? `<meta property="article:modified_time" content="${data.modifiedTime}" />` : ''}
    ${data.author ? `<meta property="article:author" content="${escapeHtml(data.author)}" />` : ''}
  `.trim();
}

/**
 * Generate JSON-LD structured data for SoftwareApplication
 */
export function generateSoftwareApplicationSchema(site: SiteConfig, data: SEOData = {}): object {
	const {
		title = `${site.brandName} - Advanced Discord Bot`,
		description = defaultDescription(site.brandName),
		url = site.siteUrl,
		image = site.ogImageUrl
	} = data;

	return {
		'@context': 'https://schema.org',
		'@type': 'SoftwareApplication',
		name: title.replace(` - ${site.brandName}`, '').replace(site.brandName, site.brandName),
		applicationCategory: 'Discord Bot',
		operatingSystem: 'Discord',
		offers: {
			'@type': 'Offer',
			price: '0',
			priceCurrency: 'USD'
		},
		aggregateRating: {
			'@type': 'AggregateRating',
			ratingValue: '4.8',
			ratingCount: '1000+'
		},
		description,
		url,
		logo: image,
		featureList: [
			'Roster Management',
			'Activity Tracking',
			'Analytics Dashboard',
			'Member Statistics',
			'Event Management',
			'Automation Tools'
		]
	};
}

/**
 * Generate JSON-LD structured data for Organization
 */
export function generateOrganizationSchema(site: SiteConfig): object {
	return {
		'@context': 'https://schema.org',
		'@type': 'Organization',
		name: site.brandName,
		url: site.siteUrl,
		logo: site.ogImageUrl,
		sameAs: []
	};
}

/**
 * Generate JSON-LD structured data for BreadcrumbList
 */
export function generateBreadcrumbSchema(items: Array<{ name: string; url: string }>): object {
	return {
		'@context': 'https://schema.org',
		'@type': 'BreadcrumbList',
		itemListElement: items.map((item, index) => ({
			'@type': 'ListItem',
			position: index + 1,
			name: item.name,
			item: item.url
		}))
	};
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text: string): string {
	const map: Record<string, string> = {
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
		'"': '&quot;',
		"'": '&#039;'
	};
	return text.replace(/[&<>"']/g, (m) => map[m]);
}
