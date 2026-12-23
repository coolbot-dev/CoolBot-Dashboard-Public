import { emitRealtimeRefresh } from '$lib/client/realtimeRefresh';

export function handleWorkflowUpdated(payload: any, eventGuildId?: string): void {
	const { workflowId, action } = payload ?? {};
	const guildId = eventGuildId ?? payload?.guildId;

	emitRealtimeRefresh({
		topic: 'workflow',
		guildId,
		entityId: typeof workflowId === 'string' ? workflowId : undefined,
		action: typeof action === 'string' ? action : undefined
	});

	console.debug('[WSStoreUpdates] Workflow updated:', { guildId, workflowId, action });
}
