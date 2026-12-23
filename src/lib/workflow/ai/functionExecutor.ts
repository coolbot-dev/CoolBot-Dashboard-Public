import type { Workflow, WorkflowNode, WorkflowEdge, WorkflowGraph } from '$lib/types/workflow';
import type { BlockDefinition } from '$lib/types/blockDefinition';
import type { FunctionResult, ValidationResult } from './types';

/**
 * Executes function calls from the AI agent
 */
export function executeFunctionCall(
	functionName: string,
	args: any,
	workflow: Workflow,
	blockDefinitions: BlockDefinition[],
	context?: {
		guildId: string;
		session: any;
		cookies: any;
		apiFetch: (fetch: typeof globalThis.fetch, path: string, session: any, options: any, cookies: any) => Promise<Response>;
	}
): FunctionResult {
	try {
		switch (functionName) {
			case 'create_node':
				return { success: true, result: createNode(workflow, args, blockDefinitions) };
			case 'update_node':
				return { success: true, result: updateNode(workflow, args) };
			case 'delete_node':
				return { success: true, result: deleteNode(workflow, args) };
			case 'create_edge':
				return { success: true, result: createEdge(workflow, args) };
			case 'delete_edge':
				return { success: true, result: deleteEdge(workflow, args) };
			case 'get_available_blocks':
				return { success: true, result: getAvailableBlocks(blockDefinitions, args?.category) };
			case 'get_block_definition':
				return { success: true, result: getBlockDefinition(blockDefinitions, args?.blockType) };
			case 'set_workflow_metadata':
				return { success: true, result: setWorkflowMetadata(workflow, args) };
			case 'create_child_workflow':
				// This is async, so we need to handle it differently
				throw new Error('create_child_workflow must be called asynchronously');
			default:
				return { success: false, error: `Unknown function: ${functionName}` };
		}
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : String(error)
		};
	}
}

function createNode(
	workflow: Workflow,
	args: { nodeId?: string; blockType: string; data?: Record<string, any>; position: { x: number; y: number } },
	blockDefinitions: BlockDefinition[]
): WorkflowNode {
	// Validate block type exists
	const blockDef = blockDefinitions.find(b => b.id === args.blockType);
	if (!blockDef) {
		throw new Error(`Block type "${args.blockType}" does not exist. Use get_available_blocks to see valid types.`);
	}

	// Validate required fields are provided
	const providedData = args.data || {};
	const missingRequiredFields: string[] = [];
	
	if (blockDef.inputs) {
		for (const input of blockDef.inputs) {
			if (input.required && !(input.name in providedData)) {
				// Check if it has a default value (if so, it's not truly required)
				if (input.default === undefined || input.default === null) {
					missingRequiredFields.push(input.name);
				}
			}
		}
	}
	
	if (missingRequiredFields.length > 0) {
		throw new Error(
			`Block type "${args.blockType}" requires the following fields that are missing: ${missingRequiredFields.join(', ')}. ` +
			`Use get_block_definition("${args.blockType}") to see all required fields and their types.`
		);
	}

	// Check if this is a start node and validate workflow type
	const startNodeTypes = ['command_start', 'button_start', 'modal_start', 'select_start', 'scheduled_start', 'message_content_start', 'guild_join_start'];
	const isStartNode = startNodeTypes.includes(args.blockType);
	
	if (isStartNode) {
		// If workflow has no nodes yet (new workflow), validate the start node type
		const hasNoNodes = !workflow.nodes || workflow.nodes.length === 0;
		
		if (hasNoNodes) {
			// For new workflows, only allow SLASH_COMMAND, SCHEDULED, MESSAGE_CONTENT, or GUILD_MEMBER_JOIN
			if (args.blockType === 'button_start' || args.blockType === 'modal_start' || args.blockType === 'select_start') {
				throw new Error(`Cannot create ${args.blockType} as a top-level workflow. Button, modal, and select handlers must be child workflows. Only SLASH_COMMAND (command_start), SCHEDULED (scheduled_start), MESSAGE_CONTENT (message_content_start), and GUILD_MEMBER_JOIN (guild_join_start) workflows can be created as top-level workflows.`);
			}
			
			// Set workflow type based on start node
			if (args.blockType === 'command_start') {
				workflow.type = 'SLASH_COMMAND';
			} else if (args.blockType === 'scheduled_start') {
				workflow.type = 'SCHEDULED';
			} else if (args.blockType === 'message_content_start') {
				workflow.type = 'MESSAGE_CONTENT';
			} else if (args.blockType === 'guild_join_start') {
				workflow.type = 'GUILD_MEMBER_JOIN';
			}
		} else {
			// Workflow already has nodes - check if start node matches workflow type
			const existingStartNode = workflow.nodes.find(n => startNodeTypes.includes(n.type));
			if (existingStartNode) {
				throw new Error(`Workflow already has a start node (${existingStartNode.type}). A workflow can only have one start node.`);
			}
		}
	}

	// Generate node ID if not provided
	const nodeId = args.nodeId || generateNodeId(workflow);

	// Check for duplicate ID
	if (workflow.nodes?.some(n => n.id === nodeId)) {
		throw new Error(`Node with ID "${nodeId}" already exists`);
	}

	// Create node
	const node: WorkflowNode = {
		id: nodeId,
		type: args.blockType,
		data: args.data || {},
		position: args.position
	};

	// Add to workflow
	if (!workflow.nodes) {
		workflow.nodes = [];
	}
	workflow.nodes.push(node);

	// Check if this is an interactive component that needs a handler
	const interactiveComponentTypes = ['send_modal', 'send_select_menu'];
	const isInteractiveComponent = interactiveComponentTypes.includes(args.blockType);
	const hasButtons =
		args.blockType === 'send_message' ||
		args.blockType === 'send_reply' ||
		args.blockType === 'message_delivery';
	const hasButtonsInData = hasButtons && args.data && (
		(Array.isArray(args.data.buttons) && args.data.buttons.length > 0) ||
		(args.data.use_components === true)
	);

	if (isInteractiveComponent || hasButtonsInData) {
		// Warn if no subgraph is provided (but don't fail - user might add it later)
		if (!node.subgraph) {
			const componentType = isInteractiveComponent 
				? (args.blockType === 'send_modal' ? 'modal' : 'select menu')
				: 'button';
			console.warn(
				`[WorkflowAI] Warning: Created ${componentType} component (node ${node.id}) without a child workflow handler. ` +
				`The component will not be functional until a handler is added using create_child_workflow.`
			);
		}
	}

	return node;
}

