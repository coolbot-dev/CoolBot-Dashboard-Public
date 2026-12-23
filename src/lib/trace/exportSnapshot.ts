import { browser } from '$app/environment';
import { getTraceEvents, getSessionStartedAt } from './traceStore';
import type { ClientTraceSnapshot, TraceMeta } from './types';

let metaOverrides: Partial<Pick<TraceMeta, 'gitRef' | 'gitSha'>> = {};

export function setTraceMetaOverrides(overrides: Partial<Pick<TraceMeta, 'gitRef' | 'gitSha'>>): void {
	metaOverrides = overrides;
}

export function exportSnapshot(): ClientTraceSnapshot {
	const now = Date.now();
	const meta: TraceMeta = {
		userAgent: browser ? navigator.userAgent : '',
		viewport: browser
			? { width: window.innerWidth, height: window.innerHeight }
			: { width: 0, height: 0 },
		gitRef: metaOverrides.gitRef,
		gitSha: metaOverrides.gitSha,
		sessionStartedAt: getSessionStartedAt(),
		exportedAt: now,
		url: browser ? window.location.href : ''
	};

	return {
		events: [...getTraceEvents()],
		meta
	};
}
