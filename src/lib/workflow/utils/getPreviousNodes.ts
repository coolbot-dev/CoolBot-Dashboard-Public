import type { Node, Edge } from '@xyflow/svelte';

/**
 * Finds all nodes that would execute before the given node using reverse BFS from the target.
 * This includes all nodes that are reachable from start nodes via any path to the target node.
 * 
 * @param targetNodeId The node ID to find previous nodes for
 * @param allNodes All nodes in the workflow
 * @param allEdges All edges in the workflow
 * @returns Array of node IDs that execute before the target node
 */
export function getAllPreviousNodeIds(
	targetNodeId: string,
	allNodes: Node[],
	allEdges: Edge[]
): string[] {
	// Build reverse graph (incoming edges map)
	const incomingEdges = new Map<string, string[]>();
	const nodeIds = new Set(allNodes.map(n => n.id));
	
	// Initialize maps
	for (const nodeId of nodeIds) {
		incomingEdges.set(nodeId, []);
	}
	
	// Build edge maps (considering both flow and data edges)
	for (const edge of allEdges) {
		const source = edge.source;
		const target = edge.target;
		
		if (nodeIds.has(source) && nodeIds.has(target)) {
			incomingEdges.get(target)!.push(source);
		}
	}
	
	// Perform reverse BFS from target node to find all nodes that can reach it
	const visited = new Set<string>();
	const previousNodes = new Set<string>();
	const queue: string[] = [targetNodeId];
	
	// BFS traversal backwards from target
	while (queue.length > 0) {
		const currentId = queue.shift()!;
		
		// Get all nodes that have edges TO this node
		const incoming = incomingEdges.get(currentId) || [];
		for (const prevId of incoming) {
			if (!visited.has(prevId)) {
				visited.add(prevId);
				previousNodes.add(prevId);
				queue.push(prevId);
			}
		}
	}
	
	return Array.from(previousNodes);
}

