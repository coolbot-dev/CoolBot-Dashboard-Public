<script lang="ts">
	import { onMount } from 'svelte';
	import {
		SvelteFlow,
		Background,
		BackgroundVariant,
		Controls,
		MiniMap,
		addEdge,
		type Connection,
		type Node,
		type Edge
	} from '@xyflow/svelte';
	import '@xyflow/svelte/dist/style.css';
	import type { BlockDefinition } from '$lib/types/blockDefinition';
	import type { WorkflowGraph, WorkflowNode, WorkflowEdge } from '$lib/types/workflow';
	import { getBlocksByCategory, getBlockDefinition, getPaletteBlockState } from '../blocks/blockService';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import { Input } from '$lib/components/ui/input';
	import { X } from 'lucide-svelte';
	import WorkflowNodeComponent, { type WorkflowNodeType } from './WorkflowNode.svelte';
	import NodeConfigSidebar from './NodeConfigSidebar.svelte';
	import { setOpenNodeConfigHandler } from '../workflowContext.svelte';
	import { theme } from '$lib/stores/theme';
	import type { ColorMode } from '@xyflow/svelte';
	import * as Tooltip from '$lib/components/ui/tooltip';

	const nodeTypes = {
		workflowNode: WorkflowNodeComponent
	};

	let nodes = $state.raw<Node[]>([]);
	let edges = $state.raw<Edge[]>([]);
	let blockCategories = $state<Record<string, BlockDefinition[]>>({});
	let blocksCache = $state<BlockDefinition[]>([]);
	let blockSearch = $state('');
	let showAdvancedBlocks = $state(false);

	let colorMode: ColorMode = $state('dark');

	const categoryColors: Record<string, string> = {
		Entry: '#22C55E',
		Discord: '#3B82F6',
		Variables: '#8B5CF6',
		Functions: '#8B5CF6',
		'Control Flow': '#8B5CF6',
		'API & Data': '#F59E0B'
	};

	function getNodeColor(blockType: string): string {
		const block = blocksCache.find((entry) => entry.id === blockType);
		if (block) {
			return categoryColors[block.category] || block.color || '#6B7280';
		}
		return '#6B7280';
	}

	$effect(() => {
		const unsubscribe = theme.subscribe((currentTheme) => {
			colorMode = currentTheme === 'light' ? 'light' : 'dark';
		});
		return unsubscribe;
	});

	let selectedNode = $state<Node | null>(null);
	let showConfig = $state(false);

	setOpenNodeConfigHandler((nodeId: string) => {
		const node = nodes.find((entry) => entry.id === nodeId);
		if (node) {
			selectedNode = node;
			showConfig = true;
		}
	});

	let {
		parentNodeId,
		parentNodeType,
		initialSubgraph,
		enabledFeatures = [],
		showAdvancedBlocks: initialShowAdvancedBlocks = false,
		onclose,
		onsave
	}: {
		parentNodeId: string;
		parentNodeType: string;
		initialSubgraph: WorkflowGraph | null;
		enabledFeatures?: string[];
		showAdvancedBlocks?: boolean;
		onclose: () => void;
		onsave: (subgraph: WorkflowGraph) => void;
	} = $props();

	showAdvancedBlocks = initialShowAdvancedBlocks;

	const filteredBlockCategories = $derived.by(() => {
		const query = blockSearch.trim().toLowerCase();
		if (!query) {
			return blockCategories;
		}

		return Object.fromEntries(
			Object.entries(blockCategories)
				.map(([category, blocks]) => {
					const filteredBlocks = blocks.filter((block) =>
						[block.label, block.description, block.category, block.id]
							.filter(Boolean)
							.join(' ')
							.toLowerCase()
							.includes(query)
					);
					return [category, filteredBlocks];
				})
				.filter(([, blocks]) => blocks.length > 0)
		);
	});

	const filteredBlockEntries = $derived.by(
		() => Object.entries(filteredBlockCategories) as Array<[string, BlockDefinition[]]>
	);

	const visibleBlockCount = $derived.by(() =>
		filteredBlockEntries.reduce((count, [, blocks]) => count + blocks.length, 0)
	);

	function getSubgraphPaletteState(block: BlockDefinition) {
		return getPaletteBlockState(block, {
			showAdvanced: showAdvancedBlocks,
			enabledFeatures,
			context: 'subgraph',
			nodes: nodes.map((node) => ({
				type: String(node.data?.blockType || node.type || ''),
				blockType: String(node.data?.blockType || node.type || '')
			}))
		});
	}

	function handleConnect(connection: Connection) {
		edges = addEdge(connection, edges);
	}

	async function addNode(blockType: string, position: { x: number; y: number }) {
		const nodeId = `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
		const blockDef = await getBlockDefinition(blockType);
		const color = blockDef ? categoryColors[blockDef.category] || blockDef.color || '#6B7280' : '#6B7280';

		const newNode: Node = {
			id: nodeId,
			type: 'workflowNode',
			position,
			data: {
				blockType,
				config: {},
				color
			}
		};
		nodes = [...nodes, newNode];
	}

	function deleteNode(nodeId: string) {
		nodes = nodes.filter((node) => node.id !== nodeId);
		edges = edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId);
		if (selectedNode?.id === nodeId) {
			selectedNode = null;
			showConfig = false;
		}
	}

	function closeConfig() {
		showConfig = false;
		selectedNode = null;
	}

	function updateNodeConfig(nodeId: string, newConfig: Record<string, any>) {
		nodes = nodes.map((node) => {
			if (node.id === nodeId) {
				const existingConfig = (node.data?.config as Record<string, any> | undefined) ?? {};
				return {
					...node,
					data: {
						...node.data,
						config: { ...existingConfig, ...newConfig }
					}
				};
			}
			return node;
		});
	}

	function convertToSubgraph(): WorkflowGraph {
		const workflowNodes: WorkflowNode[] = nodes.map((node) => ({
			id: node.id,
			type: String(node.data?.blockType || node.type || 'function'),
			data: (node.data?.config as Record<string, any> | undefined) || {},
			position: { x: node.position.x, y: node.position.y }
		}));

		const workflowEdges: WorkflowEdge[] = edges.map((edge) => ({
			id: edge.id,
			source: edge.source,
			target: edge.target,
			sourceHandle: edge.sourceHandle ?? undefined,
			targetHandle: edge.targetHandle ?? undefined,
			type: 'flow'
		}));

		return {
			nodes: workflowNodes,
			edges: workflowEdges
		};
	}

	function handleSave() {
		onsave(convertToSubgraph());
		onclose();
	}

	async function loadBlockDefinitions() {
		blockCategories = await getBlocksByCategory({ showAdvanced: showAdvancedBlocks, enabledFeatures });
		const { fetchBlockDefinitions } = await import('../blocks/blockService');
		blocksCache = await fetchBlockDefinitions();
	}

	$effect(() => {
		const advanced = showAdvancedBlocks;
		const features = enabledFeatures.join(',');
		void advanced;
		void features;
		void loadBlockDefinitions();
	});

	onMount(async () => {
		await loadBlockDefinitions();

		if (initialSubgraph && initialSubgraph.nodes && initialSubgraph.nodes.length > 0) {
			nodes = (initialSubgraph.nodes || []).map((node) => {
				const blockType = node.type || '';
				let position = { x: 250, y: 250 };
				if (node.position) {
					const x = typeof node.position.x === 'number' && !isNaN(node.position.x) ? node.position.x : 250;
					const y = typeof node.position.y === 'number' && !isNaN(node.position.y) ? node.position.y : 250;
					position = { x, y };
				}

				const blockDef = blocksCache.find((entry) => entry.id === blockType);
				const color = blockDef ? categoryColors[blockDef.category] || blockDef.color || '#6B7280' : '#6B7280';

				return {
					id: node.id,
					type: 'workflowNode',
					position,
					data: {
						blockType,
						config: node.data || {},
						color
					}
				};
			});

			edges = (initialSubgraph.edges || []).map((edge) => ({
				id: edge.id,
				source: edge.source,
				target: edge.target,
				sourceHandle: edge.sourceHandle,
				targetHandle: edge.targetHandle
			}));
		}
	});
</script>

<div class="subgraph-editor fixed inset-0 z-[200] bg-background flex flex-col">
	<div class="flex-shrink-0 border-b border-border p-4 flex items-center justify-between">
		<div class="flex items-center gap-4">
			<Button variant="ghost" size="sm" onclick={onclose}>
				<X class="h-4 w-4 mr-2" />
				Close
			</Button>
			<h1 class="text-xl font-bold">
				Edit {parentNodeType === 'for_loop' ? 'For Loop' : 'While Loop'} Subgraph
			</h1>
		</div>
		<Button onclick={handleSave}>Save Subgraph</Button>
	</div>

	<div class="flex-1 flex overflow-hidden min-h-0">
		<div class="w-64 bg-muted/50 border-r border-border flex flex-col flex-shrink-0 min-h-0">
			<div class="p-4 border-b border-border flex-shrink-0 space-y-3">
				<div class="flex items-start justify-between gap-3">
					<div>
						<h2 class="text-lg font-semibold">Blocks</h2>
					</div>
					<Badge variant="outline">{visibleBlockCount}</Badge>
				</div>
				<div class="grid grid-cols-2 gap-2">
					<Button variant={!showAdvancedBlocks ? 'default' : 'outline'} size="sm" onclick={() => (showAdvancedBlocks = false)}>
						Basic
					</Button>
					<Button variant={showAdvancedBlocks ? 'default' : 'outline'} size="sm" onclick={() => (showAdvancedBlocks = true)}>
						All
					</Button>
				</div>
				<Input bind:value={blockSearch} type="search" placeholder="Search blocks" />
			</div>
			<div class="flex-1 overflow-y-auto p-4 min-h-0">
				{#if Object.keys(filteredBlockCategories).length === 0}
					<p class="text-sm text-muted-foreground">No blocks match that search.</p>
				{/if}
				{#each filteredBlockEntries as [category, blocks]}
					<div class="mb-6">
						<h3 class="text-sm font-medium text-muted-foreground mb-2">{category}</h3>
						<div class="space-y-2">
							{#each blocks as block}
								{@const paletteState = getSubgraphPaletteState(block)}
								<button
									class={`w-full rounded border border-border bg-card px-3 py-2 text-left transition-colors ${
										paletteState.disabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-accent'
									}`}
									disabled={paletteState.disabled}
									title={paletteState.disabledReason || block.description || ''}
									onclick={() => {
										if (paletteState.disabled) return;
										const nodeCount = nodes.length;
										const centerX = 400 + (nodeCount % 3) * 200;
										const centerY = 300 + Math.floor(nodeCount / 3) * 150;
										addNode(block.id, { x: centerX, y: centerY });
									}}
								>
									<div class="flex items-start gap-2 text-left">
										{#if block.color}
											<div class="mt-1 h-3 w-3 rounded flex-shrink-0" style="background-color: {block.color}"></div>
										{/if}
										<span class="text-left text-sm font-medium">{block.label}</span>
										{#if paletteState.legacy}
											<Badge variant="outline" class="text-[10px] uppercase tracking-wide">Legacy</Badge>
										{/if}
									</div>
									{#if block.description}
										<Tooltip.Root>
											<Tooltip.Trigger>
												<p class="mt-1 cursor-help break-words text-left text-xs text-muted-foreground line-clamp-2">{block.description}</p>
											</Tooltip.Trigger>
											<Tooltip.Content class="max-w-[280px] p-2">
												<p class="break-words whitespace-normal text-left text-sm leading-relaxed">{block.description}</p>
											</Tooltip.Content>
										</Tooltip.Root>
									{/if}
								</button>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		</div>

		<div class="flex-1 relative overflow-hidden min-w-0">
			<SvelteFlow
				bind:nodes
				bind:edges
				{nodeTypes}
				{colorMode}
				onconnect={handleConnect}
				fitView
				class="w-full"
				style="height: 100%; width: 100%;"
			>
				<Background variant={BackgroundVariant.Dots} />
				<Controls />
				<MiniMap nodeColor={(node) => String(node.data?.color || getNodeColor(String(node.data?.blockType || '')))} />
			</SvelteFlow>
		</div>
	</div>

	{#if showConfig && selectedNode}
		<div class="fixed inset-0 bg-black/50 z-[300]" onclick={closeConfig} role="button" tabindex="-1" onkeydown={(event) => event.key === 'Escape' && closeConfig()}></div>
		<div class="fixed right-0 top-0 h-full w-[480px] bg-background border-l border-border shadow-xl z-[301]">
			<NodeConfigSidebar
				node={selectedNode}
				allNodes={nodes}
				allEdges={edges}
				inLoop={true}
				showAdvancedBlocks={showAdvancedBlocks}
				onclose={closeConfig}
				onupdate={(config) => {
					if (!selectedNode) return;
					updateNodeConfig(selectedNode.id, config);
					closeConfig();
				}}
				ondelete={() => {
					if (!selectedNode) return;
					deleteNode(selectedNode.id);
				}}
			/>
		</div>
	{/if}
</div>

<style>
	.subgraph-editor {
		height: 100vh;
		width: 100vw;
	}
</style>
