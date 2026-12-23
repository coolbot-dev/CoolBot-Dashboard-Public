import { browser } from '$app/environment';
import { startConsoleCapture, stopConsoleCapture } from './consoleCapture';
import { startDomCapture, stopDomCapture } from './domCapture';
import { startErrorCapture, stopErrorCapture } from './errorCapture';
import { startNavigationCapture, stopNavigationCapture } from './navigationCapture';
import { recordPerformanceForRoute } from './performanceCapture';
import { hydrateFromSessionStorage, persistToSessionStorage } from './traceStore';

let started = false;
let beforeUnloadHandler: (() => void) | null = null;

export function startTraceCollectors(): void {
	if (!browser || started) return;
	started = true;

	hydrateFromSessionStorage();
	startConsoleCapture();
	startDomCapture();
	startErrorCapture();
	startNavigationCapture();
	recordPerformanceForRoute(window.location.pathname);

	beforeUnloadHandler = () => persistToSessionStorage();
	window.addEventListener('beforeunload', beforeUnloadHandler);
}

export function stopTraceCollectors(): void {
	if (!browser || !started) return;
	started = false;

	persistToSessionStorage();
	if (beforeUnloadHandler) {
		window.removeEventListener('beforeunload', beforeUnloadHandler);
		beforeUnloadHandler = null;
	}

	stopConsoleCapture();
	stopDomCapture();
	stopErrorCapture();
	stopNavigationCapture();
}
