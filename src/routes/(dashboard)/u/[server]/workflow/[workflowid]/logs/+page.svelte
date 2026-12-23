<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import type { WorkflowExecutionLog } from '$lib/types/workflow';
	import { Button } from '$lib/components/ui/button';
	import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
	import { Page, PageToolbar, PageBody, PageState, Callout } from '$lib/components/page';
	import * as Table from '$lib/components/ui/table';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Badge } from '$lib/components/ui/badge';
	import { RefreshCw, Eye, ArrowLeft } from 'lucide-svelte';

	let logs = $state<WorkflowExecutionLog[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let selectedLog = $state<WorkflowExecutionLog | null>(null);
	let showLogDialog = $state(false);

	const serverId = $derived($page.params.server);
	const snowflakeID = $derived($page.params.workflowid);

	function openLogDialog(log: WorkflowExecutionLog) {
		selectedLog = log;
		showLogDialog = true;
	}

	function closeLogDialog() {
		selectedLog = null;
		showLogDialog = false;
	}

	onMount(async () => {
		if (snowflakeID) {
			await loadLogs();
		}
	});

	async function loadLogs() {
		if (!snowflakeID) return;
		
		loading = true;
		error = null;
		try {
			const response = await fetch(`/api/workflows?path=/workflows/${snowflakeID}/logs`);
			
			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to load logs' }));
				throw new Error(errorData.error || 'Failed to load logs');
			}
			
			const data = await response.json();
			// ApiResponseHandler unwraps the response, so data is the array directly
			// But check if it's wrapped in case
			logs = Array.isArray(data) ? data : (data.data || []);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to load logs';
			console.error('[WorkflowLogs] Load error:', error);
		} finally {
			loading = false;
		}
	}

	function getStatusVariant(status: string): 'success' | 'danger' | 'warning' | 'muted' {
		switch (status) {
			case 'SUCCESS':
				return 'success';
			case 'ERROR':
				return 'danger';
			case 'TIMEOUT':
				return 'warning';
			default:
				return 'muted';
		}
	}

	function goBack() {
		goto(`/u/${serverId}/workflow`);
	}
</script>

<svelte:head>
	<title>Workflow Execution Logs</title>
</svelte:head>

