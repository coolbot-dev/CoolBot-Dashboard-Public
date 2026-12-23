import { env } from '$env/dynamic/private';
import {
	DEFAULT_BRAND_NAME,
	DEFAULT_BUILD_LABEL,
	DEFAULT_DISCORD_BOT_ID,
	DEFAULT_DONATE_URL,
	DEFAULT_PREVIEW_SITE_URL,
	DEFAULT_RSI_EXTENSION_ID,
	DEFAULT_SITE_URL,
	OG_IMAGE_PATH,
	rsiExtensionStoreUrl
} from '$lib/config/brandConstants';
import { normalizeBuildLabel } from '$lib/config/buildDisplay';

function trimOrNull(value: string | undefined): string | null {
	if (typeof value !== 'string') {
		return null;
	}
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

export interface SiteConfig {
	siteUrl: string;
	brandName: string;
	brandDomain: string;
	ogImageUrl: string;
	previewSiteUrl: string;
	rsiExtensionId: string;
	rsiExtensionStoreUrl: string;
	buildLabel: string;
	discordBotId: string;
	donateUrl: string;
}

function hostFromUrl(url: string): string {
	try {
		return new URL(url).host;
	} catch {
		return url.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
	}
}

export function getSiteConfig(): SiteConfig {
	const siteUrl = (trimOrNull(env.PUBLIC_SITE_URL) ?? DEFAULT_SITE_URL).replace(/\/+$/, '');
	const brandName = trimOrNull(env.PUBLIC_BRAND_NAME) ?? DEFAULT_BRAND_NAME;
	const brandDomain = trimOrNull(env.PUBLIC_BRAND_DOMAIN) ?? hostFromUrl(siteUrl);
	const previewSiteUrl = (trimOrNull(env.PUBLIC_PREVIEW_SITE_URL) ?? DEFAULT_PREVIEW_SITE_URL).replace(
		/\/+$/,
		''
	);
	const rsiExtensionId = trimOrNull(env.PUBLIC_RSI_EXTENSION_ID) ?? DEFAULT_RSI_EXTENSION_ID;
	const buildLabel =
		env.PUBLIC_BUILD_LABEL !== undefined
			? normalizeBuildLabel(trimOrNull(env.PUBLIC_BUILD_LABEL) ?? '')
			: normalizeBuildLabel(DEFAULT_BUILD_LABEL);
	const discordBotId = trimOrNull(env.PUBLIC_DISCORD_BOT_ID) ?? DEFAULT_DISCORD_BOT_ID;
	const donateUrl = trimOrNull(env.PUBLIC_DONATE_URL) ?? DEFAULT_DONATE_URL;

	return {
		siteUrl,
		brandName,
		brandDomain,
		ogImageUrl: `${siteUrl}${OG_IMAGE_PATH}`,
		previewSiteUrl,
		rsiExtensionId,
		rsiExtensionStoreUrl: rsiExtensionStoreUrl(rsiExtensionId),
		buildLabel,
		discordBotId,
		donateUrl
	};
}
