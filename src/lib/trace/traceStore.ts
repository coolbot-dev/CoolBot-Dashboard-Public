import type { TraceEvent } from './types';

export const WINDOW_MS = 5 * 60_000;
export const MAX_EVENTS = 500;
const SESSION_STORAGE_KEY = 'coolbot_dashboard_trace_v1';

const events: TraceEvent[] = [];
let sessionStartedAt = Date.now();

function prune(now = Date.now()) {
	const cutoff = now - WINDOW_MS;
	while (events.length > 0 && events[0].ts < cutoff) {
		events.shift();
	}
	while (events.length > MAX_EVENTS) {
		events.shift();
	}
}

export function appendTraceEvent(event: TraceEvent): void {
	prune(event.ts);
	events.push(event);
	prune();
}

export function getTraceEvents(): readonly TraceEvent[] {
	prune();
	return [...events];
}

export function getSessionStartedAt(): number {
	return sessionStartedAt;
}

export function hydrateFromSessionStorage(): void {
	if (typeof sessionStorage === 'undefined') return;
	try {
		const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
		if (!raw) return;
		const parsed = JSON.parse(raw) as {
			events?: TraceEvent[];
			sessionStartedAt?: number;
		};
		if (Array.isArray(parsed.events)) {
			events.length = 0;
			for (const e of parsed.events) {
				if (e && typeof e.ts === 'number' && typeof e.type === 'string') {
					events.push(e);
				}
			}
		}
		if (typeof parsed.sessionStartedAt === 'number') {
			sessionStartedAt = parsed.sessionStartedAt;
		}
		prune();
	} catch {
		// ignore corrupt session data
	}
}

export function persistToSessionStorage(): void {
	if (typeof sessionStorage === 'undefined') return;
	try {
		prune();
		sessionStorage.setItem(
			SESSION_STORAGE_KEY,
			JSON.stringify({ events, sessionStartedAt })
		);
	} catch {
		// quota or private mode
	}
}

/** @internal test helper */
export function resetTraceStoreForTests(): void {
	events.length = 0;
	sessionStartedAt = Date.now();
	if (typeof sessionStorage !== 'undefined') {
		sessionStorage.removeItem(SESSION_STORAGE_KEY);
	}
}
