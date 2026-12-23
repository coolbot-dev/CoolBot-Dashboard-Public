export const REALTIME_REFRESH_EVENT = 'dashboard:realtime-refresh';

export type RealtimeRefreshTopic =
	| 'workflow'
	| 'variable'
	| 'apikey'
	| 'componentsv2'
	| 'todo'
	| 'analytics_config';

export interface RealtimeRefreshDetail {
	topic: RealtimeRefreshTopic;
	guildId?: string;
	entityId?: string;
	action?: string;
	updatedAt: number;
}

export function emitRealtimeRefresh(detail: Omit<RealtimeRefreshDetail, 'updatedAt'>): void {
	if (typeof window === 'undefined') return;

	window.dispatchEvent(
		new CustomEvent<RealtimeRefreshDetail>(REALTIME_REFRESH_EVENT, {
			detail: {
				...detail,
				updatedAt: Date.now()
			}
		})
	);
}

export function onRealtimeRefresh(
	handler: (detail: RealtimeRefreshDetail) => void
): () => void {
	if (typeof window === 'undefined') {
		return () => {};
	}

	const listener = (event: Event) => {
		const customEvent = event as CustomEvent<RealtimeRefreshDetail>;
		if (customEvent.detail) {
			handler(customEvent.detail);
		}
	};

	window.addEventListener(REALTIME_REFRESH_EVENT, listener as EventListener);
	return () => window.removeEventListener(REALTIME_REFRESH_EVENT, listener as EventListener);
}

export function matchesRealtimeRefresh(
	detail: RealtimeRefreshDetail,
	topic: RealtimeRefreshTopic,
	guildId?: string
): boolean {
	if (detail.topic !== topic) return false;
	if (!guildId) return true;
	return !detail.guildId || detail.guildId === guildId;
}
