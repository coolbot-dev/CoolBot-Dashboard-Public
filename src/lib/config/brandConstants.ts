export const DEFAULT_SITE_URL = 'https://coolbot.dev';
export const DEFAULT_BRAND_NAME = 'Cool Bot';
export const DEFAULT_RSI_EXTENSION_ID = 'emjkmeknelneooaicpnmajjjmdlkpbbf';
export const DEFAULT_PREVIEW_SITE_URL = 'https://preview.coolbot.dev';
export const DEFAULT_BUILD_LABEL = 'OSS';
export const DEFAULT_DISCORD_BOT_ID = '967568509573947472';
export const DEFAULT_DONATE_URL = 'https://donate.stripe.com/4gMaEX0vIbFG0AxaOTa7C00';
export const OG_IMAGE_PATH = '/coolbot.png';

export function rsiExtensionStoreUrl(extensionId = DEFAULT_RSI_EXTENSION_ID): string {
	return `https://chromewebstore.google.com/detail/coolbot-rsi-scraper/${extensionId}`;
}
