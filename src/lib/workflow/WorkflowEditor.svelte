<script module>
	import type { Node, Edge } from '@xyflow/svelte';
	import WorkflowNodeComponent, { type WorkflowNodeType } from './components/WorkflowNode.svelte';
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import {
		SvelteFlow,
		Background,
		BackgroundVariant,
		Controls,
		MiniMap,
		addEdge,
		type Connection
	} from '@xyflow/svelte';
	import '@xyflow/svelte/dist/style.css';
	import type { Workflow, WorkflowNode, WorkflowEdge, WorkflowGraph } from '$lib/types/workflow';
	import {
		getBlocksByCategory,
		getBlockDefinition,
		fetchBlockDefinitions,
		countHiddenAdvancedBlocks,
		getPaletteBlockState
	} from './blocks/blockService';
	import { currentConfig, currentPermissions } from '$lib/stores/serverStore';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import { Save, ArrowLeft, Settings, Download, History, Check, AlertCircle, Loader2, Play, BookOpen, FileText } from 'lucide-svelte';
	import NodeConfigSidebar from './components/NodeConfigSidebar.svelte';
	import SubgraphEditor from './components/SubgraphEditor.svelte';
	import WorkflowAgent from './components/WorkflowAgent.svelte';
	import { setOpenNodeConfigHandler } from './workflowContext.svelte';
	import { theme } from '$lib/stores/theme';
	import type { ColorMode } from '@xyflow/svelte';
	import * as Tooltip from '$lib/components/ui/tooltip';

	const nodeTypes = {
		workflowNode: WorkflowNodeComponent
	};

	let nodes = $state.raw<Node[]>([]);
	let edges = $state.raw<Edge[]>([]);
	let blockCategories = $state<Record<string, any[]>>({});
	let blocksCache = $state<any[]>([]);
	let showAdvancedBlocks = $state(false);
	let blockSearch = $state('');
	let hiddenAdvancedCount = $state(0);
	
	// Dark mode support
	let colorMode: ColorMode = $state('dark');
	
	// Simplified color scheme by category
	const categoryColors: Record<string, string> = {
		'Entry': '#22C55E',      // Green
		'Discord': '#3B82F6',    // Blue
		'Variables': '#8B5CF6',  // Purple
		'Functions': '#8B5CF6',  // Purple (same as Variables)
		'Control Flow': '#8B5CF6', // Purple (same as Variables)
		'API & Data': '#F59E0B'   // Orange
	};

	function normalizeFeatureName(value: string): string {
		return String(value || '')
			.trim()
			.toUpperCase()
			.replace(/[\s-]+/g, '_');
	}

	function collectEnabledFeatures(config: any, permissions: any): string[] {
		const features = new Set<string>();

		for (const entry of Array.isArray(config?.features) ? config.features : []) {
			const name = normalizeFeatureName(entry?.type ?? entry?.name ?? entry?.id ?? '');
			const enabled = entry?.enabled ?? entry?.isEnabled ?? true;
			if (name && enabled) {
				features.add(name);
			}
		}

		for (const [key, value] of Object.entries(permissions ?? {})) {
			if (typeof value === 'boolean' && value) {
				features.add(normalizeFeatureName(key));
			}
		}

		if (permissions?.pollPermissions && Object.values(permissions.pollPermissions).some(Boolean)) {
			features.add('POLL');
		}
		if (permissions?.ticketPermissions && Object.values(permissions.ticketPermissions).some(Boolean)) {
			features.add('TICKETS');
		}

		const aliases: Record<string, string> = {
			ROSTERS: 'ROSTER',
			GUILDKB: 'GUILD_KB',
			KB: 'GUILD_KB',
			RSICOMPARE: 'RSICOMPARE'
		};

		for (const [from, to] of Object.entries(aliases)) {
			if (features.has(from)) {
				features.add(to);
			}
		}

		return Array.from(features);
	}

	let enabledFeatures = $derived.by(() => collectEnabledFeatures($currentConfig, $currentPermissions));
	let filteredBlockCategories = $derived.by(() => {
		const query = blockSearch.trim().toLowerCase();
		if (!query) {
			return blockCategories;
		}

		const filteredEntries = Object.entries(blockCategories)
			.map(([category, blocks]) => {
				const filteredBlocks = blocks.filter((block) => {
					const haystack = [block.label, block.description, block.category, block.id]
						.filter(Boolean)
						.join(' ')
						.toLowerCase();
					return haystack.includes(query);
				});
				return [category, filteredBlocks] as const;
			})
			.filter(([, blocks]) => blocks.length > 0);

		return Object.fromEntries(filteredEntries);
	});
	let visibleBlockCount = $derived.by(() => Object.values(filteredBlockCategories).reduce((sum, blocks) => sum + blocks.length, 0));

	function getWorkflowPaletteState(block: any) {
		return getPaletteBlockState(block, {
			workflowType: workflow?.type,
			showAdvanced: showAdvancedBlocks,
			enabledFeatures,
			context: 'workflow',
			nodes: nodes.map((node) => ({
				type: String(node.data?.blockType || node.type || ''),
				blockType: String(node.data?.blockType || node.type || '')
			}))
		});
	}
	
	function getNodeColor(blockType: string): string {
		// Try to find block in cache synchronously
		const block = blocksCache.find(b => b.id === blockType);
		if (block) {
			// Use category color if available, otherwise use block's color
			return categoryColors[block.category] || block.color || '#6B7280';
		}
		return '#6B7280'; // Default gray
	}
	
	$effect(() => {
		const unsubscribe = theme.subscribe((t) => {
			colorMode = t === 'light' ? 'light' : 'dark';
		});
		return unsubscribe;
	});
	
	// Handle new connections
	function handleConnect(connection: Connection) {
		edges = addEdge(connection, edges);
		
		// Update workflow object so parent can react to changes
		updateWorkflowFromNodes();
	}

	// Handle edge deletion
	function handleEdgesDelete(deletedEdges: Edge[]) {
		edges = edges.filter(edge => !deletedEdges.some(deleted => deleted.id === edge.id));
		
		// Update workflow object so parent can react to changes
		updateWorkflowFromNodes();
	}

	// Handle keyboard shortcuts
	function handleKeyDown(event: KeyboardEvent) {
		// Delete key to remove selected edges - SvelteFlow handles this automatically with edgesDeletable
		if (event.key === 'Delete' || event.key === 'Backspace') {
			// Edge deletion is handled by SvelteFlow's built-in functionality
		}
	}
	
	// Config sidebar state - managed at editor level, not node level
	let selectedNode = $state<Node | null>(null);
	let showConfig = $state(false);
	
	// Subgraph editor state
	let editingSubgraphNode = $state<Node | null>(null);
	let showSubgraphEditor = $state(false);

	// Set up store handler for nodes to communicate with editor
	setOpenNodeConfigHandler((nodeId: string) => {
		const node = nodes.find(n => n.id === nodeId);
		if (node) {
			selectedNode = node;
			showConfig = true;
		}
	});

	let { 
		workflow = $bindable(null), 
		onSave = $bindable(),
		onGoBack = () => {},
		onOpenSettings = () => {},
		onExport = () => {},
		onImport = () => {},
		onVersionHistory = () => {},
		onRunTest = () => {},
		onOpenDocs = () => {},
		onOpenExamples = () => {},
		onViewLogs = () => {},
		saving = false,
		runningTest = false,
		saveStatus = 'saved',
		saveStatusText = 'No changes made',
		aiDisabled = false,
		aiDisabledReason = ''
	}: {
		workflow: Workflow | null;
		onSave: (workflow: Workflow) => Promise<void>;
		onGoBack?: () => void;
		onOpenSettings?: () => void;
		onExport?: () => void;
		onImport?: () => void;
		onVersionHistory?: () => void;
		onRunTest?: () => void;
		onOpenDocs?: () => void;
		onOpenExamples?: () => void;
		onViewLogs?: () => void;
		saving?: boolean;
		runningTest?: boolean;
		saveStatus?: 'saved' | 'not-saved' | 'saving';
		saveStatusText?: string;
		aiDisabled?: boolean;
		aiDisabledReason?: string;
	} = $props();

	async function addNode(blockType: string, position: { x: number; y: number }) {
		const nodeId = `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
		// Get block definition to get color
		const blockDef = await getBlockDefinition(blockType);
		const color = blockDef ? (categoryColors[blockDef.category] || blockDef.color || '#6B7280') : '#6B7280';
		
		const newNode: Node = {
			id: nodeId,
			type: 'workflowNode',
			position,
			data: {
				blockType,
				config: {},
				color // Store color in node data for MiniMap
			}
		};
		nodes = [...nodes, newNode];
		
		// Update workflow object so parent can react to changes (for warnings, etc.)
		updateWorkflowFromNodes();
	}

	function deleteNode(nodeId: string) {
		nodes = nodes.filter(n => n.id !== nodeId);
		edges = edges.filter(e => e.source !== nodeId && e.target !== nodeId);
		if (selectedNode?.id === nodeId) {
			selectedNode = null;
			showConfig = false;
		}
		
		// Update workflow object so parent can react to changes
		updateWorkflowFromNodes();
	}

	function closeConfig() {
		showConfig = false;
		selectedNode = null;
	}

	function updateNodeConfig(nodeId: string, newConfig: Record<string, any>) {
		nodes = nodes.map(n => {
			if (n.id === nodeId) {
				const existingConfig = (n.data?.config as Record<string, any> | undefined) ?? {};
				const mergedConfig = { ...existingConfig, ...newConfig };
				return {
					...n,
					data: {
						...n.data,
						config: mergedConfig
					}
				};
			}
			return n;
		});
		
		// Update workflow object so parent can react to changes
		updateWorkflowFromNodes();
	}

	function convertToWorkflow(): Workflow {
		if (!workflow) {
			throw new Error('No workflow to convert');
		}

		const workflowNodes: WorkflowNode[] = nodes.map(node => {
			const nodeData: WorkflowNode = {
				id: node.id,
				type: String(node.data?.blockType || node.type || 'function'),
				data: (node.data?.config as Record<string, any> | undefined) || {},
				position: { x: node.position.x, y: node.position.y }
			};
			
			// Preserve subgraph if it exists in node data
			if (node.data?.subgraph) {
				nodeData.subgraph = node.data.subgraph as WorkflowGraph;
			}
			
			return nodeData;
		});

		const workflowEdges: WorkflowEdge[] = edges.map(edge => ({
			id: edge.id,
			source: edge.source,
			target: edge.target,
			sourceHandle: edge.sourceHandle ?? undefined,
			targetHandle: edge.targetHandle ?? undefined,
			type: 'flow'
		}));

		return {
			...workflow,
			nodes: workflowNodes,
			edges: workflowEdges
		};
	}

	async function handleSave() {
		const updatedWorkflow = convertToWorkflow();
		await onSave(updatedWorkflow);
	}

	// Handle subgraph editor events
	function handleOpenSubgraph(event: CustomEvent) {
		const nodeId = event.detail.nodeId;
		const node = nodes.find(n => n.id === nodeId);
		if (node) {
			editingSubgraphNode = node;
			showSubgraphEditor = true;
		}
	}
	
	function closeSubgraphEditor() {
		showSubgraphEditor = false;
		editingSubgraphNode = null;
	}
	
	function handleSubgraphSave(subgraph: WorkflowGraph) {
		const activeSubgraphNode = editingSubgraphNode;
		if (activeSubgraphNode) {
			nodes = nodes.map(n => {
				if (n.id === activeSubgraphNode.id) {
					return {
						...n,
						data: {
							...n.data,
							subgraph: subgraph
						}
					};
				}
				return n;
			});
			
		// Update workflow object so parent can react to changes
		updateWorkflowFromNodes();
		}
	}
	
	// Load block definitions on mount and when workflow type changes
	async function loadBlockDefinitionsForWorkflow(workflowType?: Workflow['type']) {
		blockCategories = await getBlocksByCategory({
			workflowType,
			showAdvanced: showAdvancedBlocks,
			enabledFeatures
		});
		blocksCache = await fetchBlockDefinitions();
		hiddenAdvancedCount = await countHiddenAdvancedBlocks({
			workflowType,
			enabledFeatures
		});
	}

	$effect(() => {
		const workflowType = workflow?.type;
		const advanced = showAdvancedBlocks;
		const features = enabledFeatures.join(',');
		void advanced;
		void features;
		void loadBlockDefinitionsForWorkflow(workflowType);
	});
	
	// Legacy onMount for initial load (kept for compatibility)
	onMount(() => {
		// Block loading is now handled by $effect above
		void loadBlockDefinitionsForWorkflow(workflow?.type);

		// Listen for subgraph editor events
		window.addEventListener('opensubgraph', handleOpenSubgraph as EventListener);
		
		return () => {
			window.removeEventListener('opensubgraph', handleOpenSubgraph as EventListener);
		};
	});

	// Helper function to update workflow from current nodes/edges
	function updateWorkflowFromNodes() {
		if (!workflow) return;
		
		const workflowNodes: WorkflowNode[] = nodes.map(node => ({
			id: node.id,
			type: String(node.data?.blockType || node.type || 'function'),
			data: (node.data?.config as Record<string, any> | undefined) || {},
			position: { x: node.position.x, y: node.position.y },
			subgraph: (node.data?.subgraph as WorkflowGraph | undefined)
		}));
		const workflowEdges: WorkflowEdge[] = edges.map(edge => ({
			id: edge.id,
			source: edge.source,
			target: edge.target,
			sourceHandle: edge.sourceHandle || undefined,
			targetHandle: edge.targetHandle || undefined,
			type: 'flow' as const
		}));
		workflow = {
			...workflow,
			nodes: workflowNodes,
			edges: workflowEdges
		};
	}
	
	// Track last known workflow state to detect if changes came from workflow prop
	let lastWorkflowNodesHash = $state('');
	let lastWorkflowEdgesHash = $state('');
	
	// Watch for node/edge changes and update workflow (for position changes from dragging, etc.)
	// Use a debounced effect to avoid too many updates
	let updateTimeout: ReturnType<typeof setTimeout> | null = null;
	$effect(() => {
		if (!workflow) return;
		
		// Track nodes and edges to detect changes
		const nodesHash = nodes.map(n => `${n.id}:${n.position.x},${n.position.y}:${JSON.stringify(n.data?.config || {})}`).join('|');
		const edgesHash = edges.map(e => `${e.id}:${e.source}->${e.target}`).join('|');
		
		// If the hash matches the last known workflow state, this change came from the workflow prop
		// Don't update in that case to avoid loops
		if (nodesHash === lastWorkflowNodesHash && edgesHash === lastWorkflowEdgesHash) {
			return;
		}
		
		// Clear any pending update
		if (updateTimeout) {
			clearTimeout(updateTimeout);
		}
		
		// Debounce the update to avoid excessive reactivity
		updateTimeout = setTimeout(() => {
			if (workflow && nodes.length > 0) {
				updateWorkflowFromNodes();
			}
		}, 150);
		
		return () => {
			if (updateTimeout) {
				clearTimeout(updateTimeout);
			}
		};
	});
	
	// Watch for workflow changes and update nodes/edges
	$effect(() => {
		if (workflow) {
			const newNodes = (workflow.nodes || []).map(node => {
				const blockType = node.type || node.blockType || '';

				if (!blockType) {
					console.error(`[WorkflowEditor] Node ${node.id} has no blockType! Node data:`, node);
				}
				
				// Ensure position has valid numbers (handle null/undefined/NaN)
				let position = { x: 250, y: 250 }; // Default center position
				if (node.position) {
					const x = typeof node.position.x === 'number' && !isNaN(node.position.x) ? node.position.x : 250;
					const y = typeof node.position.y === 'number' && !isNaN(node.position.y) ? node.position.y : 250;
					position = { x, y };
				}
				
				// Get color from cached blocks
				const blockDef = blocksCache.find(b => b.id === blockType);
				const color = blockDef ? (categoryColors[blockDef.category] || blockDef.color || '#6B7280') : '#6B7280';
				
				return {
					id: node.id,
					type: 'workflowNode',
					position,
					data: {
						blockType: blockType,
						config: node.data || {},
						subgraph: node.subgraph, // Preserve subgraph in node data
						color // Store color in node data for MiniMap
					}
				};
			});
			
			const newEdges = (workflow.edges || []).map(edge => ({
				id: edge.id,
				source: edge.source,
				target: edge.target,
				sourceHandle: edge.sourceHandle,
				targetHandle: edge.targetHandle
			}));
			
			// Update nodes and edges
			nodes = newNodes;
			edges = newEdges;
			
			// Update hash to track that this change came from workflow prop
			lastWorkflowNodesHash = newNodes.map(n => `${n.id}:${n.position.x},${n.position.y}:${JSON.stringify(n.data?.config || {})}`).join('|');
			lastWorkflowEdgesHash = newEdges.map(e => `${e.id}:${e.source}->${e.target}`).join('|');
		} else {
			// Clear nodes/edges if workflow is null
			nodes = [];
			edges = [];
			lastWorkflowNodesHash = '';
			lastWorkflowEdgesHash = '';
		}
	});
</script>

<div class="workflow-editor-container flex h-full w-full overflow-hidden">
	<!-- Node Palette -->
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
			<input
				bind:value={blockSearch}
				type="search"
				placeholder="Search blocks"
				class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
			/>
			{#if !showAdvancedBlocks && hiddenAdvancedCount > 0}
				<p class="text-xs text-muted-foreground">{hiddenAdvancedCount} expert block{hiddenAdvancedCount === 1 ? '' : 's'} hidden in Basic mode.</p>
			{:else if enabledFeatures.length > 0}
				<p class="text-xs text-muted-foreground">Feature-aware blocks are filtered using this server's enabled features.</p>
			{/if}
		</div>
		<div class="flex-1 overflow-y-auto p-4 min-h-0">
			{#if Object.keys(filteredBlockCategories).length === 0}
				<p class="text-sm text-muted-foreground">No blocks match that search.</p>
			{/if}
			{#each Object.entries(filteredBlockCategories) as [category, blocks]}
				<div class="mb-6">
					<h3 class="text-sm font-medium text-muted-foreground mb-2">{category}</h3>
					<div class="space-y-2">
						{#each blocks as block}
							{@const paletteState = getWorkflowPaletteState(block)}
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
										<div
											class="mt-1 h-3 w-3 rounded flex-shrink-0"
											style="background-color: {block.color}"
										></div>
									{/if}
									<span class="text-left text-sm font-medium">{block.label}</span>
									{#if paletteState.legacy}
										<Badge variant="outline" class="text-[10px] uppercase tracking-wide">Legacy</Badge>
									{:else if block.destructive}
										<Badge variant="outline" class="text-[10px] uppercase tracking-wide">Risky</Badge>
									{:else if block.featureDependencies?.length}
										<Badge variant="secondary" class="text-[10px]">Feature</Badge>
									{/if}
								</div>
								{#if block.description}
									<Tooltip.Root>
										<Tooltip.Trigger>
											<p class="mt-1 cursor-help break-words text-left text-xs text-muted-foreground line-clamp-2">
												{block.description}
											</p>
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

	<!-- Main Editor Area -->
	<div class="flex-1 relative overflow-hidden min-w-0" style="height: 100%; max-height: 100%;">
		<SvelteFlow
			bind:nodes
			bind:edges
			{nodeTypes}
			{colorMode}
			onconnect={handleConnect}
			fitView
			class="w-full"
			style="height: 100%; width: 100%; max-height: 100%;"
		>
			<Background variant={BackgroundVariant.Dots} />
			<Controls />
			<MiniMap 
				nodeColor={(node) => {
					// Use color from node data if available, otherwise lookup
					return String(node.data?.color || getNodeColor(String(node.data?.blockType || '')));
				}}
			/>
		</SvelteFlow>

		<!-- Header/Toolbar -->
		<div class="absolute top-4 left-4 right-4 bg-background rounded-lg shadow-lg border border-border">
			<div class="flex justify-between items-center p-3">
				<div class="flex items-center gap-4 flex-1">
					<Button variant="ghost" size="sm" onclick={onGoBack}>
						<ArrowLeft class="h-4 w-4 mr-2" />
						Back
					</Button>
					{#if workflow}
						<div class="flex items-center gap-2">
							<h1 class="text-xl font-bold">{workflow.name || 'New Workflow'}</h1>
							<Button variant="ghost" size="sm" onclick={onOpenSettings}>
								<Settings class="h-4 w-4" />
							</Button>
						</div>
					{:else}
						<h1 class="text-xl font-bold">New Workflow</h1>
					{/if}
				</div>
				<div class="flex items-center gap-2">
					<Button variant="outline" size="sm" onclick={onOpenExamples} title="Browse examples">
						<BookOpen class="h-4 w-4" />
					</Button>
					<Button variant="outline" size="sm" onclick={onOpenDocs} title="Open workflow docs">
						<FileText class="h-4 w-4" />
					</Button>
					<div class="flex items-center gap-2 text-sm text-muted-foreground">
						{#if saveStatus === 'saving'}
							<Loader2 class="h-4 w-4 animate-spin" />
						{:else if saveStatus === 'saved'}
							<Check class="h-4 w-4 text-green-500" />
						{:else if saveStatus === 'not-saved'}
							<AlertCircle class="h-4 w-4 text-yellow-500" />
						{/if}
						<span>{saveStatusText}</span>
					</div>
					{#if workflow?.snowflakeID}
						<Button variant="outline" size="sm" onclick={onViewLogs} title="View execution logs">
							<FileText class="h-4 w-4" />
						</Button>
						<Button variant="outline" size="sm" onclick={onVersionHistory} title="View version history">
							<History class="h-4 w-4" />
						</Button>
						<Button variant="outline" size="sm" onclick={onExport} title="Export workflow">
							<Download class="h-4 w-4" />
						</Button>
					{/if}
					<Button variant="outline" onclick={onRunTest} disabled={saving || runningTest}>
						{#if runningTest}
							<Loader2 class="h-4 w-4 mr-2 animate-spin" />
						{:else}
							<Play class="h-4 w-4 mr-2" />
						{/if}
						{runningTest ? 'Running...' : 'Dry Run'}
					</Button>
					<Button onclick={handleSave} disabled={saving}>
						<Save class="h-4 w-4 mr-2" />
						{saving ? 'Saving...' : 'Save'}
					</Button>
				</div>
			</div>
		</div>
	</div>

	<!-- Subgraph Editor -->
	{#if showSubgraphEditor && editingSubgraphNode}
		<SubgraphEditor
			parentNodeId={editingSubgraphNode.id}
			parentNodeType={String(editingSubgraphNode.data?.blockType || '')}
			initialSubgraph={(editingSubgraphNode.data?.subgraph as WorkflowGraph | null) || null}
			enabledFeatures={enabledFeatures}
			showAdvancedBlocks={showAdvancedBlocks}
			onclose={closeSubgraphEditor}
			onsave={handleSubgraphSave}
		/>
	{/if}

	<!-- Config Sidebar - Rendered at editor level, not inside nodes -->
	{#if showConfig && selectedNode}
		<div class="fixed right-0 top-0 h-full w-[480px] bg-background border-l border-border shadow-xl z-[101]">
			<NodeConfigSidebar
				node={selectedNode}
				allNodes={nodes}
				allEdges={edges}
				snowflakeID={workflow?.snowflakeID}
				guildId={workflow?.guildId}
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

	<!-- AI Workflow Agent -->
	{#if workflow?.guildId}
		<WorkflowAgent
			workflow={workflow}
			guildId={workflow.guildId}
			{aiDisabled}
			{aiDisabledReason}
			onWorkflowUpdate={(updatedWorkflow) => {
				// Update the workflow prop
				workflow = updatedWorkflow;
				// Trigger save if handler is provided
				if (onSave) {
					onSave(updatedWorkflow);
				}
			}}
		/>
	{/if}
</div>

<style>
	.workflow-editor-container {
		height: 100%;
		min-height: 0;
		max-height: 100%;
		display: flex;
		flex-direction: row;
		overflow: hidden;
		width: 100%;
		max-width: 100%;
	}
	
	/* Ensure SvelteFlow fills its container */
	:global(.svelte-flow) {
		height: 100% !important;
		width: 100% !important;
		max-height: 100% !important;
		position: relative !important;
	}
	
	/* FIX: Edge wrapper SVGs need explicit dimensions (SvelteFlow bug with Svelte 5) */
	:global(.svelte-flow__edge-wrapper) {
		width: 100% !important;
		height: 100% !important;
		overflow: visible !important;
		position: absolute !important;
		top: 0 !important;
		left: 0 !important;
		pointer-events: none !important;
	}
	
	:global(.svelte-flow__edges) {
		overflow: visible !important;
		width: 100% !important;
		height: 100% !important;
	}
	
	:global(.svelte-flow__edge-path) {
		stroke: #b1b1b7 !important;
		stroke-width: 1px !important;
		fill: none !important;
		cursor: pointer !important;
	}
	
	:global(.svelte-flow__edge:hover .svelte-flow__edge-path) {
		stroke: #555 !important;
		stroke-width: 2px !important;
	}
	
	:global(.svelte-flow__edge.selected .svelte-flow__edge-path) {
		stroke: #3b82f6 !important;
		stroke-width: 2px !important;
	}
	
	/* Edge deletion hint */
	:global(.svelte-flow__edge.selected::after) {
		content: 'Press Delete to remove';
		position: absolute;
		background: rgba(0, 0, 0, 0.8);
		color: white;
		padding: 4px 8px;
		border-radius: 4px;
		font-size: 12px;
		pointer-events: none;
		z-index: 1000;
	}

	/* Constrain sidebar content to enable scrolling */
	.workflow-editor-container > :first-child > :last-child {
		max-height: calc(100vh - 120px);
	}
</style>

