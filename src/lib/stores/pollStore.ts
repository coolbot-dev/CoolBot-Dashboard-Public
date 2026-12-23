import { writable, derived } from 'svelte/store';

interface PollCache {
	serverId: string | null;
	templatePolls: any[];
	instancePolls: any[];
	closedPolls: any[];
	loading: boolean;
	lastFetched: number | null;
}

function createPollStore() {
	const { subscribe, set, update } = writable<PollCache>({
		serverId: null,
		templatePolls: [],
		instancePolls: [],
		closedPolls: [],
		loading: false,
		lastFetched: null
	});

	async function fetchPollListFromAPI(serverId: string, state?: string): Promise<any[]> {
		try {
			let url = `/api/poll-list?guild=${serverId}`;
			if (state) url += `&state=${state}`;
			const response = await fetch(url);
			if (response.ok) {
				const result = await response.json();
				return result.items || [];
			}
			return [];
		} catch (error) {
			console.error('Error fetching poll list:', error);
			return [];
		}
	}

	async function fetchPollFromAPI(pollId: string): Promise<any | null> {
		try {
			const response = await fetch(`/api/poll?pollId=${pollId}`);
			if (response.ok) {
				return await response.json();
			}
			return null;
		} catch (error) {
			console.error(`Error fetching poll ${pollId}:`, error);
			return null;
		}
	}

	return {
		subscribe,

		async loadPolls(serverId: string, hasCreateOrManage: boolean) {
			try {
				update((s) => ({ ...s, loading: true, serverId }));

				const all = await fetchPollListFromAPI(serverId);
				const templates: any[] = [];
				const instances: any[] = [];
				const closed: any[] = [];

				for (const p of all) {
					const state = p.state;
					if (state === 'TEMPLATE') {
						if (hasCreateOrManage) templates.push(p);
					} else if (state === 'INSTANCE') {
						instances.push(p);
					} else if (state === 'CLOSED') {
						closed.push(p);
					}
				}

				update((s) => ({
					...s,
					templatePolls: templates,
					instancePolls: instances,
					closedPolls: closed,
					loading: false,
					lastFetched: Date.now()
				}));
			} catch (error) {
				console.error('Error loading polls:', error);
				update((s) => ({ ...s, loading: false }));
			}
		},

		async getPoll(pollId: string): Promise<any | null> {
			return fetchPollFromAPI(pollId);
		},

		async invalidatePoll(pollId: string) {
			update((s) => ({ ...s, lastFetched: null }));
		},

		/**
		 * Invalidate all poll lists (trigger refetch on next load)
		 */
		invalidatePollLists() {
			update((s) => ({ ...s, lastFetched: null }));
		},

		/**
		 * Remove a poll from the store (WS event handler)
		 */
		removePoll(pollId: string) {
			update((s) => ({
				...s,
				templatePolls: s.templatePolls.filter((p) => p.snowflakeID !== pollId),
				instancePolls: s.instancePolls.filter((p) => p.snowflakeID !== pollId),
				closedPolls: s.closedPolls.filter((p) => p.snowflakeID !== pollId)
			}));
		},

		clear() {
			set({
				serverId: null,
				templatePolls: [],
				instancePolls: [],
				closedPolls: [],
				loading: false,
				lastFetched: null
			});
		}
	};
}

export const pollStore = createPollStore();

export const allPolls = derived(pollStore, ($s) => [
	...$s.templatePolls,
	...$s.instancePolls,
	...$s.closedPolls
]);
