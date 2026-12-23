<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import type { WorkflowVersion } from '$lib/types/workflow';
	import { Button } from '$lib/components/ui/button';
	import { Page, PageToolbar, PageBody, PageState } from '$lib/components/page';
	import { toast } from '$lib/toast/toast.svelte';
	import * as Table from '$lib/components/ui/table';
	import * as Dialog from '$lib/components/ui/dialog';
	import { ArrowLeft, RotateCcw, Eye } from 'lucide-svelte';
	import type { Workflow } from '$lib/types/workflow';

	let versions = $state<WorkflowVersion[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let restoreDialogOpen = $state(false);
	let versionToRestore = $state<number | null>(null);
	let isRestoring = $state(false);
	let diffDialogOpen = $state(false);
	let selectedVersion = $state<WorkflowVersion | null>(null);
	let currentWorkflow = $state<Workflow | null>(null);

	const serverId = $derived($page.params.server);
	const snowflakeID = $derived($page.params.workflowid);

	onMount(async () => {
		await Promise.all([loadVersions(), loadCurrentWorkflow()]);
	});
	
	async function loadCurrentWorkflow() {
		try {
			const response = await fetch(`/api/workflows?path=/workflows/${snowflakeID}`);
			if (response.ok) {
				const data = await response.json();
				currentWorkflow = data.data || data;
			}
		} catch (e) {
			console.error('Failed to load current workflow:', e);
		}
	}
	
	function openDiffDialog(version: WorkflowVersion) {
		selectedVersion = version;
		diffDialogOpen = true;
	}
	
	function getDiffSummary(versionWorkflow: Workflow): string {
		if (!currentWorkflow) return 'No current workflow to compare';
		
		const currentNodes = currentWorkflow.nodes?.length || 0;
		const versionNodes = versionWorkflow.nodes?.length || 0;
		const currentEdges = currentWorkflow.edges?.length || 0;
		const versionEdges = versionWorkflow.edges?.length || 0;
		
		const changes: string[] = [];
		if (currentNodes !== versionNodes) {
			changes.push(`${currentNodes > versionNodes ? '+' : ''}${currentNodes - versionNodes} nodes`);
		}
		if (currentEdges !== versionEdges) {
			changes.push(`${currentEdges > versionEdges ? '+' : ''}${currentEdges - versionEdges} edges`);
		}
		if (currentWorkflow.name !== versionWorkflow.name) {
			changes.push('name changed');
		}
		
		return changes.length > 0 ? changes.join(', ') : 'No changes detected';
	}

	async function loadVersions() {
		loading = true;
		error = null;
		try {
			const response = await fetch(`/api/workflows?path=/workflows/${snowflakeID}/versions`);

			if (!response.ok) {
				throw new Error('Failed to load versions');
			}

			const data = await response.json();
			
			// ApiResponseHandler unwraps the response, so data is the array directly
			// But check if it's wrapped in case
			if (Array.isArray(data)) {
				versions = data;
			} else if (data.data && Array.isArray(data.data)) {
				versions = data.data;
			} else if (data.success && Array.isArray(data.data)) {
				versions = data.data;
			} else {
				console.error('[WorkflowVersions] Invalid API response format:', data);
				versions = [];
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to load versions';
			console.error('[WorkflowVersions] Error loading versions:', e);
		} finally {
			loading = false;
		}
	}

	function openRestoreDialog(version: number) {
		versionToRestore = version;
		restoreDialogOpen = true;
	}

	async function restoreVersion() {
		if (versionToRestore === null) return;

		isRestoring = true;
		try {
			const response = await fetch(`/api/workflows`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					path: `/workflows/${snowflakeID}/restore`,
					version: versionToRestore
				})
			});

			if (!response.ok) {
				// Try to extract error message from response
				let errorMessage = 'Failed to restore version';
				try {
					const errorData = await response.json();
					// Handle different error response formats
					if (errorData.error) {
						if (typeof errorData.error === 'string') {
							errorMessage = errorData.error;
						} else if (errorData.error.message) {
							errorMessage = errorData.error.message;
						}
					} else if (errorData.message) {
						errorMessage = errorData.message;
					} else if (errorData.data?.error) {
						errorMessage = errorData.data.error;
					}
				} catch (parseError) {
					// If we can't parse the error, use the status text
					errorMessage = `Failed to restore version: ${response.status} ${response.statusText}`;
				}
				throw new Error(errorMessage);
			}

			restoreDialogOpen = false;
			versionToRestore = null;
			// Navigate back to editor to see the restored workflow
			goto(`/u/${serverId}/workflow/${snowflakeID}/edit`);
		} catch (e) {
			const errorMessage = e instanceof Error ? e.message : 'Failed to restore version';
			console.error('[WorkflowVersions] Restore error:', e);
			toast.error(errorMessage);
		} finally {
			isRestoring = false;
		}
	}
</script>

<svelte:head>
	<title>Workflow Versions</title>
</svelte:head>

