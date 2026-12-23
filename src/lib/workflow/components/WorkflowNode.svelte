<script module>
	import type { Node } from '@xyflow/svelte';
	
	export type WorkflowNodeType = Node<
		{
			blockType: string;
			config: Record<string, any>;
		},
		'workflowNode'
	>;
</script>

<script lang="ts">
	import { Handle, Position, type NodeProps } from '@xyflow/svelte';
	import { getBlockDefinition } from '../blocks/blockService';
	import { openNodeConfig } from '../workflowContext.svelte';
	import * as Tooltip from '$lib/components/ui/tooltip';

	let { id, data }: NodeProps<WorkflowNodeType> = $props();
	
	let blockDef = $state<Awaited<ReturnType<typeof getBlockDefinition>>>(undefined);
	const color = $derived(blockDef?.color || '#6B7280');
	const subgraph = $derived((data as { subgraph?: { nodes?: unknown[] } } | undefined)?.subgraph);
	
	// Load block definition when blockType changes
	$effect(() => {
		const blockType = data?.blockType;
		
		if (blockType && blockType.trim() !== '') {
			getBlockDefinition(blockType).then(def => {
				if (def) {
					blockDef = def;
				} else {
					console.warn(`[WorkflowNode ${id}] Block definition not found for: "${blockType}"`);
					blockDef = undefined;
				}
			}).catch(err => {
				console.error(`[WorkflowNode ${id}] Failed to load block definition for "${blockType}":`, err);
				blockDef = undefined;
			});
		} else {
			console.warn(`[WorkflowNode ${id}] No blockType provided, data:`, data);
			blockDef = undefined;
		}
	});
	
	function handleOpenConfig() {
		openNodeConfig(id);
	}
	
	function handleDoubleClick() {
		// Check if this is a loop node that supports subgraphs
		const blockType = data?.blockType;
		if (blockType === 'for_loop' || blockType === 'while') {
			// Dispatch custom event to open subgraph editor
			const event = new CustomEvent('opensubgraph', {
				detail: { nodeId: id },
				bubbles: true
			});
			window.dispatchEvent(event);
		}
	}
</script>

<div
	role="article"
	class="workflow-node min-h-[120px] w-[280px] overflow-hidden rounded-lg border-2 bg-card shadow-md"
	style="border-color: {color};"
	ondblclick={handleDoubleClick}
>
	{#if blockDef}
		<!-- Input Handle -->
		{#if blockDef.inputs.some(input => input.type === 'flow')}
			{#each blockDef.inputs.filter(input => input.type === 'flow') as input}
				<Handle
					type="target"
					position={Position.Left}
					id={input.name}
				/>
			{/each}
		{:else if blockDef.id !== 'command_start' && blockDef.id !== 'button_start' && blockDef.id !== 'modal_start' && blockDef.id !== 'select_start'}
			<Handle
				type="target"
				position={Position.Left}
				id="input"
			/>
		{/if}

		<!-- Node Content -->
		<div class="flex h-full flex-col px-4 py-3 text-left">
			<div class="mb-1 flex items-start justify-between gap-2">
				<div class="flex min-w-0 items-start gap-2">
					<div
						class="mt-1 h-3 w-3 flex-shrink-0 rounded-full"
						style="background-color: {color}"
					></div>
					<span class="line-clamp-2 text-sm font-semibold text-foreground">{blockDef.label}</span>
					{#if (blockDef.id === 'for_loop' || blockDef.id === 'while') && subgraph}
						<span class="mt-0.5 flex-shrink-0 text-xs text-muted-foreground" title="Has subgraph">
							({subgraph.nodes?.length || 0} nodes)
						</span>
					{/if}
				</div>
				<button
					class="nodrag h-6 w-6 p-1 rounded hover:bg-muted"
					onclick={handleOpenConfig}
					type="button"
					aria-label="Open node configuration"
				>
					<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true">
						<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
						<circle cx="12" cy="12" r="3"/>
					</svg>
				</button>
			</div>
			<div class="min-h-0 flex-1 text-left">
			{#if blockDef.description}
				{@const maxLength = 110}
				{@const isLong = blockDef.description.length > maxLength}
				{@const truncated = isLong ? blockDef.description.substring(0, maxLength) + '...' : blockDef.description}
				{#if isLong}
					<Tooltip.Root>
						<Tooltip.Trigger>
							<p class="cursor-help text-left text-xs text-muted-foreground line-clamp-3">
								{truncated}
							</p>
						</Tooltip.Trigger>
						<Tooltip.Content>
							<p class="max-w-xs text-left">{blockDef.description}</p>
						</Tooltip.Content>
					</Tooltip.Root>
				{:else}
					<p class="text-left text-xs text-muted-foreground line-clamp-3">
						{blockDef.description}
					</p>
				{/if}
			{/if}
			</div>
		</div>

		<!-- Output Handles -->
		{#each blockDef.outputs.filter(output => output.type === 'flow') as output, index}
			<Handle
				type="source"
				position={Position.Right}
				id={output.name || undefined}
				style="top: {index === 0 ? '30%' : index === 1 ? '70%' : `${30 + (index * 20)}%`};"
			/>
		{/each}
	{:else}
		<div class="flex h-full items-center px-4 py-3 bg-destructive/10 rounded">
			<span class="text-sm text-destructive">
				Unknown block: {data?.blockType || 'unknown'}
			</span>
		</div>
	{/if}
</div>

<style>
	.workflow-node {
		position: relative;
	}
</style>