function updateNode(workflow: Workflow, args: { nodeId: string; data: Record<string, any> }): WorkflowNode {
	const node = workflow.nodes?.find(n => n.id === args.nodeId);
	if (!node) {
		throw new Error(`Node with ID "${args.nodeId}" not found`);
	}

	// Merge data updates
	node.data = { ...node.data, ...args.data };

	return node;
}

function deleteNode(workflow: Workflow, args: { nodeId: string }): { success: boolean; message: string } {
	const nodeIndex = workflow.nodes?.findIndex(n => n.id === args.nodeId) ?? -1;
	if (nodeIndex === -1) {
		throw new Error(`Node with ID "${args.nodeId}" not found`);
	}

	// Check if it's a start node
	const node = workflow.nodes[nodeIndex];
	const startNodeTypes = ['command_start', 'button_start', 'modal_start', 'select_start', 'scheduled_start', 'message_content_start', 'guild_join_start'];
	if (startNodeTypes.includes(node.type)) {
		throw new Error('Cannot delete start node. Every workflow must have a start node.');
	}

	// Remove node
	workflow.nodes.splice(nodeIndex, 1);

	// Remove all edges connected to this node
	if (workflow.edges) {
		workflow.edges = workflow.edges.filter(
			e => e.source !== args.nodeId && e.target !== args.nodeId
		);
	}

	return { success: true, message: `Node "${args.nodeId}" deleted successfully` };
}

function createEdge(
	workflow: Workflow,
	args: { sourceNodeId: string; targetNodeId: string; sourceHandle?: string; targetHandle?: string }
): WorkflowEdge {
	// Validate nodes exist
	const sourceNode = workflow.nodes?.find(n => n.id === args.sourceNodeId);
	if (!sourceNode) {
		throw new Error(`Source node "${args.sourceNodeId}" not found`);
	}

	const targetNode = workflow.nodes?.find(n => n.id === args.targetNodeId);
	if (!targetNode) {
		throw new Error(`Target node "${args.targetNodeId}" not found`);
	}

	// Check for duplicate edge
	if (workflow.edges) {
		const duplicate = workflow.edges.find(
			e => e.source === args.sourceNodeId &&
				e.target === args.targetNodeId &&
				e.sourceHandle === args.sourceHandle &&
				e.targetHandle === args.targetHandle
		);
		if (duplicate) {
			throw new Error('Edge already exists between these nodes with the same handles');
		}
	}

	// Create edge
	const edge: WorkflowEdge = {
		id: generateEdgeId(workflow),
		source: args.sourceNodeId,
		target: args.targetNodeId,
		sourceHandle: args.sourceHandle,
		targetHandle: args.targetHandle,
		type: 'flow'
	};

	// Add to workflow
	if (!workflow.edges) {
		workflow.edges = [];
	}
	workflow.edges.push(edge);

	return edge;
}