<Page>
	<PageToolbar>
		{#snippet actions()}
			<Button variant="outline" size="sm" onclick={() => goto(`/u/${serverId}/workflow/${snowflakeID}/edit`)}>
				<ArrowLeft class="h-4 w-4 mr-2" />
				Back to Editor
			</Button>
		{/snippet}
	</PageToolbar>

	<PageBody width="full" flush>
		{#if loading}
			<PageState variant="loading" skeleton="table" />
		{:else if error}
			<PageState variant="error" title="Failed to load versions" message={error} onRetry={loadVersions} />
		{:else if versions.length === 0}
			<PageState variant="empty" title="No version history" message="No version history available." />
		{:else}
			<div class="[&>div]:overflow-visible">
				<Table.Root>
					<Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
						<Table.Row>
							<Table.Head class="pl-4">Version</Table.Head>
							<Table.Head>Created At</Table.Head>
							<Table.Head>Created By</Table.Head>
							<Table.Head>Changes</Table.Head>
							<Table.Head class="pr-4 text-right">Actions</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each versions as version}
							<Table.Row>
								<Table.Cell class="pl-4 font-medium tabular-nums">v{version.version}</Table.Cell>
								<Table.Cell class="tabular-nums text-muted-foreground">
									{new Date(version.createdAt).toLocaleString()}
								</Table.Cell>
								<Table.Cell class="font-mono text-[0.8125rem] text-muted-foreground">
									{version.createdBy}
								</Table.Cell>
								<Table.Cell class="text-sm text-muted-foreground">
									{getDiffSummary(version.workflowData)}
								</Table.Cell>
								<Table.Cell class="pr-4 text-right">
									<div class="flex justify-end gap-2">
										<Button
											variant="ghost"
											size="sm"
											onclick={() => openDiffDialog(version)}
										>
											<Eye class="h-4 w-4 mr-2" />
											View Diff
										</Button>
										<Button
											variant="ghost"
											size="sm"
											onclick={() => openRestoreDialog(version.version)}
										>
											<RotateCcw class="h-4 w-4 mr-2" />
											Restore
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
<Dialog.Root bind:open={restoreDialogOpen}>
	<Dialog.Content class="!max-w-md">
		<Dialog.Header>
			<Dialog.Title>Restore Version</Dialog.Title>
			<Dialog.Description>
				Are you sure you want to restore version {versionToRestore}? This will replace the current workflow with this version.
			</Dialog.Description>
		</Dialog.Header>
		<div class="flex justify-end gap-2 mt-4">
			<Button variant="outline" onclick={() => { restoreDialogOpen = false; versionToRestore = null; }} disabled={isRestoring}>
				Cancel
			</Button>
			<Button variant="default" onclick={restoreVersion} disabled={isRestoring}>
				{isRestoring ? 'Restoring...' : 'Restore'}
			</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>

<!-- Diff View Dialog -->
<Dialog.Root bind:open={diffDialogOpen}>
	<Dialog.Content class="!max-w-6xl max-h-[90vh] overflow-y-auto">
		<Dialog.Header>
			<Dialog.Title>Version Diff: v{selectedVersion?.version}</Dialog.Title>
			<Dialog.Description>
				Comparing current workflow with version {selectedVersion?.version} from {selectedVersion ? new Date(selectedVersion.createdAt).toLocaleString() : ''}
			</Dialog.Description>
		</Dialog.Header>
		<div class="space-y-4 py-4">
			{#if selectedVersion && currentWorkflow}
				<div class="grid grid-cols-2 gap-4">
					<div>
						<h3 class="font-semibold mb-2">Current Version</h3>
						<div class="space-y-2 text-sm">
							<div><strong>Name:</strong> {currentWorkflow.name}</div>
							<div><strong>Nodes:</strong> {currentWorkflow.nodes?.length || 0}</div>
							<div><strong>Edges:</strong> {currentWorkflow.edges?.length || 0}</div>
							<div><strong>Type:</strong> {currentWorkflow.type}</div>
							<div><strong>Active:</strong> {currentWorkflow.isActive ? 'Yes' : 'No'}</div>
						</div>
					</div>
					<div>
						<h3 class="font-semibold mb-2">Version {selectedVersion.version}</h3>
						<div class="space-y-2 text-sm">
							<div><strong>Name:</strong> {selectedVersion.workflowData.name}</div>
							<div><strong>Nodes:</strong> {selectedVersion.workflowData.nodes?.length || 0}</div>
							<div><strong>Edges:</strong> {selectedVersion.workflowData.edges?.length || 0}</div>
							<div><strong>Type:</strong> {selectedVersion.workflowData.type}</div>
							<div><strong>Active:</strong> {selectedVersion.workflowData.isActive ? 'Yes' : 'No'}</div>
						</div>
					</div>
				</div>
				<div class="border-t pt-4">
					<h3 class="font-semibold mb-2">Node Comparison</h3>
					<div class="text-sm space-y-1 max-h-64 overflow-y-auto">
						{#each currentWorkflow.nodes || [] as node, i}
							<div class="p-2 bg-muted/50 rounded">
								<strong>{node.id}</strong> ({node.type})
							</div>
						{/each}
					</div>
				</div>
			{/if}
		</div>
		<div class="flex justify-end gap-2 mt-4">
			<Button variant="outline" onclick={() => { diffDialogOpen = false; selectedVersion = null; }}>
				Close
			</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>
