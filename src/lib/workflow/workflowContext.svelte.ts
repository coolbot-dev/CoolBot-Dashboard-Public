import { writable } from 'svelte/store';

export interface WorkflowContextState {
	openNodeConfig: ((nodeId: string) => void) | null;
}

// Use a store instead of context so it works across SvelteFlow's component boundary
export const workflowStore = writable<WorkflowContextState>({
	openNodeConfig: null
});

export function setOpenNodeConfigHandler(handler: (nodeId: string) => void) {
	workflowStore.update(s => ({ ...s, openNodeConfig: handler }));
}

export function openNodeConfig(nodeId: string) {
	workflowStore.subscribe(s => {
		if (s.openNodeConfig) {
			s.openNodeConfig(nodeId);
		}
	})();
}
