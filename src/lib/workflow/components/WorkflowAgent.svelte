<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Bot, X, Send, Loader2, AlertCircle, Sparkles, Check } from 'lucide-svelte';
	import type { Workflow } from '$lib/types/workflow';
	import type { BlockDefinition } from '$lib/types/blockDefinition';
	import { fetchBlockDefinitions } from '../blocks/blockService';
	import GuildRenderedContent from '$lib/components/GuildRenderedContent.svelte';
	import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
	import AiDisabledOverlay from '$lib/components/ai/AiDisabledOverlay.svelte';
	import type { AIMessage, WorkflowAgentResponse } from '../ai/types';

	interface Props {
		workflow: Workflow | null;
		guildId: string;
		onWorkflowUpdate?: (workflow: Workflow) => void;
		aiDisabled?: boolean;
		aiDisabledReason?: string;
	}

	interface TimelineItem {
		type: 'thinking' | 'tool_call' | 'content';
		content?: string;
		toolCall?: { id: string; name: string; status: 'pending' | 'executing' | 'complete' | 'error' };
	}

	interface ExtendedAIMessage extends Omit<AIMessage, 'toolCalls'> {
		timeline?: TimelineItem[]; // Chronological sequence of events
		toolCalls?: Array<{ id: string; name: string; status: 'pending' | 'executing' | 'complete' | 'error' }>; // Keep for backwards compat
		thinkingContent?: string; // Keep for backwards compat
	}

	let { workflow, guildId, onWorkflowUpdate, aiDisabled = false, aiDisabledReason }: Props = $props();

	let isOpen = $state(false);
	let isMinimized = $state(false);
	let messages = $state<ExtendedAIMessage[]>([]);
	let inputValue = $state('');
	let loading = $state(false);
	let error: string | null = $state(null);
	let blockDefinitions = $state<BlockDefinition[]>([]);
	let position = $state({ x: 0, y: 0 });
	let streamingContent = $state('');
	let thinkingContent = $state(''); // Content that appears before tool calls (CoT/reasoning)
	let currentToolCalls = $state<Array<{ id: string; name: string; status: 'pending' | 'executing' | 'complete' | 'error' }>>([]);
	let isStreaming = $state(false);
	let isThinking = $state(false); // True when we're in the thinking phase (before tool calls)
	let currentMessageIndex = $state<number | null>(null); // Track which message we're currently building

	onMount(() => {
		// Initialize position on mount
		position = { x: window.innerWidth - 420, y: window.innerHeight - 600 };
	});
	let isDragging = $state(false);
	let dragOffset = $state({ x: 0, y: 0 });
	let hasChanges = $state(false);
	let pendingWorkflow: Workflow | null = $state(null);
	
	// Save workflow to backend (similar to edit page)
	async function saveWorkflow(workflowToSave: Workflow): Promise<Workflow | null> {
		try {
			if (!workflowToSave) {
				throw new Error('No workflow data to save');
			}
			
			const currentWorkflowId = workflowToSave.snowflakeID;
			if (!currentWorkflowId) {
				throw new Error('Workflow missing snowflakeID');
			}
			
			const path = `/workflows/${currentWorkflowId}`;
			
			const response = await fetch('/api/workflows', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					path,
					...workflowToSave
				})
			});
			
			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to save workflow' }));
				throw new Error(errorData.error || 'Failed to save workflow');
			}
			
			const result = await response.json();
			const savedWorkflow = result.data || result;
			
			if (savedWorkflow && savedWorkflow.snowflakeID) {
				return savedWorkflow;
			}
			
			return null;
		} catch (e) {
			const errorMessage = e instanceof Error ? e.message : 'Failed to save workflow';
			console.error('[WorkflowAgent] Save error:', errorMessage);
			throw e;
		}
	}

	onMount(async () => {
		blockDefinitions = await fetchBlockDefinitions();
	});

	function handleHeaderMouseDown(e: MouseEvent) {
		// Only allow dragging from header, and not from buttons
		if ((e.target as HTMLElement).closest('button')) {
			return;
		}
		isDragging = true;
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		dragOffset = {
			x: e.clientX - rect.left,
			y: e.clientY - rect.top
		};
	}

	function handleMouseMove(e: MouseEvent) {
		if (!isDragging) return;
		position = {
			x: e.clientX - dragOffset.x,
			y: e.clientY - dragOffset.y
		};
		// Keep within viewport
		position.x = Math.max(0, Math.min(position.x, window.innerWidth - 400));
		position.y = Math.max(0, Math.min(position.y, window.innerHeight - 100));
	}

	function handleMouseUp() {
		isDragging = false;
	}

	function formatWorkflowErrorMessage(errorMessage: string, code?: string) {
		if (code === 'INSUFFICIENT_CREDITS') {
			return 'Insufficient AI credits. An admin can add more in the dashboard.';
		}

		if (code === 'PROVIDER_NOT_CONFIGURED') {
			return 'AI provider is not configured right now.';
		}

		if (code === 'AI_DISABLED') {
			return 'Cool Bot is no longer being actively developed or maintained. AI features have been disabled globally to reduce ongoing costs.';
		}

		return errorMessage;
	}

	async function sendMessage() {
		if (!inputValue.trim() || loading || aiDisabled) return;

		const userMessage: ExtendedAIMessage = {
			role: 'user',
			content: inputValue.trim()
		};

		messages = [...messages, userMessage];
		inputValue = '';
		loading = true;
		error = null;
		streamingContent = '';
		thinkingContent = ''; // Clear thinking content for new message
		currentToolCalls = [];
		currentMessageIndex = null; // Reset for new message
		isStreaming = true;
		isThinking = false; // Will be set to true when we receive thinking content

		try {
			const response = await fetch('/api/workflows/ai', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'Accept': 'text/event-stream'
				},
				body: JSON.stringify({
					guildId,
					messages: messages.map(m => ({ role: m.role, content: m.content, toolCalls: m.toolCalls as any })),
					currentWorkflow: workflow,
					blockDefinitions,
					stream: true
				})
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
				throw new Error(
					formatWorkflowErrorMessage(
						errorData.error || `Request failed with status ${response.status}`,
						errorData.code
					)
				);
			}

			// Handle streaming response
			if (response.headers.get('content-type')?.includes('text/event-stream')) {
				const reader = response.body?.getReader();
				const decoder = new TextDecoder();

				if (!reader) {
					throw new Error('No response body');
				}

				let buffer = '';
				let finalWorkflow: Workflow | undefined;
				
				// Initialize assistant message index when streaming starts
				// Create a placeholder assistant message that we'll update as content arrives
				if (currentMessageIndex === null) {
					const assistantMessage: ExtendedAIMessage = {
						role: 'assistant',
						content: '',
						timeline: [],
						toolCalls: []
					};
					messages = [...messages, assistantMessage];
					currentMessageIndex = messages.length - 1;
				}

				while (true) {
					const { done, value } = await reader.read();
					if (done) break;

					buffer += decoder.decode(value, { stream: true });
					const lines = buffer.split('\n');
					buffer = lines.pop() || '';

					for (const line of lines) {
						if (line.startsWith('data: ')) {
							try {
								const data = JSON.parse(line.slice(6));
								
								switch (data.type) {
									case 'content':
										// Content can be either thinking (before tool calls) or final response
										// We'll determine this based on whether tool calls happen later
										// For now, accumulate in streamingContent - we'll move to thinking if tool calls appear
										streamingContent += data.content;
										// Update current message with timeline
										if (currentMessageIndex !== null && messages[currentMessageIndex]) {
											const currentMsg = messages[currentMessageIndex];
											const timeline = currentMsg.timeline || [];
											
											// Create new timeline array with updated content (for Svelte reactivity)
											let updatedTimeline: TimelineItem[];
											if (currentToolCalls.length === 0) {
												// No tool calls yet - this is regular content (not thinking)
												// Update last content item or add new
												const lastContentIndex = timeline.findLastIndex(item => item.type === 'content');
												if (lastContentIndex >= 0) {
													// Replace the content item with updated content
													updatedTimeline = [
														...timeline.slice(0, lastContentIndex),
														{ type: 'content' as const, content: streamingContent },
														...timeline.slice(lastContentIndex + 1)
													];
												} else {
													// Add new content item
													updatedTimeline = [...timeline, { type: 'content' as const, content: streamingContent }];
												}
											} else {
												// Tool calls exist - this is final response content
												// Update last content item or add new
												const lastContentIndex = timeline.findLastIndex(item => item.type === 'content');
												if (lastContentIndex >= 0) {
													// Replace the content item with updated content
													updatedTimeline = [
														...timeline.slice(0, lastContentIndex),
														{ type: 'content' as const, content: streamingContent },
														...timeline.slice(lastContentIndex + 1)
													];
												} else {
													// Add new content item
													updatedTimeline = [...timeline, { type: 'content' as const, content: streamingContent }];
												}
											}
											
											// Content is always streamingContent (thinking is separate in timeline)
											const currentContent = streamingContent;
											
											messages[currentMessageIndex] = {
												...currentMsg,
												content: currentContent,
												timeline: updatedTimeline,
												toolCalls: [...currentToolCalls] as ExtendedAIMessage['toolCalls'],
												thinkingContent: thinkingContent || undefined
											};
										}
										break;
									
									case 'tool_call_start':
										// Tool calls starting - move any existing streamingContent to thinkingContent
										// since content before tool calls is reasoning
										if (streamingContent && currentToolCalls.length === 0) {
											thinkingContent = streamingContent;
											streamingContent = '';
											isThinking = true;
											// Update timeline to convert content item to thinking item
											if (currentMessageIndex !== null && messages[currentMessageIndex]) {
												const currentMsg = messages[currentMessageIndex];
												const timeline = currentMsg.timeline || [];
												// Find and replace the last content item with a thinking item
												const lastContentIndex = timeline.findLastIndex(item => item.type === 'content');
												if (lastContentIndex >= 0) {
													const updatedTimeline = [
														...timeline.slice(0, lastContentIndex),
														{ type: 'thinking' as const, content: thinkingContent },
														...timeline.slice(lastContentIndex + 1)
													];
													messages[currentMessageIndex] = {
														...currentMsg,
														timeline: updatedTimeline,
														thinkingContent: thinkingContent
													};
												}
											}
										}
										// Add new tool call to the list
										const newToolCall = {
											id: data.toolCall.id,
											name: data.toolCall.function.name,
											status: 'pending' as const
										};
										// Check if this tool call already exists (shouldn't, but be safe)
										const exists = currentToolCalls.find(tc => tc.id === newToolCall.id);
										if (!exists) {
											currentToolCalls = [...currentToolCalls, newToolCall];
											// Update current message with tool calls in timeline
											if (currentMessageIndex !== null && messages[currentMessageIndex]) {
												const currentMsg = messages[currentMessageIndex];
												const timeline = currentMsg.timeline || [];
												timeline.push({ 
													type: 'tool_call', 
													toolCall: { ...newToolCall }
												});
												messages[currentMessageIndex] = {
													...currentMsg,
													timeline: [...timeline],
													toolCalls: [...currentToolCalls] as ExtendedAIMessage['toolCalls'],
													thinkingContent: thinkingContent || undefined
												};
											}
										}
										break;
									
									case 'tool_call_executing':
										currentToolCalls = currentToolCalls.map(tc =>
											tc.id === data.toolCallId
												? { ...tc, status: 'executing' as const }
												: tc
										);
										// Update tool call in timeline
										if (currentMessageIndex !== null && messages[currentMessageIndex]) {
											const currentMsg = messages[currentMessageIndex];
											const timeline = currentMsg.timeline || [];
											// Create new timeline with updated tool call
											const updatedTimeline = timeline.map(item => {
												if (item.type === 'tool_call' && item.toolCall?.id === data.toolCallId && item.toolCall) {
													return { 
														...item, 
														toolCall: { 
															id: item.toolCall.id, 
															name: item.toolCall.name, 
															status: 'executing' as const 
														} 
													};
												}
												return item;
											});
											messages[currentMessageIndex] = {
												...currentMsg,
												timeline: updatedTimeline,
												toolCalls: [...currentToolCalls] as ExtendedAIMessage['toolCalls'],
												thinkingContent: thinkingContent || undefined
											};
										}
										break;
									
									case 'tool_call_result':
										currentToolCalls = currentToolCalls.map(tc =>
											tc.id === data.toolCallId
												? { ...tc, status: 'complete' as const }
												: tc
										);
										// Update tool call in timeline
										if (currentMessageIndex !== null && messages[currentMessageIndex]) {
											const currentMsg = messages[currentMessageIndex];
											const timeline = currentMsg.timeline || [];
											// Create new timeline with updated tool call
											const updatedTimeline = timeline.map(item => {
												if (item.type === 'tool_call' && item.toolCall?.id === data.toolCallId && item.toolCall) {
													return { 
														...item, 
														toolCall: { 
															id: item.toolCall.id, 
															name: item.toolCall.name, 
															status: 'complete' as const 
														} 
													};
												}
												return item;
											});
											messages[currentMessageIndex] = {
												...currentMsg,
												timeline: updatedTimeline,
												toolCalls: [...currentToolCalls] as ExtendedAIMessage['toolCalls'],
												thinkingContent: thinkingContent || undefined
											};
										}
										break;
									
									case 'tool_call_error':
										currentToolCalls = currentToolCalls.map(tc =>
											tc.id === data.toolCallId
												? { ...tc, status: 'error' as const }
												: tc
										);
										// Update tool call in timeline
										if (currentMessageIndex !== null && messages[currentMessageIndex]) {
											const currentMsg = messages[currentMessageIndex];
											const timeline = currentMsg.timeline || [];
											// Create new timeline with updated tool call
											const updatedTimeline = timeline.map(item => {
												if (item.type === 'tool_call' && item.toolCall?.id === data.toolCallId && item.toolCall) {
													return { 
														...item, 
														toolCall: { 
															id: item.toolCall.id, 
															name: item.toolCall.name, 
															status: 'error' as const 
														} 
													};
												}
												return item;
											});
											messages[currentMessageIndex] = {
												...currentMsg,
												timeline: updatedTimeline,
												toolCalls: [...currentToolCalls] as ExtendedAIMessage['toolCalls'],
												thinkingContent: thinkingContent || undefined
											};
										}
										break;
									
									case 'done':
										finalWorkflow = data.workflow;
										if (finalWorkflow && finalWorkflow.nodes && finalWorkflow.nodes.length > 0) {
											// Auto-save the workflow if it's new or has changes
											const workflowToSave: Workflow = { ...finalWorkflow };
											if (!workflowToSave.snowflakeID || workflowToSave.snowflakeID === '') {
												// Generate ID for new workflow (same as edit page)
												workflowToSave.snowflakeID = Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
											}
											// Ensure guildId is set
											if (!workflowToSave.guildId) {
												workflowToSave.guildId = guildId;
											}
											// Ensure timestamps are set
											if (!workflowToSave.createdAt) {
												workflowToSave.createdAt = Date.now();
											}
											workflowToSave.updatedAt = Date.now();
											
											// Save workflow to backend
											saveWorkflow(workflowToSave).then((savedWorkflow) => {
												if (savedWorkflow && onWorkflowUpdate) {
													onWorkflowUpdate(savedWorkflow);
												}
											}).catch((err) => {
												console.error('[WorkflowAgent] Failed to auto-save workflow:', err);
												error = `Failed to save workflow: ${err instanceof Error ? err.message : 'Unknown error'}`;
												// Still update the workflow even if save failed
												if (onWorkflowUpdate) {
													onWorkflowUpdate(workflowToSave);
												}
											});
										}
										// Final content should only be streamingContent, not thinking (thinking is separate in timeline)
										const finalContent = streamingContent.trim() || (thinkingContent.trim() || 'Workflow updated successfully');
										// Update or add final message with tool calls and thinking content
										if (currentMessageIndex !== null && messages[currentMessageIndex]) {
											// Update existing message
											const currentMsg = messages[currentMessageIndex];
											const timeline = currentMsg.timeline || [];
											
											// Ensure final content is in timeline (only streamingContent, not thinking)
											const lastContent = timeline.findLast(item => item.type === 'content');
											if (lastContent) {
												lastContent.content = streamingContent.trim();
											} else if (streamingContent.trim()) {
												// Only add content item if there's actual streaming content
												timeline.push({ type: 'content', content: streamingContent.trim() });
											}
											
											messages[currentMessageIndex] = {
												...currentMsg,
												content: streamingContent.trim() || '', // Only set streamingContent as message content
												timeline: [...timeline],
												toolCalls: [...currentToolCalls] as ExtendedAIMessage['toolCalls'],
												thinkingContent: thinkingContent || undefined
											};
										} else {
											// This shouldn't happen since we initialize currentMessageIndex at start
											// But handle it just in case
											const timeline: TimelineItem[] = [];
											if (thinkingContent) {
												timeline.push({ type: 'thinking', content: thinkingContent });
											}
											for (const tc of currentToolCalls) {
												timeline.push({ type: 'tool_call', toolCall: { ...tc } });
											}
											if (streamingContent) {
												timeline.push({ type: 'content', content: finalContent });
											}
											const newMessage: ExtendedAIMessage = {
												role: 'assistant',
												content: finalContent,
												timeline,
												toolCalls: [...currentToolCalls] as ExtendedAIMessage['toolCalls'],
												thinkingContent: thinkingContent || undefined
											};
											messages = [...messages, newMessage];
											currentMessageIndex = messages.length - 1;
										}
										currentMessageIndex = null;
										// Clear streaming state
										streamingContent = '';
										thinkingContent = ''; // Clear thinking content after message is complete
										currentToolCalls = []; // Clear tool calls after message is complete
										isStreaming = false;
										isThinking = false;
										break;
									
									case 'error':
										throw new Error(
											formatWorkflowErrorMessage(data.error || 'Workflow AI request failed', data.code)
										);
								}
							} catch (e) {
								console.error('[WorkflowAgent] Error parsing SSE data:', e, line);
							}
						}
					}
				}
			} else {
				// Fallback to non-streaming
				const data: WorkflowAgentResponse = await response.json();

				if (!data.success) {
					throw new Error(data.error || 'Request failed');
				}

				if (data.workflow && data.workflow.nodes && data.workflow.nodes.length > 0) {
					if (onWorkflowUpdate) {
						onWorkflowUpdate(data.workflow);
					}
				}

				if (data.message) {
					messages = [
						...messages,
						{
							role: 'assistant',
							content: data.message
						}
					];
				}
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'An error occurred';
			messages = [
				...messages,
				{
					role: 'assistant',
					content: `Error: ${error}`
				}
			];
			streamingContent = '';
			thinkingContent = ''; // Clear thinking content on error
			currentToolCalls = [];
		} finally {
			loading = false;
			isStreaming = false;
			isThinking = false;
		}
	}

	function applyChanges() {
		if (pendingWorkflow && onWorkflowUpdate) {
			onWorkflowUpdate(pendingWorkflow);
			hasChanges = false;
			pendingWorkflow = null;
		}
	}

	function clearChat() {
		messages = [];
		hasChanges = false;
		pendingWorkflow = null;
		error = null;
		thinkingContent = '';
		currentToolCalls = [];
		streamingContent = '';
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			sendMessage();
		}
	}
