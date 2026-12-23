import { afterNavigate } from '$app/navigation';
import { get } from 'svelte/store';
import { page } from '$app/stores';
import { appendTraceEvent } from './traceStore';
import { recordPerformanceForRoute } from './performanceCapture';
import type { NavigationTraceEvent } from './types';

let lastPath = '';
let lastNavAt = Date.now();
let unsubscribe: (() => void) | null = null;

function recordNavigation(to: string, from: string): void {
	const now = Date.now();
	const event: NavigationTraceEvent = {
		type: 'navigation',
		ts: now,
		from,
		to,
		durationMs: from ? now - lastNavAt : undefined
	};
	appendTraceEvent(event);
	lastPath = to;
	lastNavAt = now;
}

export function startNavigationCapture(): void {
	if (typeof window === 'undefined') return;
	const initial = get(page);
	lastPath = initial.url.pathname + initial.url.search;
	recordNavigation(lastPath, '');

	unsubscribe = afterNavigate((nav) => {
		const to = nav.to?.url.pathname + (nav.to?.url.search ?? '') ?? lastPath;
		const from = nav.from?.url.pathname + (nav.from?.url.search ?? '') ?? lastPath;
		recordNavigation(to, from);
		requestAnimationFrame(() => recordPerformanceForRoute(to));
	});
}

export function stopNavigationCapture(): void {
	unsubscribe?.();
	unsubscribe = null;
}
