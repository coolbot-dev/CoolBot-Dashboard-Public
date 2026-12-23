<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '$lib/components/ui/button';
	import { Textarea } from '$lib/components/ui/textarea';
	import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
	import AiDisabledOverlay from '$lib/components/ai/AiDisabledOverlay.svelte';
	import { Bot, X, Send, Loader2, Sparkles } from 'lucide-svelte';

	interface Props {
		serverId: string;
		aiDisabled?: boolean;
		aiDisabledReason?: string;
	}

	let { serverId, aiDisabled = false, aiDisabledReason }: Props = $props();

	let isOpen = $state(false);
	let isMinimized = $state(false);
	let messages = $state<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
	let inputValue = $state('');
	let loading = $state(false);
	let statusLine = $state<string | null>(null); // "Thinking...", "Calling get_top_rosters_by_attendance...", etc.
	let error = $state<string | null>(null);
	let position = $state({ x: 0, y: 0 });
	let isDragging = $state(false);
	let dragOffset = $state({ x: 0, y: 0 });

	onMount(() => {
		// Panel default: 44rem wide, ~85vh tall; position top-right
		const panelW = 720;
		position = { x: Math.max(16, window.innerWidth - panelW - 16), y: 24 };
	});

	function handleHeaderMouseDown(e: MouseEvent) {
		if ((e.target as HTMLElement).closest('button')) return;
		isDragging = true;
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		dragOffset = { x: e.clientX - rect.left, y: e.clientY - rect.top };
	}

	function handleMouseMove(e: MouseEvent) {
		if (!isDragging) return;
		position = { x: e.clientX - dragOffset.x, y: e.clientY - dragOffset.y };
		const panelW = 720;
		position.x = Math.max(0, Math.min(position.x, window.innerWidth - panelW));
		position.y = Math.max(0, Math.min(position.y, window.innerHeight - 120));
	}

	function handleMouseUp() {
		isDragging = false;
	}

	async function sendMessage() {
		if (!inputValue.trim() || loading || !serverId || aiDisabled) return;
		const userMessage = { role: 'user' as const, content: inputValue.trim() };
		messages = [...messages, userMessage];
		inputValue = '';
		loading = true;
		statusLine = null;
		error = null;
		const timezone = typeof Intl !== 'undefined' && Intl.DateTimeFormat ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined;
		try {
			const response = await fetch('/api/v2/analytics/chat/stream', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					serverId,
					messages: messages.map((m) => ({ role: m.role, content: m.content })),
					...(timezone && { timezone })
				})
			});
			if (!response.ok) {
				const result = await response.json().catch(() => ({}));
				error = (result as any).error || 'Request failed';
				messages = messages.slice(0, -1);
				return;
			}
			const reader = response.body?.getReader();
			const decoder = new TextDecoder();
			let buffer = '';
			let finalContent = '';
			while (reader) {
				const { done, value } = await reader.read();
				if (done) break;
				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split('\n');
				buffer = lines.pop() ?? '';
				let eventType = '';
				for (const line of lines) {
					if (line.startsWith('event: ')) {
						eventType = line.slice(7).trim();
					} else if (line.startsWith('data: ') && eventType) {
						try {
							const data = JSON.parse(line.slice(6)) as Record<string, unknown>;
							if (eventType === 'thinking') {
								statusLine = 'Thinking...';
							} else if (eventType === 'tool_call' && typeof data.name === 'string') {
								statusLine = `Calling ${data.name}...`;
							} else if (eventType === 'tool_result') {
								statusLine = 'Thinking...';
							} else if (eventType === 'done' && typeof data.content === 'string') {
								finalContent = data.content;
								statusLine = null;
							}
						} catch (_) {}
						eventType = '';
					}
				}
			}
			messages = [...messages, { role: 'assistant', content: finalContent || '' }];
		} catch (e) {
			error = e instanceof Error ? e.message : 'Request failed';
			messages = messages.slice(0, -1);
		} finally {
			loading = false;
			statusLine = null;
		}
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			sendMessage();
		}
	}
</script>

<svelte:window onmousemove={handleMouseMove} onmouseup={handleMouseUp} />

