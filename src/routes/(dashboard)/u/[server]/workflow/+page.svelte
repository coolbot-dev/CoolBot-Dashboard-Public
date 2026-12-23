<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import type { Workflow } from '$lib/types/workflow';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import * as Table from '$lib/components/ui/table';
	import { Plus, Edit, FileText, Copy, Check, Trash2, Download, Upload, Search, X, Power, BookOpen } from 'lucide-svelte';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { matchesRealtimeRefresh, onRealtimeRefresh } from '$lib/client/realtimeRefresh';
	import { Page, PageToolbar, PageBody, PageState, Callout } from '$lib/components/page';

	let workflows = $state<Workflow[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let copiedId = $state<string | null>(null);
	let deleteDialogOpen = $state(false);
	let workflowToDelete = $state<Workflow | null>(null);
	let isDeleting = $state(false);
	let importDialogOpen = $state(false);
	let isImporting = $state(false);
	let searchQuery = $state('');
	let filterType = $state<string>('all');
	let togglingWorkflowId = $state<string | null>(null);
	let createDialogOpen = $state(false);

	const starterTemplates = [
		{ id: 'slash', label: 'Slash Command', description: 'Start with a command trigger and a reply block.' },
		{ id: 'scheduled', label: 'Scheduled', description: 'Start with a schedule trigger that already has a response path.' },
		{ id: 'message', label: 'Message Content', description: 'Start with message trigger strings and a reply.' },
		{ id: 'roster', label: 'Roster Event', description: 'Run when any roster starts, is published, or receives a signup.' },
		{ id: 'join', label: 'Guild Join', description: 'Start with a member-join trigger and welcome reply.' }
	] as const;

	const serverId = $derived($page.params.server);
	
	const filteredWorkflows = $derived.by(() => {
		// First, apply filters to get matching workflows
		let filtered = workflows;
		
		// Filter by type
		if (filterType !== 'all') {
			filtered = filtered.filter(w => w.type === filterType);
		}
		
		// Filter by search query
		if (searchQuery.trim()) {
			const query = searchQuery.toLowerCase().trim();
			filtered = filtered.filter(w => 
				w.name.toLowerCase().includes(query) ||
				w.description?.toLowerCase().includes(query) ||
				w.snowflakeID.toLowerCase().includes(query)
			);
		}
		
		// Maintain parent-child grouping: if a parent matches, include its children; if a child matches, include its parent
		const filteredIds = new Set(filtered.map(w => w.snowflakeID));
		const result: Workflow[] = [];
		
		for (const workflow of workflows) {
			if (filteredIds.has(workflow.snowflakeID)) {
				// Direct match - include it
				if (!result.find(w => w.snowflakeID === workflow.snowflakeID)) {
					result.push(workflow);
				}
			} else if (workflow.parentWorkflowId && filteredIds.has(workflow.parentWorkflowId)) {
				// Child whose parent matches - include it
				if (!result.find(w => w.snowflakeID === workflow.snowflakeID)) {
					result.push(workflow);
				}
			} else if (!workflow.parentWorkflowId) {
				// Parent - check if any of its children match
				const hasMatchingChild = filtered.some(w => w.parentWorkflowId === workflow.snowflakeID);
				if (hasMatchingChild) {
					if (!result.find(w => w.snowflakeID === workflow.snowflakeID)) {
						result.push(workflow);
					}
					// Add all its children
					const children = workflows.filter(w => w.parentWorkflowId === workflow.snowflakeID);
					for (const child of children) {
						if (!result.find(w => w.snowflakeID === child.snowflakeID)) {
							result.push(child);
						}
					}
				}
			}
		}
		
		// Re-group to maintain parent-child order (parents first, then their children)
		const parentWorkflows = result.filter(w => !w.parentWorkflowId);
		const childWorkflows = result.filter(w => w.parentWorkflowId);
		const childrenByParent = new Map<string, Workflow[]>();
		
		for (const child of childWorkflows) {
			if (child.parentWorkflowId) {
				if (!childrenByParent.has(child.parentWorkflowId)) {
					childrenByParent.set(child.parentWorkflowId, []);
				}
				childrenByParent.get(child.parentWorkflowId)!.push(child);
			}
		}
		
		// Sort parents and children
		parentWorkflows.sort((a, b) => a.name.localeCompare(b.name));
		for (const children of childrenByParent.values()) {
			children.sort((a, b) => a.name.localeCompare(b.name));
		}
		
		// Build final grouped list
		const grouped: Workflow[] = [];
		for (const parent of parentWorkflows) {
			grouped.push(parent);
			const children = childrenByParent.get(parent.snowflakeID) || [];
			grouped.push(...children);
		}
		
		// Add orphaned children (parent not in filtered results)
		for (const child of childWorkflows) {
			if (child.parentWorkflowId && !parentWorkflows.find(p => p.snowflakeID === child.parentWorkflowId)) {
				if (!grouped.find(w => w.snowflakeID === child.snowflakeID)) {
					grouped.push(child);
				}
			}
		}
		
		return grouped;
	});

	onMount(() => {
		void loadWorkflows();

		return onRealtimeRefresh((detail) => {
			if (matchesRealtimeRefresh(detail, 'workflow', serverId)) {
				void loadWorkflows();
			}
		});
	});

	async function loadWorkflows() {
		loading = true;
		error = null;
		try {
			const response = await fetch(`/api/workflows?path=/workflows/byguild/${serverId}`);
			
			if (!response.ok) {
				throw new Error('Failed to load workflows');
			}
			
			const data = await response.json();
			
			// Handle both wrapped and unwrapped responses
			let workflowsArray: Workflow[] = [];
			if (Array.isArray(data)) {
				// Direct array response (unwrapped by ApiResponseHandler)
				workflowsArray = data;
			} else if (data.success && Array.isArray(data.data)) {
				// Wrapped response
				workflowsArray = data.data;
			} else {
				console.error('[WorkflowList] Invalid API response:', data);
				workflows = [];
				return;
			}
			
			workflows = workflowsArray.filter((w: Workflow) => {
				const hasId = w.snowflakeID && w.snowflakeID.trim() !== '';
				if (!hasId) {
					console.warn('[WorkflowList] Filtering out workflow without ID:', w);
				}
				return hasId;
			});
			
			// Group workflows: parents with their children
			// First, separate parents and children
			const parentWorkflows = workflows.filter(w => !w.parentWorkflowId);
			const childWorkflows = workflows.filter(w => w.parentWorkflowId);
			
			// Create a map of parent ID to children
			const childrenByParent = new Map<string, Workflow[]>();
			for (const child of childWorkflows) {
				if (child.parentWorkflowId) {
					if (!childrenByParent.has(child.parentWorkflowId)) {
						childrenByParent.set(child.parentWorkflowId, []);
					}
					childrenByParent.get(child.parentWorkflowId)!.push(child);
				}
			}
			
			// Sort parents by name
			parentWorkflows.sort((a, b) => a.name.localeCompare(b.name));
			
			// Sort children within each parent by name
			for (const children of childrenByParent.values()) {
				children.sort((a, b) => a.name.localeCompare(b.name));
			}
			
			// Rebuild workflows array: parents first, then their children immediately after
			workflows = [];
			for (const parent of parentWorkflows) {
				workflows.push(parent);
				const children = childrenByParent.get(parent.snowflakeID) || [];
				workflows.push(...children);
			}
			
			// Add any orphaned children (parent not in list) at the end
			for (const child of childWorkflows) {
				if (child.parentWorkflowId && !parentWorkflows.find(p => p.snowflakeID === child.parentWorkflowId)) {
					if (!workflows.find(w => w.snowflakeID === child.snowflakeID)) {
						workflows.push(child);
					}
				}
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to load workflows';
		} finally {
			loading = false;
		}
	}

	function createWorkflow() {
		createDialogOpen = true;
	}

	function createWorkflowFromStarter(starter: string) {
		createDialogOpen = false;
		goto(`/u/${serverId}/workflow/new/edit?starter=${starter}`);
	}

	function editWorkflow(snowflakeID: string) {
		goto(`/u/${serverId}/workflow/${snowflakeID}/edit`);
	}

	function copyWorkflowId(snowflakeID: string) {
		navigator.clipboard.writeText(snowflakeID);
		copiedId = snowflakeID;
		setTimeout(() => {
			copiedId = null;
		}, 2000);
	}

	function formatDate(timestamp: number): string {
		if (!timestamp) return '—';
		return new Date(timestamp).toLocaleDateString();
	}

	function getTypeLabel(type: string): string {
		return type.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
	}

	function openDeleteDialog(workflow: Workflow) {
		workflowToDelete = workflow;
		deleteDialogOpen = true;
	}

	async function deleteWorkflow() {
		if (!workflowToDelete) return;
		
		isDeleting = true;
		error = null;
		try {
			const response = await fetch(`/api/workflows?path=/workflows/${workflowToDelete.snowflakeID}`, {
				method: 'DELETE'
			});
			
			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to delete workflow' }));
				throw new Error(errorData.error || 'Failed to delete workflow');
			}
			
			// Reload the list
			await loadWorkflows();
			deleteDialogOpen = false;
			workflowToDelete = null;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to delete workflow';
			console.error('[WorkflowList] Delete error:', error);
		} finally {
			isDeleting = false;
		}
	}

	async function toggleWorkflowActive(workflow: Workflow) {
		if (togglingWorkflowId) return; // Prevent multiple simultaneous toggles
		
		togglingWorkflowId = workflow.snowflakeID;
		error = null;
		
		try {
			const updatedWorkflow = {
				...workflow,
				isActive: !workflow.isActive
			};
			
			const response = await fetch(`/api/workflows`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					path: `/workflows/${workflow.snowflakeID}`,
					...updatedWorkflow
				})
			});
			
			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to update workflow' }));
				throw new Error(errorData.error || 'Failed to update workflow');
			}
			
			// Update local state
			const index = workflows.findIndex(w => w.snowflakeID === workflow.snowflakeID);
			if (index !== -1) {
				workflows[index] = { ...workflows[index], isActive: !workflow.isActive };
				workflows = [...workflows]; // Trigger reactivity
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to toggle workflow status';
			console.error('[WorkflowList] Toggle error:', error);
		} finally {
			togglingWorkflowId = null;
		}
	}

	async function exportWorkflow(workflow: Workflow) {
		try {
			error = null;
			const response = await fetch(`/api/workflows?path=/workflows/${workflow.snowflakeID}/export`);
			
			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to export workflow' }));
				throw new Error(errorData.error || 'Failed to export workflow');
			}
			
			const data = await response.json();
			const exportData = data.data || data;
			
			// Download as JSON file
			const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `${workflow.name.toLowerCase().replace(/\s+/g, '-')}.json`;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			URL.revokeObjectURL(url);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to export workflow';
			console.error('[WorkflowList] Export error:', error);
		}
	}

	function openImportDialog() {
		importDialogOpen = true;
	}

	async function handleImportFile(event: Event) {
		const target = event.target as HTMLInputElement;
		const file = target.files?.[0];
		if (!file) return;
		
		isImporting = true;
		error = null;
		try {
			const text = await file.text();
			const importData = JSON.parse(text);
			
			// Validate import data
			if (!importData.name || !importData.type || !importData.nodes || !importData.edges) {
				throw new Error('Invalid workflow file format');
			}
			
			// Clear snowflakeID and other server-specific fields to ensure new ID is generated
			const { snowflakeID: _, ...cleanImportData } = importData;
			delete cleanImportData.snowflakeID;
			delete cleanImportData.parentWorkflowId;
			delete cleanImportData.componentId;
			delete cleanImportData.componentType;
			
			// Import the workflow to the current guild
			const response = await fetch(`/api/workflows`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					path: '/workflows/import',
					...cleanImportData,
					guildId: serverId
				})
			});
			
			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to import workflow' }));
				throw new Error(errorData.error || 'Failed to import workflow');
			}
			
			const result = await response.json();
			const importedWorkflow = result.data || result;
			
			// Reload the list
			await loadWorkflows();
			importDialogOpen = false;
			
			// Navigate to the imported workflow
			if (importedWorkflow && importedWorkflow.snowflakeID) {
				goto(`/u/${serverId}/workflow/${importedWorkflow.snowflakeID}/edit`);
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to import workflow';
			console.error('[WorkflowList] Import error:', error);
		} finally {
			isImporting = false;
		}
	}
