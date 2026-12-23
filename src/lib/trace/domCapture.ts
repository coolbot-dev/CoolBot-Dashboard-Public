import { appendTraceEvent } from './traceStore';
import type { ClickTraceEvent, TraceTargetDescriptor } from './types';

const DEBOUNCE_MS = 300;
const MAX_TEXT_LEN = 80;

let lastClickKey = '';
let lastClickAt = 0;

function truncate(s: string, max: number): string {
	if (s.length <= max) return s;
	return s.slice(0, max) + '…';
}

function isSensitiveInput(el: Element): boolean {
	if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return false;
	const type = el.type?.toLowerCase() ?? '';
	if (type === 'password') return true;
	const ac = el.autocomplete?.toLowerCase() ?? '';
	if (ac.startsWith('cc-')) return true;
	return false;
}

function describeTarget(el: Element | null): TraceTargetDescriptor | null {
	if (!el || !(el instanceof Element)) return null;
	if (isSensitiveInput(el)) {
		return { tag: el.tagName.toLowerCase(), id: el.id || undefined, label: '[redacted input]' };
	}

	const tag = el.tagName.toLowerCase();
	const desc: TraceTargetDescriptor = { tag };

	if (el.id) desc.id = el.id;
	const testId = el.getAttribute('data-testid');
	if (testId) desc.testId = testId;
	const aria = el.getAttribute('aria-label');
	if (aria) desc.label = truncate(aria, MAX_TEXT_LEN);

	if (el instanceof HTMLAnchorElement && el.href) {
		desc.href = el.href;
	}

	if (!desc.label && !isSensitiveInput(el)) {
		const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
		if (text) desc.text = truncate(text, MAX_TEXT_LEN);
	}

	return desc;
}

function onClick(event: MouseEvent): void {
	const target = describeTarget(event.target instanceof Element ? event.target : null);
	if (!target) return;

	const key = `${target.tag}:${target.id ?? ''}:${target.testId ?? ''}:${target.href ?? ''}`;
	const now = Date.now();
	if (key === lastClickKey && now - lastClickAt < DEBOUNCE_MS) return;
	lastClickKey = key;
	lastClickAt = now;

	const clickEvent: ClickTraceEvent = {
		type: 'click',
		ts: now,
		target
	};
	appendTraceEvent(clickEvent);
}

export function startDomCapture(): void {
	document.addEventListener('click', onClick, true);
}

export function stopDomCapture(): void {
	document.removeEventListener('click', onClick, true);
}