function deleteEdge(
	workflow: Workflow,
	args: { edgeId?: string; sourceNodeId?: string; targetNodeId?: string }
): { success: boolean; message: string } {
	if (!workflow.edges) {
		throw new Error('No edges to delete');
	}

	let edgeIndex = -1;

	if (args.edgeId) {
		edgeIndex = workflow.edges.findIndex(e => e.id === args.edgeId);
	} else if (args.sourceNodeId && args.targetNodeId) {
		edgeIndex = workflow.edges.findIndex(
			e => e.source === args.sourceNodeId && e.target === args.targetNodeId
		);
	} else {
		throw new Error('Must provide either edgeId or both sourceNodeId and targetNodeId');
	}

	if (edgeIndex === -1) {
		throw new Error('Edge not found');
	}

	workflow.edges.splice(edgeIndex, 1);

	return { success: true, message: 'Edge deleted successfully' };
}

function getAvailableBlocks(
	blockDefinitions: BlockDefinition[],
	category?: string
): BlockDefinition[] {
	if (category) {
		return blockDefinitions.filter(b => b.category === category);
	}
	return blockDefinitions;
}

function getBlockDefinition(
	blockDefinitions: BlockDefinition[],
	blockType: string
): BlockDefinition | { error: string } {
	const block = blockDefinitions.find(b => b.id === blockType);
	if (!block) {
		return { error: `Block type "${blockType}" not found` };
	}
	return block;
}

function setWorkflowMetadata(
	workflow: Workflow,
	args: { name: string; description?: string }
): { success: boolean; message: string } {
	if (!args.name || args.name.trim().length === 0) {
		throw new Error('Workflow name cannot be empty');
	}

	workflow.name = args.name.trim();
	if (args.description !== undefined) {
		workflow.description = args.description.trim() || '';
	}

	return {
		success: true,
		message: `Workflow metadata updated: name="${workflow.name}", description="${workflow.description || '(none)'}"`
	};
}

