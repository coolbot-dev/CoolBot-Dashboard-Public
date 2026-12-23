import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import type { OpenRouter } from '@openrouter/sdk';
import { guildOpenRouter } from '$lib/server/guildOpenRouter';
import { apiFetch } from '$lib/server/apiClient';
import { aiDisabledResponse, areAiFeaturesEnabled, backendAiDisabledResponse } from '$lib/server/aiKillSwitch';
import { buildSystemPrompt } from '$lib/workflow/ai/workflowAgentPrompt';
import { getWorkflowFunctionSchemas } from '$lib/workflow/ai/functionSchemas';
import { executeFunctionCall, validateWorkflow } from '$lib/workflow/ai/functionExecutor';
import type { WorkflowAgentRequest, WorkflowAgentResponse, AIMessage } from '$lib/workflow/ai/types';
import type { Workflow } from '$lib/types/workflow';

// Helper to send SSE event
function sendSSE(data: any): string {
	return `data: ${JSON.stringify(data)}\n\n`;
}

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const body: WorkflowAgentRequest = await request.json();
		const { guildId, messages, currentWorkflow, blockDefinitions, stream } = body;

		// Check if client wants streaming
		const wantsStream = stream === true || request.headers.get('accept')?.includes('text/event-stream');

		if (!guildId || !messages || !blockDefinitions) {
			return json({ error: 'Missing required fields' }, { status: 400 });
		}

		// Fetch OpenRouter API key from backend
		const aiConfigResponse = await apiFetch(
			fetch,
			`/guilds/ai/config?guild=${encodeURIComponent(guildId)}`,
			session,
			{},
			cookies
		);

		if (!aiConfigResponse.ok) {
			return json(
				{ error: 'Failed to fetch AI configuration. Please ensure an OpenRouter API key is configured.' },
				{ status: 400 }
			);
		}

		const aiConfigData = await aiConfigResponse.json();
		const aiConfig = aiConfigData.data || aiConfigData;

		// Check if AI is enabled for this guild (guild feature must be on)
		if (!areAiFeaturesEnabled() && aiConfig?.byokEnabled !== true) return aiDisabledResponse();
		if (aiConfig?.globalAiDisabled === true) {
			return backendAiDisabledResponse(aiConfig);
		}

		if (aiConfig?.aiFeatureEnabled === false) {
			return json(
				{
					error: 'AI is not enabled for this server. Enable the AI feature in server settings to use workflow AI.',
					code: 'AI_NOT_ENABLED'
				},
				{ status: 403 }
			);
		}

		const streamAbort = wantsStream ? new AbortController() : undefined;
		const signal = streamAbort ? AbortSignal.any([request.signal, streamAbort.signal]) : request.signal;
		const openrouter = guildOpenRouter(guildId, 'workflow_ai', session, signal);

		// Build system prompt
		const systemPrompt = buildSystemPrompt(blockDefinitions, currentWorkflow);

		// Get function schemas
		const tools = getWorkflowFunctionSchemas();

		// Initialize workflow state (clone to avoid mutations)
		let workflow: Workflow = currentWorkflow
			? JSON.parse(JSON.stringify(currentWorkflow))
			: {
					snowflakeID: '',
					guildId: guildId,
					name: 'New Workflow',
					description: '',
					type: 'SLASH_COMMAND',
					nodes: [],
					edges: [],
					requiredRoles: [],
					createdBy: session.user.id,
					createdAt: Date.now(),
					updatedAt: Date.now(),
					isActive: false,
					version: 1
				};

		// Build messages array with system prompt
		// If this is a new conversation and no workflow exists, add a helpful instruction
		const conversationMessages: AIMessage[] = [
			{ role: 'system', content: systemPrompt }
		];
		
		// If starting fresh and user's first message doesn't seem workflow-related, add context
		if (!currentWorkflow && messages.length === 1 && messages[0].role === 'user') {
			const firstMessage = messages[0].content.toLowerCase();
			// If it's just a greeting, add a helpful prompt
			if (firstMessage.match(/^(hi|hello|hey|greetings)/i)) {
				conversationMessages.push({
					role: 'assistant',
					content: 'Hello! I can help you create and modify Discord bot workflows. What would you like to create? For example:\n- "Create a slash command that sends a welcome message"\n- "Create a button that gives a role when clicked"\n- "Create a scheduled workflow that runs daily"\n\nJust describe what you want, and I\'ll build it for you!'
				});
			}
		}
		
		conversationMessages.push(...messages);

		// Track function calls for response
		const functionCalls: Array<{ name: string; args: any; result: any }> = [];

		// If streaming requested, return SSE stream
		if (wantsStream) {
			return handleStreamingRequest(
				openrouter,
				conversationMessages,
				tools,
				workflow,
				blockDefinitions,
				functionCalls,
				guildId,
				session,
				cookies,
				streamAbort!
			);
		}

		// Conversation loop - handle multiple rounds of function calling
		let maxIterations = 10; // Prevent infinite loops
		let iteration = 0;

		while (iteration < maxIterations) {
			iteration++;

			// Call OpenRouter
			// Convert messages to OpenRouter format
			// Note: OpenRouter SDK should handle Claude vs OpenAI format conversion automatically
			// But we need to ensure tool messages are properly formatted
			const openRouterMessages = conversationMessages.map((msg, index) => {
				// Handle tool messages
				// For Claude models, tool results should be user messages with tool_result blocks
				// For OpenAI models, tool results are tool role messages
				// OpenRouter SDK should handle this, but we'll use the standard format
				if (msg.role === 'tool') {
					if (!msg.tool_call_id) {
						console.error('[WorkflowAI] Tool message missing tool_call_id:', msg);
						// Skip invalid tool messages
						return null;
					}
					// Use the standard OpenRouter format - SDK will convert for Claude if needed
					return {
						role: 'tool' as const,
						content: msg.content,
						toolCallId: msg.tool_call_id,
						name: msg.name || ''
					};
				}
				// For assistant messages, include tool calls if present
				// OpenRouter SDK will handle Claude format conversion
				if (msg.role === 'assistant') {
					const assistantMsg: any = {
						role: 'assistant' as const,
						content: msg.content || ''
					};
					// Include tool calls if they were stored (SDK will format for Claude if needed)
					if (msg.toolCalls && msg.toolCalls.length > 0) {
						assistantMsg.toolCalls = msg.toolCalls;
					}
					return assistantMsg;
				}
				// For other roles, use standard format
				return {
					role: msg.role as 'system' | 'user' | 'assistant',
					content: msg.content || ''
				};
			}).filter((msg): msg is NonNullable<typeof msg> => msg !== null); // Remove any null messages

			const chatRequest = {
				model: 'google/gemini-3-flash-preview',
				messages: openRouterMessages,
				tools: tools,
				toolChoice: 'auto',
				temperature: 0.3,
				maxTokens: 4000,
				stream: false
			} satisfies Parameters<typeof openrouter.chat.send>[0] & { stream: false };
			const response = await openrouter.chat.send(chatRequest);

			// OpenRouter SDK returns the response directly, not wrapped
			const choices = response.choices || [];
			if (choices.length === 0) {
				break;
			}

			const choice = choices[0];
			const message = choice.message;

			// Add assistant message to conversation
			// For Claude models, if there are tool calls, the content might be an array
			// but OpenRouter SDK should normalize this to a string with toolCalls separate
			const assistantContent = Array.isArray(message.content) 
				? message.content.filter((c: any) => c.type !== 'tool_use').map((c: any) => c.text || c).join('')
				: (message.content || '');
			
			// Store tool calls with the assistant message (needed for Claude format)
			const assistantMessage: AIMessage = {
				role: 'assistant',
				content: assistantContent
			};
			
			// Store tool calls if present
			const toolCallsForStorage = (message as any).toolCalls || (message as any).tool_calls || [];
			if (toolCallsForStorage.length > 0) {
				assistantMessage.toolCalls = toolCallsForStorage;
			}
			
			conversationMessages.push(assistantMessage);

			// Check if there are function calls (OpenRouter/OpenAI format)
			// OpenRouter SDK uses toolCalls array on the message
			const toolCalls = (message as any).toolCalls || (message as any).tool_calls || [];

			if (toolCalls && toolCalls.length > 0) {
				// Execute each function call
				for (const toolCall of toolCalls) {
					// OpenRouter format: toolCall.function.name and toolCall.id
					const functionName = toolCall.function?.name || toolCall.functionName;
					const toolCallId = toolCall.id || toolCall.toolCallId;
					
					let functionArgs: any;

					try {
						const argsStr = toolCall.function?.arguments || toolCall.arguments || '{}';
						functionArgs = typeof argsStr === 'string' ? JSON.parse(argsStr) : argsStr;
					} catch (e) {
						console.error('Failed to parse function arguments:', e);
						const errorResult = {
							success: false,
							error: 'Invalid function arguments format'
						};
						if (!toolCallId) {
							console.error('[WorkflowAI] Missing toolCallId for error result');
							continue;
						}
						
						conversationMessages.push({
							role: 'tool',
							content: JSON.stringify(errorResult),
							tool_call_id: toolCallId,
							name: functionName || ''
						});
						functionCalls.push({
							name: functionName,
							args: toolCall.function?.arguments || toolCall.arguments,
							result: errorResult
						});
						continue;
					}

					// Execute function
					let result;
					try {
						if (functionName === 'create_child_workflow') {
							// Handle create_child_workflow specially - it needs to make an API call
							result = await createChildWorkflowViaAPI(
								functionArgs,
								workflow,
								guildId,
								session,
								cookies
							);
						} else {
							result = executeFunctionCall(functionName, functionArgs, workflow, blockDefinitions, {
								guildId,
								session,
								cookies,
								apiFetch
							});
						}
					} catch (e) {
						console.error(`[WorkflowAI] Error executing function ${functionName}:`, e);
						result = {
							success: false,
							error: e instanceof Error ? e.message : String(e)
						};
					}

					// Add result to conversation (store with tool_call_id for internal use)
					// Will be converted to toolCallId when sending to OpenRouter
					if (!toolCallId) {
						console.error('[WorkflowAI] Missing toolCallId for function result');
						continue;
					}
					
					conversationMessages.push({
						role: 'tool',
						content: JSON.stringify(result),
						tool_call_id: toolCallId,
						name: functionName || ''
					});

					functionCalls.push({
						name: functionName,
						args: functionArgs,
						result: result
					});
				}
			} else {
				// No more function calls, we're done
				break;
			}
		}

		// Check if any functions were called
		const hasFunctionCalls = functionCalls.length > 0;
		const hasNodes = (workflow.nodes?.length || 0) > 0;

		// Validate final workflow
		const validation = validateWorkflow(workflow, blockDefinitions);

		// Get the last assistant message for user feedback
		let lastMessage = conversationMessages
			.filter(m => m.role === 'assistant')
			.pop()?.content || '';

		// If no functions were called and user asked to create something, prompt them to use functions
		if (!hasFunctionCalls && !hasNodes) {
			lastMessage = lastMessage || 'I understand! To create or modify a workflow, I need to use my functions. Could you tell me what you\'d like to create? For example: "Create a slash command that sends a welcome message" or "Add a send_reply block to this workflow".';
		}

		const response: WorkflowAgentResponse = {
			success: true,
			workflow: hasNodes ? workflow : undefined, // Only return workflow if it has nodes
			message: lastMessage || 'Workflow updated successfully',
			functionCalls: functionCalls
		};

		if (hasNodes && !validation.valid) {
			response.message = `Workflow created but has validation errors: ${validation.errors.join(', ')}`;
		} else if (!hasNodes && hasFunctionCalls) {
			// Functions were called but no nodes were created - this shouldn't happen
			response.message = 'Functions were called but no nodes were created. Please try again.';
			console.error('[WorkflowAI] Functions called but no nodes created');
		}

		return json(response);
	} catch (error) {
		console.error('Workflow AI agent error:', error);
		return json(
			{
				success: false,
				error: error instanceof Error ? error.message : 'Unknown error occurred'
			},
			{ status: 500 }
		);
	}
};

