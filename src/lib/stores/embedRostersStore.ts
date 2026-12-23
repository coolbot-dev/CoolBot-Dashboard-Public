import { writable } from 'svelte/store';

export type EmbedRostersData = {
	guild: { name: string; iconUrl?: string } | null;
	cards: any[];
	pageTitle: string | null;
	pageDescription: string | null;
	logoUrl: string | null;
	error: string | null;
} | null;

function createEmbedRostersStore() {
	const { subscribe, set } = writable<EmbedRostersData>(null);
	return {
		subscribe,
		set,
		reset: () => set(null)
	};
}

export const embedRostersStore = createEmbedRostersStore();