async function createChildWorkflow(
	workflow: Workflow,
	args: {
		nodeId: string;
		workflowType: 'BUTTON_HANDLER' | 'MODAL_HANDLER' | 'SELECT_HANDLER';
		nodes: Array<{
			id: string;
			type: string;
			data?: Record<string, any>;
			position?: { x: number; y: number };
		}>;
		edges?: Array<{
			source: string;
			target: string;
			sourceHandle?: string;
			targetHandle?: string;
		}>;
		buttonIndex?: number; // For buttons: which button in the array this workflow is for
	},
	blockDefinitions: BlockDefinition[],
	context?: {
		guildId: string;
		session: any;
		cookies: any;
		apiFetch: (fetch: typeof globalThis.fetch, path: string, session: any, options: any, cookies: any) => Promise<Response>;
	}
): Promise<{ success: boolean; message: string; workflowId?: string }> {
	// Find the node
	const node = workflow.nodes?.find(n => n.id === args.nodeId);
	if (!node) {
		throw new Error(`Node with ID "${args.nodeId}" not found`);
	}

	// Validate workflow type matches start node
	const expectedStartNode = {
		BUTTON_HANDLER: 'button_start',
		MODAL_HANDLER: 'modal_start',
		SELECT_HANDLER: 'select_start'
	}[args.workflowType];

	if (!expectedStartNode) {
		throw new Error(`Invalid workflow type: ${args.workflowType}`);
	}

	// Validate that the child workflow has the correct start node
	const hasStartNode = args.nodes.some(n => n.type === expectedStartNode);
	if (!hasStartNode) {
		throw new Error(
			`Child workflow of type ${args.workflowType} must have a ${expectedStartNode} node. ` +
			`Found nodes: ${args.nodes.map(n => n.type).join(', ')}`
		);
	}

	// Validate that the child workflow has at least one action block (not just the start node)
	const actionBlocks = args.nodes.filter(n => n.type !== expectedStartNode);
	if (actionBlocks.length === 0) {
		throw new Error(
			`Child workflow must include at least one action block (not just the start node). ` +
			`Child workflows with only a start node will just show "Interaction received!" and be useless. ` +
			`Add at least one action block like send_reply with a meaningful message.`
		);
	}

	// Validate that edges are provided and connect start node to action blocks
	if (!args.edges || args.edges.length === 0) {
		throw new Error(
			`Child workflow must include at least one edge connecting the start node to an action block. ` +
			`Without edges, the workflow will not execute properly.`
		);
	}

	// Validate that at least one edge connects the start node to an action block
	const startNodeIds = args.nodes.filter(n => n.type === expectedStartNode).map(n => n.id);
	const hasStartToActionEdge = args.edges.some(e => 
		startNodeIds.includes(e.source) && actionBlocks.some(ab => ab.id === e.target)
	);
	if (!hasStartToActionEdge) {
		throw new Error(
			`Child workflow must have at least one edge connecting the start node (${expectedStartNode}) to an action block. ` +
			`Found start nodes: ${startNodeIds.join(', ')}, action blocks: ${actionBlocks.map(ab => ab.id).join(', ')}, edges: ${args.edges.map(e => `${e.source}→${e.target}`).join(', ')}`
		);
	}

	// Validate all nodes have valid block types
	for (const childNode of args.nodes) {
		const blockDef = blockDefinitions.find(b => b.id === childNode.type);
		if (!blockDef) {
			throw new Error(`Invalid block type "${childNode.type}" in child workflow node "${childNode.id}"`);
		}
	}

	// Validate edges reference existing nodes
	const childNodeIds = new Set(args.nodes.map(n => n.id));
	if (args.edges) {
		for (const edge of args.edges) {
			if (!childNodeIds.has(edge.source)) {
				throw new Error(`Edge references non-existent source node "${edge.source}" in child workflow`);
			}
			if (!childNodeIds.has(edge.target)) {
				throw new Error(`Edge references non-existent target node "${edge.target}" in child workflow`);
			}
		}
	}

	// Store child workflow definition in node data for backend to use when creating the real workflow
	// The backend will create a real top-level child workflow when saving
	const childWorkflowDefinition = {
		workflowType: args.workflowType,
		nodes: args.nodes.map(n => ({
			id: n.id,
			type: n.type,
			data: n.data || {},
			position: n.position || { x: 0, y: 0 }
		})),
		edges: (args.edges || []).map(e => ({
			id: `edge_${e.source}_${e.target}`,
			source: e.source,
			target: e.target,
			sourceHandle: e.sourceHandle,
			targetHandle: e.targetHandle,
			type: 'flow' as const
		}))
	};

	// Store child workflow definition in node data
	const nodeData = node.data || {};
	if (!nodeData._childWorkflows) {
		nodeData._childWorkflows = {};
	}
	
	// For buttons, store by button index
	if (args.workflowType === 'BUTTON_HANDLER') {
		if (!Array.isArray(nodeData.buttons)) {
			throw new Error(`Node "${args.nodeId}" does not have a buttons array. Create buttons first before creating child workflows.`);
		}
		
		const buttonIndex = args.buttonIndex !== undefined ? args.buttonIndex : nodeData.buttons.findIndex((b: any) => !b.workflow_id);
		if (buttonIndex < 0 || buttonIndex >= nodeData.buttons.length) {
			throw new Error(`Invalid button index ${buttonIndex}. Node has ${nodeData.buttons.length} buttons.`);
		}
		
		// Store child workflow definition
		nodeData._childWorkflows[`button_${buttonIndex}`] = childWorkflowDefinition;
		
		// Mark button as needing a workflow_id (backend will create it)
		if (!nodeData.buttons[buttonIndex].workflow_id) {
			nodeData.buttons[buttonIndex].workflow_id = null; // Explicitly set to null so backend knows to create it
		}
	} else if (args.workflowType === 'SELECT_HANDLER') {
		if (!nodeData.select_menu) {
			throw new Error(`Node "${args.nodeId}" does not have a select_menu. Create select menu first before creating child workflow.`);
		}
		nodeData._childWorkflows['select_menu'] = childWorkflowDefinition;
		if (!nodeData.select_menu.workflow_id) {
			nodeData.select_menu.workflow_id = null;
		}
	} else if (args.workflowType === 'MODAL_HANDLER') {
		nodeData._childWorkflows['modal'] = childWorkflowDefinition;
		if (!nodeData.workflow_id) {
			nodeData.workflow_id = null;
		}
	}
	
	node.data = nodeData;

	return {
		success: true,
		message: `Child workflow definition (${args.workflowType}) stored for node "${args.nodeId}" with ${args.nodes.length} nodes. The backend will create the actual child workflow when saving.`
	};
}