{#if !isOpen}
	<button
		class="analytics-chat-fab"
		onclick={() => {
			isOpen = true;
			isMinimized = false;
		}}
		title="Open Analytics AI"
	>
		<Sparkles class="w-6 h-6" />
	</button>
{:else}
	<div
		class="analytics-chat-panel"
		style="left: {position.x}px; top: {position.y}px;"
	>
		<div
			class="panel-header"
			onmousedown={handleHeaderMouseDown}
			role="button"
			tabindex="0"
			aria-label="Drag to move"
		>
			<div class="flex items-center gap-2">
				<Bot class="w-5 h-5" />
				<h3 class="font-semibold">Analytics AI</h3>
			</div>
			<div class="flex items-center gap-2">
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
				<Button variant="ghost" size="icon" onclick={() => (isOpen = false)} title="Close">
					<X class="w-4 h-4" />
				</Button>
			</div>
		</div>

		{#if !isMinimized}
			<div class="relative flex min-h-0 flex-1 flex-col">
				{#if aiDisabled}
					<AiDisabledOverlay reason={aiDisabledReason} guildId={serverId} />
				{/if}
				<div class="flex min-h-0 flex-1 flex-col {aiDisabled ? 'opacity-45' : ''}">
			<div class="panel-messages">
				{#if messages.length === 0}
					<div class="empty-state">
						<Bot class="w-12 h-12 mx-auto mb-4 opacity-50" />
						<p class="text-sm">Ask about analytics, rosters, KB, and more.</p>
						<p class="text-xs mt-2 text-muted-foreground">Peak times, top users, rosters, search KB...</p>
					</div>
				{:else}
					<div class="space-y-4">
						{#each messages as msg, index (index)}
							{#if msg.role === 'user'}
								<div class="bg-muted/50 border border-border rounded-md px-4 py-3">
									<DiscordMentionText content={msg.content} serverId={serverId} tag="p" class="text-sm whitespace-pre-wrap" />
								</div>
							{:else}
								<DiscordMentionText content={msg.content ?? ''} serverId={serverId} tag="p" class="text-sm whitespace-pre-wrap" />
							{/if}
						{/each}
						{#if loading}
							<div class="flex items-center gap-2 text-muted-foreground">
								<Loader2 class="w-4 h-4 animate-spin" />
								<span class="text-sm">{statusLine ?? 'Thinking...'}</span>
							</div>
						{/if}
					</div>
				{/if}
			</div>
			{#if error}
				<p class="text-destructive text-sm px-4 pb-2">{error}</p>
			{/if}
			<div class="panel-input">
				<Textarea
					placeholder="Ask about analytics, rosters, KB..."
					bind:value={inputValue}
					onkeydown={handleKeyDown}
					rows={2}
					class="min-h-[60px] resize-none flex-1"
					disabled={loading || aiDisabled}
				/>
				<Button
					type="button"
					size="icon"
					onclick={sendMessage}
					disabled={loading || aiDisabled || !inputValue.trim()}
					class="self-end"
				>
					<Send class="h-4 w-4" />
				</Button>
			</div>
				</div>
			</div>
		{/if}
	</div>
{/if}

<style>
	.analytics-chat-fab {
		position: fixed;
		bottom: 1.5rem;
		right: 1.5rem;
		width: 3.5rem;
		height: 3.5rem;
		border-radius: 9999px;
		background: hsl(var(--primary));
		color: hsl(var(--primary-foreground));
		box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1);
		z-index: 50;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: transform 0.2s, box-shadow 0.2s;
	}
	.analytics-chat-fab:hover {
		transform: scale(1.1);
		box-shadow: 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1);
	}
	.analytics-chat-panel {
		position: fixed;
		width: 44rem;
		max-width: calc(100vw - 2rem);
		max-height: 90vh;
		background: hsl(var(--background));
		border: 1px solid hsl(var(--border));
		border-radius: 0.5rem;
		box-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.25);
		z-index: 50;
		display: flex;
		flex-direction: column;
	}
	.panel-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem;
		border-bottom: 1px solid hsl(var(--border));
		background: hsl(var(--muted) / 0.5);
		border-radius: 0.5rem 0.5rem 0 0;
		cursor: move;
	}
	.panel-messages {
		flex: 1;
		overflow-y: auto;
		padding: 1rem;
		min-height: 400px;
		max-height: 70vh;
	}
	.empty-state {
		text-align: center;
		padding: 2rem 0;
		color: hsl(var(--muted-foreground));
	}
	.panel-input {
		display: flex;
		gap: 0.5rem;
		align-items: flex-end;
		padding: 0.75rem 1rem;
		border-top: 1px solid hsl(var(--border));
	}
	.panel-input :global(textarea) {
		flex: 1;
	}
</style>
