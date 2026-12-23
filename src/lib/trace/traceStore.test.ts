import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	appendTraceEvent,
	getTraceEvents,
	resetTraceStoreForTests,
	WINDOW_MS,
	MAX_EVENTS
} from './traceStore';
import type { ClickTraceEvent } from './types';

function clickEvent(ts: number): ClickTraceEvent {
	return {
		type: 'click',
		ts,
		target: { tag: 'button', id: 'submit' }
	};
}

describe('traceStore', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		resetTraceStoreForTests();
	});

	afterEach(() => {
		vi.useRealTimers();
		resetTraceStoreForTests();
	});

	it('prunes events older than the rolling window', () => {
		const now = Date.now();
		appendTraceEvent(clickEvent(now - WINDOW_MS - 1));
		appendTraceEvent(clickEvent(now - 1000));
		appendTraceEvent(clickEvent(now));

		const events = getTraceEvents();
		expect(events).toHaveLength(2);
		expect(events[0].ts).toBe(now - 1000);
		expect(events[1].ts).toBe(now);
	});

	it('caps the number of stored events', () => {
		const now = Date.now();
		for (let i = 0; i < MAX_EVENTS + 50; i++) {
			appendTraceEvent(clickEvent(now - (MAX_EVENTS + 50 - i)));
		}
		expect(getTraceEvents().length).toBeLessThanOrEqual(MAX_EVENTS);
	});

	it('returns events in chronological order', () => {
		const now = Date.now();
		appendTraceEvent(clickEvent(now - 2000));
		appendTraceEvent(clickEvent(now - 1000));
		appendTraceEvent(clickEvent(now));
		const ts = getTraceEvents().map((e) => e.ts);
		expect(ts).toEqual([now - 2000, now - 1000, now]);
	});
});