</script>

<svelte:head>
	<title>Workflows - Server Settings</title>
</svelte:head>

<Page>
	<PageToolbar>
		<div class="relative w-72">
			<Search class="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
			<Input
				type="text"
				placeholder="Search workflows by name, description, or ID..."
				bind:value={searchQuery}
				class="h-8 pl-8 pr-8"
			/>
			{#if searchQuery}
				<button
					onclick={() => searchQuery = ''}
					class="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
					aria-label="Clear search"
				>
					<X class="h-4 w-4" />
				</button>
			{/if}
		</div>
		<select
			bind:value={filterType}
			aria-label="Workflow type"
			class="flex h-8 rounded-md border border-input bg-background px-2 py-1 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 lg:min-w-[200px]"
		>
			<option value="all">All Types</option>
			<option value="SLASH_COMMAND">Slash Commands</option>
			<option value="BUTTON_HANDLER">Button Handlers</option>
			<option value="MODAL_HANDLER">Modal Handlers</option>
			<option value="SELECT_HANDLER">Select Handlers</option>
			<option value="CONTEXT_MENU">Context Menus</option>
			<option value="SCHEDULED">Scheduled</option>
			<option value="MESSAGE_CONTENT">Message content</option>
			<option value="GUILD_MEMBER_JOIN">Guild join</option>
			<option value="ROSTER_EVENT">Roster event</option>
		</select>
		{#snippet actions()}
			<Button variant="outline" size="sm" onclick={() => goto(`/u/${serverId}/workflow/examples`)}>
				<BookOpen class="h-4 w-4 mr-2" />
				Examples
			</Button>
			<Button variant="outline" size="sm" onclick={() => goto(`/u/${serverId}/workflow/docs`)}>
				<FileText class="h-4 w-4 mr-2" />
				Docs
			</Button>
			<Button variant="outline" size="sm" onclick={openImportDialog}>
				<Upload class="h-4 w-4 mr-2" />
				Import
			</Button>
			<Button size="sm" onclick={createWorkflow}>
				<Plus class="h-4 w-4 mr-2" />
				Create Workflow
			</Button>
		{/snippet}
	</PageToolbar>

	<PageBody width="full" flush>
		{#if error}
			<div class="p-4 pb-0 md:px-6">
				<Callout variant="danger">{error}</Callout>
			</div>
		{/if}

		{#if loading}
			<PageState variant="loading" skeleton="table" />
		{:else if workflows.length === 0}
			<PageState variant="empty" title="No workflows yet" message="Create your first workflow to get started!">
				<Button size="sm" onclick={createWorkflow}>
					<Plus class="h-4 w-4 mr-2" />
					Create Workflow
				</Button>
			</PageState>
		{:else if filteredWorkflows.length === 0}
			<PageState variant="empty" title="No matching workflows" message="No workflows match your search criteria.">
				<Button variant="outline" size="sm" onclick={() => { searchQuery = ''; filterType = 'all'; }}>
					<X class="h-4 w-4 mr-2" />
					Clear Filters
				</Button>
			</PageState>
		{:else}
			<div class="[&>div]:overflow-visible">
				<Table.Root>
					<Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
						<Table.Row>
							<Table.Head class="pl-4">Name</Table.Head>
							<Table.Head>Type</Table.Head>
							<Table.Head class="w-[100px]">Status</Table.Head>
							<Table.Head class="w-[100px]">Version</Table.Head>
							<Table.Head class="w-[150px]">ID</Table.Head>
							<Table.Head class="w-[120px]">Created</Table.Head>
							<Table.Head class="w-[200px] pr-4">Actions</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each filteredWorkflows as workflow (workflow.snowflakeID)}
							<Table.Row class={workflow.parentWorkflowId ? 'bg-muted/30' : ''}>
								<Table.Cell class="pl-4">
									<div class="flex flex-col gap-1">
										<div class="flex items-center gap-2">
											{#if workflow.parentWorkflowId}
												<span class="text-muted-foreground text-xs">└─</span>
											{/if}
											<span class="font-semibold">{workflow.name}</span>
											{#if workflow.parentWorkflowId}
												<Badge variant="outline" class="text-xs">Child</Badge>
											{/if}
										</div>
										{#if workflow.description}
											<span class="text-sm text-muted-foreground line-clamp-1">{workflow.description}</span>
										{/if}
									</div>
								</Table.Cell>
								<Table.Cell>
									<Badge variant="outline">
										{getTypeLabel(workflow.type)}
									</Badge>
								</Table.Cell>
								<Table.Cell>
									<div class="flex items-center gap-2">
										<button
											onclick={() => toggleWorkflowActive(workflow)}
											disabled={togglingWorkflowId === workflow.snowflakeID}
											class="flex items-center gap-2 hover:opacity-80 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
											title={workflow.isActive ? 'Click to disable workflow' : 'Click to enable workflow'}
										>
											<Power
												class="h-4 w-4 {workflow.isActive ? 'text-success' : 'text-muted-foreground'}"
											/>
											<Badge variant={workflow.isActive ? 'success' : 'muted'} class="cursor-pointer">
												{workflow.isActive ? 'Active' : 'Inactive'}
											</Badge>
										</button>
									</div>
								</Table.Cell>
								<Table.Cell>
									<span class="text-sm text-muted-foreground tabular-nums">v{workflow.version}</span>
								</Table.Cell>
								<Table.Cell>
									<div class="flex items-center gap-2">
										<span class="font-mono text-[0.8125rem]">{workflow.snowflakeID}</span>
										<Button
											variant="ghost"
											size="sm"
											class="h-6 w-6 p-0"
											onclick={() => copyWorkflowId(workflow.snowflakeID)}
											title="Copy ID"
										>
											{#if copiedId === workflow.snowflakeID}
												<Check class="h-3 w-3 text-success" />
											{:else}
												<Copy class="h-3 w-3" />
											{/if}
										</Button>
									</div>
								</Table.Cell>
								<Table.Cell>
									<span class="text-sm text-muted-foreground tabular-nums">{formatDate(workflow.createdAt)}</span>
								</Table.Cell>
								<Table.Cell class="pr-4">
									<div class="flex gap-2">
										<Button
											variant="outline"
											size="sm"
											onclick={() => editWorkflow(workflow.snowflakeID)}
										>
											<Edit class="h-4 w-4 mr-2" />
											Edit
										</Button>
										<Button
											variant="outline"
											size="sm"
											onclick={() => exportWorkflow(workflow)}
											title="Export workflow"
										>
											<Download class="h-4 w-4 mr-2" />
											Export
										</Button>
										<Button
											variant="outline"
											size="sm"
											onclick={() => goto(`/u/${serverId}/workflow/${workflow.snowflakeID}/logs`)}
										>
											<FileText class="h-4 w-4 mr-2" />
											Logs
										</Button>
										<Button
											variant="destructive"
											size="sm"
											onclick={() => openDeleteDialog(workflow)}
											title="Delete workflow"
										>
											<Trash2 class="h-4 w-4" />
										</Button>
									</div>
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</div>
		{/if}
	</PageBody>
</Page>

<!-- Delete Confirmation Dialog -->
<Dialog.Root bind:open={deleteDialogOpen}>
	<Dialog.Content class="!max-w-md">
		<Dialog.Header>
			<Dialog.Title>Delete Workflow</Dialog.Title>
			<Dialog.Description>
				Are you sure you want to delete "{workflowToDelete?.name}"? This action cannot be undone.
			</Dialog.Description>
		</Dialog.Header>
		<div class="flex justify-end gap-2 mt-4">
			<Button 
				variant="outline" 
				onclick={() => { deleteDialogOpen = false; workflowToDelete = null; }} 
				disabled={isDeleting}
			>
				Cancel
			</Button>
			<Button 
				variant="destructive" 
				onclick={deleteWorkflow}
				disabled={isDeleting}
			>
				{isDeleting ? 'Deleting...' : 'Delete'}
			</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>

<!-- Import Workflow Dialog -->
<Dialog.Root bind:open={importDialogOpen}>
	<Dialog.Content class="!max-w-md">
		<Dialog.Header>
			<Dialog.Title>Import Workflow</Dialog.Title>
			<Dialog.Description>
				Select a workflow JSON file to import. The workflow will be added to this server.
			</Dialog.Description>
		</Dialog.Header>
		<div class="space-y-4 mt-4">
			<div>
				<Label for="import-file">Workflow File</Label>
				<Input
					id="import-file"
					type="file"
					accept=".json,application/json"
					onchange={handleImportFile}
					disabled={isImporting}
				/>
				<p class="text-xs text-muted-foreground mt-2">
					Select a workflow JSON file exported from another server or downloaded from the examples page.
				</p>
			</div>
			{#if error && importDialogOpen}
				<div class="rounded bg-danger/10 p-3 text-sm text-danger">
					{error}
				</div>
			{/if}
		</div>
		<div class="flex justify-end gap-2 mt-6">
			<Button 
				variant="outline" 
				onclick={() => { importDialogOpen = false; error = null; }} 
				disabled={isImporting}
			>
				Cancel
			</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>

<!-- Create Workflow Dialog -->
<Dialog.Root bind:open={createDialogOpen}>
	<Dialog.Content class="!max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>Create Workflow</Dialog.Title>
			<Dialog.Description>Pick a starter so the editor opens with a useful scaffold instead of a blank canvas.</Dialog.Description>
		</Dialog.Header>
		<div class="grid gap-3 py-4 md:grid-cols-2">
			{#each starterTemplates as starter}
				<button
					type="button"
					class="rounded-xl border border-border bg-background p-4 text-left transition-colors hover:bg-accent"
					onclick={() => createWorkflowFromStarter(starter.id)}
				>
					<div class="font-medium">{starter.label}</div>
					<p class="mt-2 text-sm text-muted-foreground">{starter.description}</p>
				</button>
			{/each}
		</div>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (createDialogOpen = false)}>Cancel</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>