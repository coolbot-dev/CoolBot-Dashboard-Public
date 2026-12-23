import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({
	env: {}
}));

describe('getSiteConfig', () => {
	beforeEach(() => {
		vi.resetModules();
	});

	it('returns production defaults when env is unset', async () => {
		const { getSiteConfig } = await import('./siteConfig');
		const site = getSiteConfig();
		expect(site.siteUrl).toBe('https://coolbot.dev');
		expect(site.brandName).toBe('Cool Bot');
		expect(site.brandDomain).toBe('coolbot.dev');
		expect(site.ogImageUrl).toBe('https://coolbot.dev/coolbot.png');
		expect(site.rsiExtensionId).toBe('emjkmeknelneooaicpnmajjjmdlkpbbf');
		expect(site.rsiExtensionStoreUrl).toContain('emjkmeknelneooaicpnmajjjmdlkpbbf');
		expect(site.buildLabel).toBe('(OSS)');
	});
});