/**
 * Creates a child workflow via the backend API (same as the "+ New" button)
 */
async function createChildWorkflowViaAPI(
	args: any,
	parentWorkflow: Workflow,
	guildId: string,
	session: any,
	cookies: any
): Promise<any> {
	const { nodeId, workflowType, nodes, edges, buttonIndex } = args;
	
	// Find the node
	const node = parentWorkflow.nodes?.find(n => n.id === nodeId);
	if (!node) {
		return { success: false, error: `Node with ID "${nodeId}" not found` };
	}
	
	// Determine component type
	const componentType = workflowType === 'BUTTON_HANDLER' ? 'button' : 
	                     workflowType === 'SELECT_HANDLER' ? 'select_menu' : 'modal';
	
	// Get parent workflow ID (generate if new)
	const parentWorkflowId = parentWorkflow.snowflakeID || Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
	
	// Build child workflow from the provided nodes/edges
	const childWorkflow: Workflow = {
		snowflakeID: '', // Will be set by backend
		guildId: guildId,
		name: `Child workflow for ${componentType}`,
		description: '',
		type: workflowType,
		nodes: nodes.map((n: any) => ({
			id: n.id,
			type: n.type,
			data: n.data || {},
			position: n.position || { x: 0, y: 0 }
		})),
		edges: (edges || []).map((e: any) => ({
			id: `edge_${e.source}_${e.target}`,
			source: e.source,
			target: e.target,
			sourceHandle: e.sourceHandle,
			targetHandle: e.targetHandle,
			type: 'flow' as const
		})),
		requiredRoles: [],
		createdBy: session.user.id,
		createdAt: Date.now(),
		updatedAt: Date.now(),
		isActive: true,
		version: 1,
		parentWorkflowId: parentWorkflowId,
		componentType: componentType
	};
	
	// Create child workflow via backend API
	const componentId = buttonIndex !== undefined 
		? `button_${nodeId}_${buttonIndex}`
		: `${componentType}_${nodeId}_${Date.now()}`;
	
	// Get component metadata (e.g., button label)
	const nodeData = node.data || {};
	let componentMetadata: Record<string, any> | undefined;
	if (workflowType === 'BUTTON_HANDLER' && Array.isArray(nodeData.buttons) && buttonIndex !== undefined) {
		const button = nodeData.buttons[buttonIndex];
		if (button?.label) {
			componentMetadata = { label: button.label };
		}
	}
	
	// First, create the child workflow structure via the normal workflow creation endpoint
	// We'll create it as a new workflow, then link it
	const createResponse = await apiFetch(
		fetch,
		'/workflows',
		session,
		{
			useV2: true,
			method: 'POST',
			extraHeaders: { 'Content-Type': 'application/json' },
			body: JSON.stringify(childWorkflow)
		},
		cookies
	);
	
	if (!createResponse.ok) {
		const errorText = await createResponse.text();
		console.error('[WorkflowAI] Failed to create child workflow:', createResponse.status, errorText);
		return { success: false, error: `Failed to create child workflow: ${createResponse.status} ${errorText}` };
	}
	
	const createResult = await createResponse.json();
	const createdWorkflow = createResult.data || createResult;
	
	if (!createdWorkflow?.snowflakeID) {
		return { success: false, error: 'Child workflow created but missing snowflakeID' };
	}
	
	// Now link it to the parent component
	const nodeDataCopy = { ...nodeData };
	if (workflowType === 'BUTTON_HANDLER') {
		if (!Array.isArray(nodeDataCopy.buttons)) {
			return { success: false, error: `Node "${nodeId}" does not have a buttons array` };
		}
		const idx = buttonIndex !== undefined ? buttonIndex : nodeDataCopy.buttons.findIndex((b: any) => !b.workflow_id);
		if (idx < 0 || idx >= nodeDataCopy.buttons.length) {
			return { success: false, error: `Invalid button index ${idx}` };
		}
		nodeDataCopy.buttons[idx] = { ...nodeDataCopy.buttons[idx], workflow_id: createdWorkflow.snowflakeID };
	} else if (workflowType === 'SELECT_HANDLER') {
		if (!nodeDataCopy.select_menu) {
			return { success: false, error: `Node "${nodeId}" does not have a select_menu` };
		}
		nodeDataCopy.select_menu = { ...nodeDataCopy.select_menu, workflow_id: createdWorkflow.snowflakeID };
	} else if (workflowType === 'MODAL_HANDLER') {
		nodeDataCopy.workflow_id = createdWorkflow.snowflakeID;
	}
	
	node.data = nodeDataCopy;
	
	return {
		success: true,
		result: {
			message: `Child workflow (${workflowType}) created and linked for node "${nodeId}" with ${nodes.length} nodes.`,
			workflowId: createdWorkflow.snowflakeID
		}
	};
}

