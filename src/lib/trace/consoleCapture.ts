import { appendTraceEvent } from './traceStore';
import type { ConsoleTraceEvent } from './types';

const MAX_MESSAGE_LEN = 1024;

type ConsoleLevel = 'log' | 'warn' | 'error' | 'debug' | 'info' | 'trace';

const originals: Partial<Record<ConsoleLevel, (...args: unknown[]) => void>> = {};

function safeStringifyArg(arg: unknown): string {
	if (arg === undefined) return 'undefined';
	if (arg === null) return 'null';
	if (typeof arg === 'string') return arg;
	if (arg instanceof Error) return `${arg.name}: ${arg.message}`;
	try {
		return JSON.stringify(arg);
	} catch {
		return String(arg);
	}
}

function formatConsoleMessage(args: unknown[]): string {
	const parts = args.map(safeStringifyArg);
	let msg = parts.join(' ');
	if (msg.length > MAX_MESSAGE_LEN) {
		msg = msg.slice(0, MAX_MESSAGE_LEN) + '…';
	}
	return msg;
}

function record(level: ConsoleLevel, args: unknown[]): void {
	const event: ConsoleTraceEvent = {
		type: 'console',
		ts: Date.now(),
		level,
		message: formatConsoleMessage(args)
	};
	appendTraceEvent(event);
}

export function startConsoleCapture(): void {
	const levels: ConsoleLevel[] = ['log', 'warn', 'error', 'debug', 'info', 'trace'];
	for (const level of levels) {
		const original = console[level]?.bind(console);
		if (!original) continue;
		originals[level] = original;
		console[level] = (...args: unknown[]) => {
			record(level, args);
			original(...args);
		};
	}
}

export function stopConsoleCapture(): void {
	for (const level of Object.keys(originals) as ConsoleLevel[]) {
		const original = originals[level];
		if (original) {
			console[level] = original as typeof console.log;
		}
	}
}
