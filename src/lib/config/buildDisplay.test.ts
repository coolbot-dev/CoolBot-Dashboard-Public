import { describe, expect, it } from 'vitest';
import { formatApiVersion, formatBuildDisplay, normalizeBuildLabel } from './buildDisplay';

describe('buildDisplay', () => {
	it('normalizes bare labels to parentheses', () => {
		expect(normalizeBuildLabel('OSS')).toBe('(OSS)');
		expect(normalizeBuildLabel('(OSS)')).toBe('(OSS)');
	});

	it('appends build label to commit/version strings', () => {
		expect(formatBuildDisplay('abc1234', 'OSS')).toBe('abc1234 (OSS)');
		expect(formatBuildDisplay('v-2.60.28', '')).toBe('v-2.60.28');
	});

	it('prefers API versionDisplay over formatting version', () => {
		expect(formatApiVersion('v-2.60.28', 'v-2.60.28 (OSS)', '(OSS)')).toBe('v-2.60.28 (OSS)');
		expect(formatApiVersion('v-2.60.28', null, 'OSS')).toBe('v-2.60.28 (OSS)');
	});
});
