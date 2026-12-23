export type TraceEventType =
	| 'navigation'
	| 'click'
	| 'performance'
	| 'error'
	| 'console'
	| 'custom';

export interface TraceTargetDescriptor {
	tag: string;
	id?: string;
	testId?: string;
	label?: string;
	text?: string;
	href?: string;
}

export interface TraceEventBase {
	ts: number;
	type: TraceEventType;
}

export interface NavigationTraceEvent extends TraceEventBase {
	type: 'navigation';
	from: string;
	to: string;
	durationMs?: number;
}

export interface ClickTraceEvent extends TraceEventBase {
	type: 'click';
	target: TraceTargetDescriptor;
}

export interface PerformanceTraceEvent extends TraceEventBase {
	type: 'performance';
	route: string;
	domContentLoaded?: number;
	loadEventEnd?: number;
	duration?: number;
}

export interface ErrorTraceEvent extends TraceEventBase {
	type: 'error';
	message: string;
	stack?: string;
	source?: string;
}

export interface ConsoleTraceEvent extends TraceEventBase {
	type: 'console';
	level: string;
	message: string;
}

export interface CustomTraceEvent extends TraceEventBase {
	type: 'custom';
	name: string;
	data?: Record<string, unknown>;
}

export type TraceEvent =
	| NavigationTraceEvent
	| ClickTraceEvent
	| PerformanceTraceEvent
	| ErrorTraceEvent
	| ConsoleTraceEvent
	| CustomTraceEvent;

export interface TraceMeta {
	userAgent: string;
	viewport: { width: number; height: number };
	gitRef?: string;
	gitSha?: string;
	sessionStartedAt: number;
	exportedAt: number;
	url: string;
}

export interface ClientTraceSnapshot {
	events: TraceEvent[];
	meta: TraceMeta;
}