<Page>
	<PageToolbar>
		<Button variant="ghost" size="sm" onclick={goBack}>
			<ArrowLeft class="h-4 w-4 mr-2" />
			Back
		</Button>
		{#snippet actions()}
			{#if snowflakeID}
				<Button variant="outline" size="sm" onclick={loadLogs} disabled={loading}>
					<RefreshCw class="h-4 w-4 mr-2" />
					Refresh
				</Button>
			{/if}
		{/snippet}
	</PageToolbar>

	<PageBody width="full" flush>
		{#if !snowflakeID}
			<div class="p-4 md:p-6">
				<Callout variant="warning">Invalid workflow ID. Please select a workflow to view logs.</Callout>
			</div>
		{:else if loading}
			<PageState variant="loading" skeleton="table" />
		{:else if error}
			<PageState variant="error" title="Failed to load logs" message={error} onRetry={loadLogs} />
		{:else if logs.length === 0}
			<PageState variant="empty" title="No execution logs" message="No execution logs found for this workflow." />
		{:else}
			<div class="[&>div]:overflow-visible">
				<Table.Root>
					<Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
						<Table.Row>
							<Table.Head class="pl-4">Time</Table.Head>
							<Table.Head>Triggered By</Table.Head>
							<Table.Head>Status</Table.Head>
							<Table.Head>Duration</Table.Head>
							<Table.Head>Blocks Executed</Table.Head>
							<Table.Head class="pr-4 text-right">Actions</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each logs as log}
							<Table.Row>
								<Table.Cell class="pl-4 tabular-nums">
									{new Date(log.triggeredAt).toLocaleString()}
								</Table.Cell>
								<Table.Cell class="font-mono text-[0.8125rem] text-muted-foreground">
									{log.triggeredBy}
								</Table.Cell>
								<Table.Cell>
									<Badge variant={getStatusVariant(log.status)}>
										{log.status}
									</Badge>
								</Table.Cell>
								<Table.Cell class="tabular-nums text-muted-foreground">
									{log.executionTimeMs}ms
								</Table.Cell>
								<Table.Cell class="tabular-nums text-muted-foreground">
									{log.blockLogs?.length || 0}
								</Table.Cell>
								<Table.Cell class="pr-4 text-right">
									<Button
										variant="ghost"
										size="sm"
										onclick={() => openLogDialog(log)}
									>
										<Eye class="h-4 w-4 mr-2" />
										View Details
									</Button>
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</div>
		{/if}
	</PageBody>
</Page>
<Dialog.Root bind:open={showLogDialog}>
	<Dialog.Content class="!max-w-4xl max-h-[90vh] overflow-y-auto">
		<Dialog.Header>
			<Dialog.Title>Execution Log Details</Dialog.Title>
			<Dialog.Description>
				Detailed information about this workflow execution
			</Dialog.Description>
		</Dialog.Header>
		{#if selectedLog}
			<div class="space-y-4 py-4">
				<div class="grid grid-cols-2 gap-4">
					<Card>
						<CardHeader>
							<CardTitle class="text-sm">Status</CardTitle>
						</CardHeader>
						<CardContent>
							<Badge variant={getStatusVariant(selectedLog.status)}>
								{selectedLog.status}
							</Badge>
						</CardContent>
					</Card>
					<Card>
						<CardHeader>
							<CardTitle class="text-sm">Duration</CardTitle>
						</CardHeader>
						<CardContent>
							{selectedLog.executionTimeMs}ms
						</CardContent>
					</Card>
					<Card>
						<CardHeader>
							<CardTitle class="text-sm">Triggered At</CardTitle>
						</CardHeader>
						<CardContent>
							{new Date(selectedLog.triggeredAt).toLocaleString()}
						</CardContent>
					</Card>
					<Card>
						<CardHeader>
							<CardTitle class="text-sm">Triggered By</CardTitle>
						</CardHeader>
						<CardContent>
							{selectedLog.triggeredBy}
						</CardContent>
					</Card>
				</div>
				
				{#if selectedLog.error}
					<Card class="border-destructive">
						<CardHeader>
							<CardTitle class="text-sm text-destructive">Error</CardTitle>
						</CardHeader>
						<CardContent>
							<pre class="text-sm bg-muted p-4 rounded overflow-auto">{JSON.stringify(selectedLog.error, null, 2)}</pre>
						</CardContent>
					</Card>
				{/if}

				{#if selectedLog.blockLogs && selectedLog.blockLogs.length > 0}
					<Card>
						<CardHeader>
							<CardTitle class="text-sm">Block Execution Logs</CardTitle>
							<CardDescription>{selectedLog.blockLogs.length} blocks executed</CardDescription>
						</CardHeader>
						<CardContent>
							<div class="space-y-2">
								{#each selectedLog.blockLogs as blockLog}
									<div class="border rounded p-3">
										<div class="flex justify-between items-start mb-2">
											<div>
												<div class="font-medium">{blockLog.blockType}</div>
												<div class="text-xs text-muted-foreground">ID: {blockLog.blockId}</div>
											</div>
											<div class="text-xs text-muted-foreground">
												{blockLog.executionTimeMs}ms
											</div>
										</div>
										{#if blockLog.error}
											<div class="mt-2 text-sm text-destructive">
												Error: {blockLog.error}
											</div>
										{/if}
										{#if blockLog.inputs && Object.keys(blockLog.inputs).length > 0}
											<details class="mt-2">
												<summary class="text-xs text-muted-foreground cursor-pointer">View Inputs</summary>
												<pre class="text-xs bg-muted p-2 rounded mt-1 overflow-auto">{JSON.stringify(blockLog.inputs, null, 2)}</pre>
											</details>
										{/if}
										{#if blockLog.templateRenderings && Object.keys(blockLog.templateRenderings).length > 0}
											<details class="mt-2">
												<summary class="text-xs text-muted-foreground cursor-pointer">View Template Renderings</summary>
												<div class="mt-2 space-y-3">
													{#each Object.entries(blockLog.templateRenderings) as [fieldName, rendering]}
														<div class="bg-muted p-3 rounded border">
															<div class="font-semibold text-xs mb-2">{fieldName}</div>
															<div class="space-y-2">
																<div>
																	<div class="text-xs text-muted-foreground mb-1">Raw Template:</div>
																	<pre class="text-xs bg-background p-2 rounded overflow-auto whitespace-pre-wrap">{rendering.raw}</pre>
																</div>
																<div>
																	<div class="text-xs text-muted-foreground mb-1">Rendered Value:</div>
																	<pre class="text-xs bg-background p-2 rounded overflow-auto whitespace-pre-wrap">{rendering.rendered}</pre>
																</div>
															</div>
														</div>
													{/each}
												</div>
											</details>
										{/if}
										{#if blockLog.executionContext}
											<details class="mt-2">
												<summary class="text-xs text-muted-foreground cursor-pointer">View Execution Context</summary>
												<div class="mt-2 space-y-2">
													{#if blockLog.executionContext.user && Object.keys(blockLog.executionContext.user).length > 0}
														<div class="bg-muted p-2 rounded">
															<div class="text-xs font-semibold mb-1">User Context</div>
															<pre class="text-xs bg-background p-2 rounded overflow-auto">{JSON.stringify(blockLog.executionContext.user, null, 2)}</pre>
														</div>
													{/if}
													{#if blockLog.executionContext.guild && Object.keys(blockLog.executionContext.guild).length > 0}
														<div class="bg-muted p-2 rounded">
															<div class="text-xs font-semibold mb-1">Guild Context</div>
															<pre class="text-xs bg-background p-2 rounded overflow-auto">{JSON.stringify(blockLog.executionContext.guild, null, 2)}</pre>
														</div>
													{/if}
													{#if blockLog.executionContext.channel && Object.keys(blockLog.executionContext.channel).length > 0}
														<div class="bg-muted p-2 rounded">
															<div class="text-xs font-semibold mb-1">Channel Context</div>
															<pre class="text-xs bg-background p-2 rounded overflow-auto">{JSON.stringify(blockLog.executionContext.channel, null, 2)}</pre>
														</div>
													{/if}
													{#if blockLog.executionContext.workflowVariables && Object.keys(blockLog.executionContext.workflowVariables).length > 0}
														<div class="bg-muted p-2 rounded">
															<div class="text-xs font-semibold mb-1">Workflow Variables</div>
															<pre class="text-xs bg-background p-2 rounded overflow-auto">{JSON.stringify(blockLog.executionContext.workflowVariables, null, 2)}</pre>
														</div>
													{/if}
													{#if blockLog.executionContext.globalVariables && Object.keys(blockLog.executionContext.globalVariables).length > 0}
														<div class="bg-muted p-2 rounded">
															<div class="text-xs font-semibold mb-1">Global Variables</div>
															<pre class="text-xs bg-background p-2 rounded overflow-auto">{JSON.stringify(blockLog.executionContext.globalVariables, null, 2)}</pre>
														</div>
													{/if}
													{#if blockLog.executionContext.nodeOutputs && Object.keys(blockLog.executionContext.nodeOutputs).length > 0}
														<div class="bg-muted p-2 rounded">
															<div class="text-xs font-semibold mb-1">Previous Node Outputs</div>
															<pre class="text-xs bg-background p-2 rounded overflow-auto">{JSON.stringify(blockLog.executionContext.nodeOutputs, null, 2)}</pre>
														</div>
													{/if}
													{#if blockLog.executionContext.loopState && Object.keys(blockLog.executionContext.loopState).length > 0}
														<div class="bg-muted p-2 rounded">
															<div class="text-xs font-semibold mb-1">Loop State</div>
															<pre class="text-xs bg-background p-2 rounded overflow-auto">{JSON.stringify(blockLog.executionContext.loopState, null, 2)}</pre>
														</div>
													{/if}
												</div>
											</details>
										{/if}
										{#if blockLog.outputs && Object.keys(blockLog.outputs).length > 0}
											<details class="mt-2">
												<summary class="text-xs text-muted-foreground cursor-pointer">View Outputs</summary>
												<pre class="text-xs bg-muted p-2 rounded mt-1 overflow-auto">{JSON.stringify(blockLog.outputs, null, 2)}</pre>
											</details>
										{/if}
									</div>
								{/each}
							</div>
						</CardContent>
					</Card>
				{/if}
			</div>
		{/if}
		<div class="flex justify-end">
			<Button variant="outline" onclick={closeLogDialog}>
				Close
			</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>


