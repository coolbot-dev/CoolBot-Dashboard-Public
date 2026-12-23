import { writable } from 'svelte/store';

export interface AIChatProgressEvent {
	guildId?: string;
	feature?: string;
	requestId?: string;
	phase?: string;
	name?: string;
	length?: number;
	content?: string;
	updatedAt: number;
}

type AIChatProgressState = Record<string, AIChatProgressEvent>;

function getProgressKey(event: Pick<AIChatProgressEvent, 'guildId' | 'feature' | 'requestId'>): string {
	return [event.guildId || 'global', event.feature || 'unknown', event.requestId || 'pending'].join(':');
}

function createAIChatProgressStore() {
	const { subscribe, update, set } = writable<AIChatProgressState>({});

	return {
		subscribe,
		upsert(event: Omit<AIChatProgressEvent, 'updatedAt'>) {
			const key = getProgressKey(event);
			update((state) => ({
				...state,
				[key]: {
					...state[key],
					...event,
					updatedAt: Date.now()
				}
			}));
		},
		clear(request: { guildId?: string; feature?: string; requestId?: string }) {
			const key = getProgressKey(request);
			update((state) => {
				if (!state[key]) return state;
				const next = { ...state };
				delete next[key];
				return next;
			});
		},
		reset() {
			set({});
		}
	};
}

export const aiChatProgressStore = createAIChatProgressStore();