</script>


{#if !isOpen}
	<!-- Floating button to open agent -->
	<button
		class="fixed bottom-6 right-6 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg hover:shadow-xl transition-all z-50 flex items-center justify-center hover:scale-110"
		onclick={() => {
			isOpen = true;
			isMinimized = false;
		}}
		title="Open AI Workflow Assistant"
	>
		<Sparkles class="w-6 h-6" />
	</button>
{:else}
	<!-- Chat widget -->
	<div
		class="fixed w-96 bg-background border border-border rounded-lg shadow-2xl z-50 flex flex-col"
		style="left: {position.x}px; top: {position.y}px;"
	>
		<!-- Header -->
		<div
			class="flex items-center justify-between p-4 border-b border-border bg-muted/50 rounded-t-lg cursor-move"
			onmousedown={handleHeaderMouseDown}
			role="button"
			tabindex="0"
			aria-label="Drag to move AI assistant"
		>
			<div class="flex items-center gap-2">
				<Bot class="w-5 h-5" />
				<h3 class="font-semibold">AI Assistant</h3>
			</div>
			<div class="flex items-center gap-2">
				{#if hasChanges}
					<Button
						variant="ghost"
						size="sm"
						onclick={applyChanges}
						title="Apply changes to workflow"
					>
						<Check class="w-4 h-4 mr-1" />
						Apply
					</Button>
				{/if}
				<Button
					variant="ghost"
					size="icon"
					onclick={() => {
						isMinimized = !isMinimized;
					}}
					title={isMinimized ? 'Expand' : 'Minimize'}
				>
					{isMinimized ? '+' : '-'}
				</Button>
				<Button
					variant="ghost"
					size="icon"
					onclick={() => {
						isOpen = false;
					}}
					title="Close"
				>
					<X class="w-4 h-4" />
				</Button>
			</div>
		</div>

		{#if !isMinimized}
			<div class="relative flex min-h-0 flex-1 flex-col">
				{#if aiDisabled}
					<AiDisabledOverlay reason={aiDisabledReason} guildId={guildId} />
				{/if}
				<div class="flex min-h-0 flex-1 flex-col {aiDisabled ? 'opacity-45' : ''}">
			<!-- Messages -->
			<div class="flex-1 overflow-y-auto p-4 space-y-4 min-h-[400px] max-h-[500px]">
				{#if messages.length === 0}
					<div class="text-center text-muted-foreground py-8">
						<Bot class="w-12 h-12 mx-auto mb-4 opacity-50" />
						<p class="text-sm">Ask me to create or modify your workflow!</p>
						<p class="text-xs mt-2">Try: "Create a slash command that sends a welcome message"</p>
					</div>
				{:else}
					<!-- Cursor-style message display: vertical layout, user in box, assistant not -->
					<div class="space-y-6">
						{#each messages as message, index (index)}
							<div class="space-y-2">
								{#if message.role === 'user'}
									<!-- User message in a box -->
									<div class="bg-muted/50 border border-border rounded-md px-4 py-3">
										<DiscordMentionText content={message.content} serverId={guildId} tag="p" class="text-sm whitespace-pre-wrap" />
									</div>
								{:else}
									<!-- Assistant message - no box, just text -->
									<div class="space-y-3">
										{#if message.timeline && message.timeline.length > 0}
											<!-- Render timeline chronologically -->
											{#each message.timeline as item}
												{#if item.type === 'thinking'}
													<div class="space-y-2">
														<div class="flex items-center gap-2">
															{#if isStreaming && index === messages.length - 1 && currentToolCalls.length === 0}
																<Loader2 class="w-3 h-3 animate-spin text-muted-foreground" />
																<span class="text-xs font-medium text-muted-foreground italic">Thinking...</span>
															{:else}
																<Check class="w-3 h-3 text-muted-foreground" />
																<span class="text-xs font-medium text-muted-foreground italic">Reasoning</span>
															{/if}
														</div>
														<p class="text-sm whitespace-pre-wrap text-muted-foreground italic pl-5 border-l-2 border-muted leading-relaxed">
															{item.content || ''}
															{#if isStreaming && index === messages.length - 1 && currentToolCalls.length === 0}
																<span class="inline-block w-2 h-4 bg-muted-foreground animate-pulse ml-1">|</span>
															{/if}
														</p>
													</div>
												{:else if item.type === 'tool_call' && item.toolCall}
													<div class="flex items-center gap-2 text-xs pl-5 border-l-2 border-muted py-1">
														{#if item.toolCall.status === 'pending'}
															<Loader2 class="w-3 h-3 animate-spin text-muted-foreground" />
															<span class="text-muted-foreground">Calling <code class="px-1 py-0.5 bg-muted rounded text-xs">{item.toolCall.name}</code>...</span>
														{:else if item.toolCall.status === 'executing'}
															<Loader2 class="w-3 h-3 animate-spin text-primary" />
															<span class="text-primary">Executing <code class="px-1 py-0.5 bg-muted rounded text-xs">{item.toolCall.name}</code>...</span>
														{:else if item.toolCall.status === 'complete'}
															<Check class="w-3 h-3 text-green-500" />
															<span class="text-muted-foreground"><code class="px-1 py-0.5 bg-muted rounded text-xs">{item.toolCall.name}</code> completed</span>
														{:else if item.toolCall.status === 'error'}
															<AlertCircle class="w-3 h-3 text-destructive" />
															<span class="text-destructive"><code class="px-1 py-0.5 bg-muted rounded text-xs">{item.toolCall.name}</code> failed</span>
														{/if}
													</div>
												{:else if item.type === 'content'}
													<div class="prose prose-sm max-w-none dark:prose-invert">
														<div class="text-sm leading-relaxed">
															<GuildRenderedContent content={item.content || ''} serverId={guildId} />
															{#if isStreaming && index === messages.length - 1 && item === message.timeline[message.timeline.length - 1]}
																<span class="inline-block w-2 h-4 bg-foreground animate-pulse ml-1">|</span>
															{/if}
														</div>
													</div>
												{/if}
											{/each}
										{:else}
											<!-- Fallback: show old format if no timeline -->
											{#if message.thinkingContent}
												<div class="space-y-2">
													<div class="flex items-center gap-2">
														<Check class="w-3 h-3 text-muted-foreground" />
														<span class="text-xs font-medium text-muted-foreground italic">Reasoning</span>
													</div>
													<p class="text-sm whitespace-pre-wrap text-muted-foreground italic pl-5 border-l-2 border-muted leading-relaxed">
														{message.thinkingContent}
													</p>
												</div>
											{/if}
											
											{#if message.toolCalls && message.toolCalls.length > 0}
												<div class="space-y-2">
													{#each message.toolCalls as toolCall}
														<div class="flex items-center gap-2 text-xs pl-5 border-l-2 border-muted py-1">
															{#if toolCall.status === 'pending'}
																<Loader2 class="w-3 h-3 animate-spin text-muted-foreground" />
																<span class="text-muted-foreground">Calling <code class="px-1 py-0.5 bg-muted rounded text-xs">{toolCall.name}</code>...</span>
															{:else if toolCall.status === 'executing'}
																<Loader2 class="w-3 h-3 animate-spin text-primary" />
																<span class="text-primary">Executing <code class="px-1 py-0.5 bg-muted rounded text-xs">{toolCall.name}</code>...</span>
															{:else if toolCall.status === 'complete'}
																<Check class="w-3 h-3 text-green-500" />
																<span class="text-muted-foreground"><code class="px-1 py-0.5 bg-muted rounded text-xs">{toolCall.name}</code> completed</span>
															{:else if toolCall.status === 'error'}
																<AlertCircle class="w-3 h-3 text-destructive" />
																<span class="text-destructive"><code class="px-1 py-0.5 bg-muted rounded text-xs">{toolCall.name}</code> failed</span>
															{/if}
														</div>
													{/each}
												</div>
											{/if}
											
											{#if message.content}
												<div class="prose prose-sm max-w-none dark:prose-invert">
													<div class="text-sm leading-relaxed">
														<GuildRenderedContent content={message.content} serverId={guildId} />
													</div>
												</div>
											{/if}
										{/if}
									</div>
								{/if}
							</div>
						{/each}
						
						<!-- Current streaming state - only show if we're streaming and message hasn't been created yet -->
						{#if isStreaming && currentMessageIndex === null}
							<div class="space-y-3">
								<!-- Thinking/Reasoning content (CoT) - only show if not in a message yet -->
								{#if thinkingContent && currentToolCalls.length === 0}
									<div class="space-y-2">
										<div class="flex items-center gap-2">
											{#if isThinking}
												<Loader2 class="w-3 h-3 animate-spin text-muted-foreground" />
												<span class="text-xs font-medium text-muted-foreground italic">Thinking...</span>
											{:else}
												<Check class="w-3 h-3 text-muted-foreground" />
												<span class="text-xs font-medium text-muted-foreground italic">Reasoning</span>
											{/if}
										</div>
										<p class="text-sm whitespace-pre-wrap text-muted-foreground italic pl-5 border-l-2 border-muted leading-relaxed">
											{thinkingContent}
											{#if isThinking}
												<span class="inline-block w-2 h-4 bg-muted-foreground animate-pulse ml-1">|</span>
											{/if}
										</p>
									</div>
								{/if}
								
								<!-- Streaming content (only if not in message timeline yet) -->
								{#if streamingContent}
									<div class="prose prose-sm max-w-none dark:prose-invert">
										<div class="text-sm leading-relaxed">
											<GuildRenderedContent content={streamingContent} serverId={guildId} />
											<span class="inline-block w-2 h-4 bg-foreground animate-pulse ml-1">|</span>
										</div>
									</div>
								{/if}
							</div>
						{/if}
					</div>
				{/if}

				{#if loading && !isStreaming}
					<div class="flex justify-start">
						<div class="bg-muted rounded-lg px-4 py-2 flex items-center gap-2">
							<Loader2 class="w-4 h-4 animate-spin" />
							<span class="text-sm text-muted-foreground">Thinking...</span>
						</div>
					</div>
				{/if}

				{#if error}
					<div class="flex justify-start">
						<div class="bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-2 flex items-center gap-2">
							<AlertCircle class="w-4 h-4 text-destructive" />
							<span class="text-sm text-destructive">{error}</span>
						</div>
					</div>
				{/if}
			</div>

			<!-- Input area -->
			<div class="border-t border-border p-4 space-y-2">
				<div class="flex gap-2">
					<Input
						bind:value={inputValue}
						placeholder="Describe what you want to create or modify..."
						onkeydown={handleKeyDown}
						disabled={loading || aiDisabled}
						class="flex-1"
					/>
					<Button onclick={sendMessage} disabled={loading || aiDisabled || !inputValue.trim()}>
						{#if loading}
							<Loader2 class="w-4 h-4 animate-spin" />
						{:else}
							<Send class="w-4 h-4" />
						{/if}
					</Button>
				</div>
				<div class="flex gap-2">
					<Button variant="ghost" size="sm" onclick={clearChat} disabled={loading || aiDisabled}>
						Clear Chat
					</Button>
					{#if !workflow}
						<Button
							variant="ghost"
							size="sm"
							onclick={() => {
								messages = [
									{
										role: 'user',
										content: 'Create a new workflow from scratch'
									}
								];
								sendMessage();
							}}
							disabled={loading || aiDisabled}
						>
							New Workflow
						</Button>
					{/if}
				</div>
			</div>
				</div>
			</div>
		{/if}
	</div>
{/if}

<style>
	/* Prevent text selection while dragging */
	:global(body.dragging) {
		user-select: none;
		cursor: grabbing !important;
	}
</style>

<svelte:window
	onmousemove={(e) => {
		if (isDragging) {
			handleMouseMove(e);
			document.body.classList.add('dragging');
		}
	}}
	onmouseup={() => {
		if (isDragging) {
			handleMouseUp();
			document.body.classList.remove('dragging');
		}
	}}
/>
