import type { Node } from '@xyflow/svelte';

/**
 * Generates a human-readable display name for a node based on its block label.
 * Examples:
 * - Single "Command Start" node → "Command Start"
 * - Multiple "API Request" nodes → "API Request", "API Request 2", "API Request 3", etc.
 */
export function getNodeDisplayLabel(nodeId: string, blockLabel: string, blockType: string, allNodes: Node[]): string {
	if (!blockLabel) {
		return blockType || nodeId; // Fallback to block type or node ID
	}
	
	const nodesOfType = allNodes.filter(n => n.data?.blockType === blockType);
	
	// If there's only one node of this type, use just the label
	if (nodesOfType.length === 1) {
		return blockLabel;
	}
	
	// Find the index of this node among nodes of the same type
	// Sort by position (y coordinate) first, then by ID for consistency
	const sortedNodes = nodesOfType.sort((a, b) => {
		const aPos = a.position?.y || 0;
		const bPos = b.position?.y || 0;
		if (aPos !== bPos) return aPos - bPos;
		return a.id.localeCompare(b.id);
	});
	
	const index = sortedNodes.findIndex(n => n.id === nodeId);
	
	// First node of this type doesn't get a number
	return index === 0 ? blockLabel : `${blockLabel} ${index + 1}`;
}

/**
 * Generates a template identifier for a node based on its block type.
 * Examples:
 * - Single "command_start" node → "command_start"
 * - Multiple "api_request" nodes → "api_request", "api_request_2", "api_request_3", etc.
 */
export function getNodeTemplateId(nodeId: string, blockType: string, allNodes: Node[]): string {
	if (!blockType) {
		return nodeId; // Fallback to node ID if no block type
	}
	
	const nodesOfType = allNodes.filter(n => n.data?.blockType === blockType);
	
	// If there's only one node of this type, use just the block type
	if (nodesOfType.length === 1) {
		return blockType;
	}
	
	// Find the index of this node among nodes of the same type
	// Sort by position (y coordinate) first, then by ID for consistency
	const sortedNodes = nodesOfType.sort((a, b) => {
		const aPos = a.position?.y || 0;
		const bPos = b.position?.y || 0;
		if (aPos !== bPos) return aPos - bPos;
		return a.id.localeCompare(b.id);
	});
	
	const index = sortedNodes.findIndex(n => n.id === nodeId);
	
	// First node of this type doesn't get a number
	return index === 0 ? blockType : `${blockType}_${index + 1}`;
}

