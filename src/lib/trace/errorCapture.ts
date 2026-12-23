import { appendTraceEvent } from './traceStore';
import type { ErrorTraceEvent } from './types';

function onError(event: ErrorEvent): void {
	const traceEvent: ErrorTraceEvent = {
		type: 'error',
		ts: Date.now(),
		message: event.message || String(event.error ?? 'Unknown error'),
		stack: event.error instanceof Error ? event.error.stack : undefined,
		source: event.filename ? `${event.filename}:${event.lineno}:${event.colno}` : undefined
	};
	appendTraceEvent(traceEvent);
}

function onUnhandledRejection(event: PromiseRejectionEvent): void {
	const reason = event.reason;
	const message =
		reason instanceof Error
			? `${reason.name}: ${reason.message}`
			: typeof reason === 'string'
				? reason
				: 'Unhandled promise rejection';

	const traceEvent: ErrorTraceEvent = {
		type: 'error',
		ts: Date.now(),
		message,
		stack: reason instanceof Error ? reason.stack : undefined,
		source: 'unhandledrejection'
	};
	appendTraceEvent(traceEvent);
}

export function startErrorCapture(): void {
	window.addEventListener('error', onError);
	window.addEventListener('unhandledrejection', onUnhandledRejection);
}

export function stopErrorCapture(): void {
	window.removeEventListener('error', onError);
	window.removeEventListener('unhandledrejection', onUnhandledRejection);
}