function generateNodeId(workflow: Workflow): string {
	let counter = 1;
	let nodeId = `node_${counter}`;
	while (workflow.nodes?.some(n => n.id === nodeId)) {
		counter++;
		nodeId = `node_${counter}`;
	}
	return nodeId;
}

function generateEdgeId(workflow: Workflow): string {
	let counter = 1;
	let edgeId = `edge_${counter}`;
	while (workflow.edges?.some(e => e.id === edgeId)) {
		counter++;
		edgeId = `edge_${counter}`;
	}
	return edgeId;
}

export function validateWorkflow(
	workflow: Workflow,
	blockDefinitions: BlockDefinition[]
): ValidationResult {
	const errors: string[] = [];

	// Check required fields
	if (!workflow.nodes || workflow.nodes.length === 0) {
		errors.push('Workflow must have at least one node');
	}

	if (!workflow.edges) {
		workflow.edges = [];
	}

	// Check for start node
	const startNodeTypes = ['command_start', 'button_start', 'modal_start', 'select_start', 'scheduled_start', 'message_content_start', 'guild_join_start'];
	const startNodes = workflow.nodes.filter(n => startNodeTypes.includes(n.type));
	
	if (startNodes.length === 0) {
		errors.push('Workflow must have exactly one start node');
	} else if (startNodes.length > 1) {
		errors.push('Workflow can only have one start node');
	} else {
		// Validate workflow type matches start node
		const startNode = startNodes[0];
		const expectedType = getWorkflowTypeFromStartNode(startNode.type);
		if (expectedType && workflow.type !== expectedType) {
			errors.push(`Workflow type "${workflow.type}" does not match start node type "${startNode.type}"`);
		}
	}

	// Validate node types exist and required fields are present
	for (const node of workflow.nodes) {
		const blockDef = blockDefinitions.find(b => b.id === node.type);
		if (!blockDef) {
			errors.push(`Node "${node.id}" has invalid block type "${node.type}"`);
			continue;
		}
		
		// Check required fields
		const nodeData = node.data || {};
		if (blockDef.inputs) {
			for (const input of blockDef.inputs) {
				if (input.required && !(input.name in nodeData)) {
					// Check if it has a default value (if so, it's not truly required)
					if (input.default === undefined || input.default === null) {
						errors.push(`Node "${node.id}" (${node.type}) is missing required field "${input.name}"`);
					}
				}
			}
		}
	}

	// Validate edges reference existing nodes
	const nodeIds = new Set(workflow.nodes.map(n => n.id));
	for (const edge of workflow.edges) {
		if (!nodeIds.has(edge.source)) {
			errors.push(`Edge references non-existent source node "${edge.source}"`);
		}
		if (!nodeIds.has(edge.target)) {
			errors.push(`Edge references non-existent target node "${edge.target}"`);
		}
	}

	// Check for duplicate node IDs
	const nodeIdSet = new Set<string>();
	for (const node of workflow.nodes) {
		if (nodeIdSet.has(node.id)) {
			errors.push(`Duplicate node ID: "${node.id}"`);
		}
		nodeIdSet.add(node.id);
	}

	return {
		valid: errors.length === 0,
		errors
	};
}

function getWorkflowTypeFromStartNode(startNodeType: string): Workflow['type'] | null {
	switch (startNodeType) {
		case 'command_start':
			return 'SLASH_COMMAND';
		case 'button_start':
			return 'BUTTON_HANDLER';
		case 'modal_start':
			return 'MODAL_HANDLER';
		case 'select_start':
			return 'SELECT_HANDLER';
		case 'scheduled_start':
			return 'SCHEDULED';
		case 'message_content_start':
			return 'MESSAGE_CONTENT';
		case 'guild_join_start':
			return 'GUILD_MEMBER_JOIN';
		default:
			return null;
	}
}