async function handleStreamingRequest(
	openrouter: OpenRouter,
	conversationMessages: AIMessage[],
	tools: any[],
	workflow: Workflow,
	blockDefinitions: any[],
	functionCalls: Array<{ name: string; args: any; result: any }>,
	guildId: string,
	session: any,
	cookies: any,
	abort: AbortController
): Promise<Response> {
	const encoder = new TextEncoder();
	
	const stream = new ReadableStream({
		async start(controller) {
			try {
				const maxIterations = 10;
				let iteration = 0;

				while (iteration < maxIterations) {
					abort.signal.throwIfAborted();
					iteration++;

					// Convert messages to OpenRouter format
					const openRouterMessages = conversationMessages.map((msg) => {
						if (msg.role === 'tool') {
							if (!msg.tool_call_id) return null;
							return {
								role: 'tool' as const,
								content: msg.content,
								toolCallId: msg.tool_call_id,
								name: msg.name || ''
							};
						}
						if (msg.role === 'assistant') {
							const assistantMsg: any = {
								role: 'assistant' as const,
								content: msg.content || ''
							};
							if (msg.toolCalls && msg.toolCalls.length > 0) {
								assistantMsg.toolCalls = msg.toolCalls;
							}
							return assistantMsg;
						}
						return {
							role: msg.role as 'system' | 'user' | 'assistant',
							content: msg.content || ''
						};
					}).filter((msg): msg is NonNullable<typeof msg> => msg !== null);

					let accumulatedContent = '';
					let thinkingContent = ''; // Content before tool calls
					const currentToolCalls: Record<number, any> = {};
					let hasSeenToolCalls = false;

					// Send streaming request
					const chatRequest = {
						model: 'google/gemini-3-flash-preview',
						messages: openRouterMessages,
						tools: tools,
						toolChoice: 'auto',
						temperature: 0.3,
						maxTokens: 4000,
						stream: true
					} satisfies Parameters<typeof openrouter.chat.send>[0] & { stream: true };
					const response = await openrouter.chat.send(chatRequest);

					// Stream response chunks
					for await (const chunk of response) {
						// Handle different chunk formats
						const choice = chunk.choices?.[0];
						if (!choice) continue;

						const delta = choice.delta || {};
						
						// Stream content
						// Content before tool calls is "thinking", after is final response
						if (delta.content) {
							if (!hasSeenToolCalls) {
								thinkingContent += delta.content;
							} else {
								accumulatedContent += delta.content;
							}
							controller.enqueue(
								encoder.encode(sendSSE({
									type: 'content',
									content: delta.content
								}))
							);
						}

						// Stream tool calls
						const toolCallsDelta = (delta as any).tool_calls || delta.toolCalls || [];
						if (toolCallsDelta.length > 0) {
							hasSeenToolCalls = true;
						}
						
						for (const toolCallDelta of toolCallsDelta) {
							const index = toolCallDelta.index;
							if (index === undefined) continue;

							if (!currentToolCalls[index]) {
								currentToolCalls[index] = {
									id: toolCallDelta.id || '',
									type: toolCallDelta.type || 'function',
									function: {
										name: toolCallDelta.function?.name || '',
										arguments: toolCallDelta.function?.arguments || ''
									}
								};
								// Send tool call start event
								controller.enqueue(
									encoder.encode(sendSSE({
										type: 'tool_call_start',
										toolCall: currentToolCalls[index]
									}))
								);
							} else {
								// Append to arguments if streaming
								if (toolCallDelta.function?.arguments) {
									currentToolCalls[index].function.arguments += toolCallDelta.function.arguments;
								}
							}
						}
					}

					// Add assistant message to conversation (combine thinking + final content)
					const totalContent = (thinkingContent + accumulatedContent).trim();
					if (totalContent || Object.keys(currentToolCalls).length > 0) {
						const assistantMessage: AIMessage = {
							role: 'assistant',
							content: totalContent
						};
						const toolCallsArray = Object.values(currentToolCalls);
						if (toolCallsArray.length > 0) {
							assistantMessage.toolCalls = toolCallsArray;
						}
						conversationMessages.push(assistantMessage);
					}

					// Process tool calls if any
					const toolCallsArray = Object.values(currentToolCalls);
					if (toolCallsArray.length > 0) {
						for (const toolCall of toolCallsArray) {
							abort.signal.throwIfAborted();
							const functionName = toolCall.function?.name || '';
							const toolCallId = toolCall.id || '';
							let functionArgs: any;

							try {
								const argsStr = toolCall.function?.arguments || '{}';
								functionArgs = typeof argsStr === 'string' ? JSON.parse(argsStr) : argsStr;
							} catch (e) {
								controller.enqueue(
									encoder.encode(sendSSE({
										type: 'tool_call_error',
										toolCallId,
										error: 'Invalid function arguments format'
									}))
								);
								continue;
							}

							// Send tool execution start
							controller.enqueue(
								encoder.encode(sendSSE({
									type: 'tool_call_executing',
									toolCallId,
									functionName,
									args: functionArgs
								}))
							);

							// Execute function
							let result;
							try {
								if (functionName === 'create_child_workflow') {
									// Handle create_child_workflow specially - it needs to make an API call
									result = await createChildWorkflowViaAPI(
										functionArgs,
										workflow,
										guildId,
										session,
										cookies
									);
								} else {
									result = executeFunctionCall(functionName, functionArgs, workflow, blockDefinitions, {
										guildId,
										session,
										cookies,
										apiFetch
									});
								}
							} catch (e) {
								console.error(`[WorkflowAI] Error executing function ${functionName}:`, e);
								result = {
									success: false,
									error: e instanceof Error ? e.message : String(e)
								};
							}

							// Send tool execution result
							controller.enqueue(
								encoder.encode(sendSSE({
									type: 'tool_call_result',
									toolCallId,
									functionName,
									result: result
								}))
							);

							// Add result to conversation
							conversationMessages.push({
								role: 'tool',
								content: JSON.stringify(result),
								tool_call_id: toolCallId,
								name: functionName
							});

							functionCalls.push({
								name: functionName,
								args: functionArgs,
								result: result
							});
						}
					} else {
						// No more tool calls, we're done
						break;
					}
				}

				// Send final workflow state
				const hasNodes = (workflow.nodes?.length || 0) > 0;
				const validation = validateWorkflow(workflow, blockDefinitions);

				controller.enqueue(
					encoder.encode(sendSSE({
						type: 'done',
						workflow: hasNodes ? workflow : undefined,
						validation: validation,
						functionCalls: functionCalls
					}))
				);

				controller.close();
			} catch (error) {
				if (abort.signal.aborted) return;
				controller.enqueue(
					encoder.encode(sendSSE({
						type: 'error',
						error: error instanceof Error ? error.message : 'Unknown error occurred'
					}))
				);
				controller.close();
			}
		},
		cancel() {
			abort.abort();
		}
	});

	return new Response(stream, {
		headers: {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache',
			'Connection': 'keep-alive'
		}
	});
}
