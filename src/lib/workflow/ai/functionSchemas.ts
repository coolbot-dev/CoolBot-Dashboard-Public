/**
 * Function schemas for OpenRouter function calling
 * These define the tools available to the AI agent
 */

export interface FunctionSchema {
	type: 'function';
	function: {
		name: string;
		description: string;
		parameters: {
			type: 'object';
			properties: Record<string, any>;
			required?: string[];
		};
	};
}

export function getWorkflowFunctionSchemas(): FunctionSchema[] {
	return [
		{
			type: 'function',
			function: {
				name: 'create_node',
				description: 'Create a new workflow node. Use this to add blocks to the workflow.',
				parameters: {
					type: 'object',
					properties: {
						nodeId: {
							type: 'string',
							description: 'Unique identifier for the node. If not provided, one will be generated.'
						},
						blockType: {
							type: 'string',
							description: 'The type of block to create (e.g., "send_reply", "get_variable", "if"). Must be a valid block type.'
						},
						data: {
							type: 'object',
							description: 'Configuration data for the node. Structure depends on block type. For template inputs, use Liquid syntax like {{variable}} or {% if condition %}. For json_parse blocks, you MUST include a "dynamicOutputs" array with output definitions (each with id, name, jsonPath, dataType). For command_start blocks, if the command needs options/parameters, include an "options" array with objects containing: name, description, type (string/integer/number/boolean/user/channel/role/mentionable/attachment), and required (boolean). Use get_block_definition to see required fields for each block type.'
						},
						position: {
							type: 'object',
							description: 'Position of the node on the canvas',
							properties: {
								x: { type: 'number', description: 'X coordinate' },
								y: { type: 'number', description: 'Y coordinate' }
							},
							required: ['x', 'y']
						}
					},
					required: ['blockType', 'position']
				}
			}
		},
		{
			type: 'function',
			function: {
				name: 'update_node',
				description: 'Update an existing node\'s configuration. Use this to modify block settings.',
				parameters: {
					type: 'object',
					properties: {
						nodeId: {
							type: 'string',
							description: 'The ID of the node to update'
						},
						data: {
							type: 'object',
							description: 'Partial configuration updates. Only include fields you want to change.'
						}
					},
					required: ['nodeId', 'data']
				}
			}
		},
		{
			type: 'function',
			function: {
				name: 'delete_node',
				description: 'Remove a node from the workflow. This will also remove all edges connected to the node.',
				parameters: {
					type: 'object',
					properties: {
						nodeId: {
							type: 'string',
							description: 'The ID of the node to delete'
						}
					},
					required: ['nodeId']
				}
			}
		},
		{
			type: 'function',
			function: {
				name: 'create_edge',
				description: 'Connect two nodes together. This creates a flow connection between blocks.',
				parameters: {
					type: 'object',
					properties: {
						sourceNodeId: {
							type: 'string',
							description: 'The ID of the source node (where the connection starts)'
						},
						targetNodeId: {
							type: 'string',
							description: 'The ID of the target node (where the connection ends)'
						},
						sourceHandle: {
							type: 'string',
							description: 'Optional: specific output handle on source node (e.g., "true", "false" for if blocks)'
						},
						targetHandle: {
							type: 'string',
							description: 'Optional: specific input handle on target node'
						}
					},
					required: ['sourceNodeId', 'targetNodeId']
				}
			}
		},
		{
			type: 'function',
			function: {
				name: 'delete_edge',
				description: 'Remove a connection between two nodes.',
				parameters: {
					type: 'object',
					properties: {
						edgeId: {
							type: 'string',
							description: 'The ID of the edge to delete. If not provided, use sourceNodeId and targetNodeId.'
						},
						sourceNodeId: {
							type: 'string',
							description: 'The source node ID (required if edgeId not provided)'
						},
						targetNodeId: {
							type: 'string',
							description: 'The target node ID (required if edgeId not provided)'
						}
					},
					required: []
				}
			}
		},
		{
			type: 'function',
			function: {
				name: 'get_available_blocks',
				description: 'Get a list of all available block types. Use this to see what blocks you can create.',
				parameters: {
					type: 'object',
					properties: {
						category: {
							type: 'string',
							description: 'Optional: filter by category (e.g., "Discord", "Variables", "Control Flow")'
						}
					},
					required: []
				}
			}
		},
		{
			type: 'function',
			function: {
				name: 'get_block_definition',
				description: 'Get detailed information about a specific block type, including its inputs and outputs.',
				parameters: {
					type: 'object',
					properties: {
						blockType: {
							type: 'string',
							description: 'The block type to get information about (e.g., "send_reply", "if")'
						}
					},
					required: ['blockType']
				}
			}
		},
		{
			type: 'function',
			function: {
				name: 'set_workflow_metadata',
				description: 'Set the workflow name and description. Use this to give the workflow a meaningful name and description based on what it does. The name should be descriptive (e.g., "Welcome Message", "Role Assignment", "Daily Reminder").',
				parameters: {
					type: 'object',
					properties: {
						name: {
							type: 'string',
							description: 'The name of the workflow. Should be descriptive and reflect what the workflow does (e.g., "Welcome Message", "Role Assignment Bot", "Daily Reminder").'
						},
						description: {
							type: 'string',
							description: 'Optional: A description of what the workflow does. This helps users understand the workflow\'s purpose.'
						}
					},
					required: ['name']
				}
			}
		},
		{
			type: 'function',
			function: {
				name: 'create_child_workflow',
				description: 'MANDATORY: Create a child workflow handler for interactive components. You MUST call this IMMEDIATELY after creating any button, modal, or select menu. Without this, interactive components are useless and users cannot interact with them. This creates a REAL top-level child workflow (not a subgraph). For buttons, specify buttonIndex to indicate which button in the buttons array this workflow is for.',
				parameters: {
					type: 'object',
					properties: {
						nodeId: {
							type: 'string',
							description: 'The ID of the node to attach the child workflow to. This node should be a block that supports child workflows (e.g., send_message with buttons, send_modal, send_select_menu).'
						},
						workflowType: {
							type: 'string',
							description: 'The type of child workflow: "BUTTON_HANDLER", "MODAL_HANDLER", or "SELECT_HANDLER"',
							enum: ['BUTTON_HANDLER', 'MODAL_HANDLER', 'SELECT_HANDLER']
						},
						nodes: {
							type: 'array',
							description: 'Array of nodes for the child workflow. Must include a start node matching the workflow type (button_start, modal_start, or select_start).',
							items: {
								type: 'object',
								properties: {
									id: { type: 'string' },
									type: { type: 'string' },
									data: { type: 'object' },
									position: {
										type: 'object',
										properties: {
											x: { type: 'number' },
											y: { type: 'number' }
										}
									}
								}
							}
						},
						edges: {
							type: 'array',
							description: 'Array of edges connecting the child workflow nodes.',
							items: {
								type: 'object',
								properties: {
									source: { type: 'string' },
									target: { type: 'string' },
									sourceHandle: { type: 'string' },
									targetHandle: { type: 'string' }
								}
							}
						},
						buttonIndex: {
							type: 'number',
							description: 'For BUTTON_HANDLER workflows: the index of the button in the buttons array (0-based). Required if creating a handler for a specific button when there are multiple buttons.'
						}
					},
					required: ['nodeId', 'workflowType', 'nodes']
				}
			}
		}
	];
}
