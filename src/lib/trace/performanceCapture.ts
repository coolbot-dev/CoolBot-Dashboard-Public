import { appendTraceEvent } from './traceStore';
import type { PerformanceTraceEvent } from './types';

export function recordPerformanceForRoute(route: string): void {
	if (typeof window === 'undefined' || !window.performance) return;

	const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
	const event: PerformanceTraceEvent = {
		type: 'performance',
		ts: Date.now(),
		route,
		domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : undefined,
		loadEventEnd: nav ? Math.round(nav.loadEventEnd) : undefined,
		duration: nav ? Math.round(nav.duration) : undefined
	};
	appendTraceEvent(event);
}
