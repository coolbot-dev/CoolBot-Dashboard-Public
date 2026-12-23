<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { matchesRealtimeRefresh, onRealtimeRefresh } from '$lib/client/realtimeRefresh';
	import type { GlobalVariable } from '$lib/types/workflow';
	import { Button } from '$lib/components/ui/button';
	import { Page, PageToolbar, PageBody, PageState } from '$lib/components/page';
	import { toast } from '$lib/toast/toast.svelte';
	import * as Table from '$lib/components/ui/table';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Textarea } from '$lib/components/ui/textarea';
	import { Badge } from '$lib/components/ui/badge';
	import { Plus, Trash2 } from 'lucide-svelte';

	let variables = $state<GlobalVariable[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let showCreateModal = $state(false);
	let createName = $state('');
	let createValue = $state('');
	let isCreating = $state(false);

	const serverId = $derived($page.params.server);

	onMount(async () => {
		await loadVariables();

		return onRealtimeRefresh((detail) => {
			if (matchesRealtimeRefresh(detail, 'variable', serverId)) {
				void loadVariables();
			}
		});
	});

	async function loadVariables() {
		loading = true;
		error = null;
		try {
			const response = await fetch(`/api/variables?path=/variables/byguild/${serverId}`);
			
			if (!response.ok) {
				throw new Error('Failed to load variables');
			}
			
			const data = await response.json();
			// ApiResponseHandler already unwraps the response, so data is the array directly
			// But handle both wrapped and unwrapped formats for safety
			if (Array.isArray(data)) {
				variables = data;
			} else if (data.data && Array.isArray(data.data)) {
				variables = data.data;
			} else {
				variables = [];
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to load variables';
			console.error('[loadVariables] Error:', e);
		} finally {
			loading = false;
		}
	}

	function inferValueType(value: string): any {
		// Try to infer the type from the value
		const trimmed = value.trim();
		
		// Try JSON first
		if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
			try {
				return JSON.parse(trimmed);
			} catch {
				// Not valid JSON, continue
			}
		}
		
		// Try boolean
		if (trimmed === 'true') return true;
		if (trimmed === 'false') return false;
		
		// Try number
		if (/^-?\d+\.?\d*$/.test(trimmed)) {
			const num = parseFloat(trimmed);
			if (!isNaN(num)) {
				// Return as integer if no decimal, otherwise float
				return num % 1 === 0 ? parseInt(trimmed, 10) : num;
			}
		}
		
		// Default to string
		return trimmed;
	}

	async function createVariable() {
		if (!createName.trim()) {
			toast.error('Variable name is required');
			return;
		}

		if (!createValue.trim()) {
			toast.error('Variable value is required');
			return;
		}

		isCreating = true;
		try {
			const parsedValue = inferValueType(createValue);

			const response = await fetch('/api/variables', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					path: '/variables',
					guildId: serverId,
					name: createName.trim(),
					value: parsedValue
				})
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to create variable' }));
				throw new Error(errorData.error || 'Failed to create variable');
			}

			showCreateModal = false;
			createName = '';
			createValue = '';
			await loadVariables();
		} catch (e) {
			toast.fail(e, 'Failed to create variable');
		} finally {
			isCreating = false;
		}
	}

	async function deleteVariable(variableId: string) {
		// TODO(ConfirmDialog): replace native confirm()
		if (!confirm('Are you sure you want to delete this variable?')) {
			return;
		}

		try {
			const response = await fetch(`/api/variables?path=/variables/${variableId}`, {
				method: 'DELETE'
			});

			if (!response.ok) {
				throw new Error('Failed to delete variable');
			}

			await loadVariables();
		} catch (e) {
			toast.fail(e, 'Failed to delete variable');
		}
	}

	function formatValue(value: any): string {
		if (value === null || value === undefined) {
			return 'null';
		}
		if (typeof value === 'object') {
			return JSON.stringify(value, null, 2);
		}
		return String(value);
	}

	function formatType(value: any): string {
		if (value === null) return 'null';
		if (Array.isArray(value)) return 'array';
		return typeof value;
	}
</script>

<svelte:head>
	<title>Global Variables - Workflows</title>
</svelte:head>

<Page>
	<PageToolbar>
		{#snippet actions()}
			<Button size="sm" onclick={() => showCreateModal = true}>
				<Plus class="h-4 w-4 mr-2" />
				Create Variable
			</Button>
		{/snippet}
	</PageToolbar>

	<PageBody width="full" flush>
		{#if loading}
			<PageState variant="loading" skeleton="table" />
		{:else if error}
			<PageState variant="error" title="Failed to load variables" message={error} onRetry={loadVariables} />
		{:else if variables.length === 0}
			<PageState variant="empty" title="No global variables yet" message="Create your first variable!">
				<Button size="sm" onclick={() => showCreateModal = true}>
					<Plus class="h-4 w-4 mr-2" />
					Create Variable
				</Button>
			</PageState>
		{:else}
			<div class="[&>div]:overflow-visible">
				<Table.Root>
					<Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
						<Table.Row>
							<Table.Head class="pl-4">Name</Table.Head>
							<Table.Head>Type</Table.Head>
							<Table.Head>Value</Table.Head>
							<Table.Head>Last Updated</Table.Head>
							<Table.Head class="pr-4 text-right">Actions</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each variables as variable}
							<Table.Row>
								<Table.Cell class="pl-4 font-medium">{variable.name}</Table.Cell>
								<Table.Cell>
									<Badge variant="muted">{formatType(variable.value)}</Badge>
								</Table.Cell>
								<Table.Cell>
									<div class="max-w-md truncate font-mono text-[0.8125rem]">
										{formatValue(variable.value)}
									</div>
								</Table.Cell>
								<Table.Cell class="tabular-nums text-muted-foreground">
									{new Date(variable.updatedAt).toLocaleString()}
								</Table.Cell>
								<Table.Cell class="pr-4 text-right">
									<Button
										variant="ghost"
										size="sm"
										onclick={() => deleteVariable(variable.variableId)}
									>
										<Trash2 class="h-4 w-4 text-danger" />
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
<Dialog.Root bind:open={showCreateModal}>
	<Dialog.Content class="!max-w-md">
		<Dialog.Header>
			<Dialog.Title>Create Global Variable</Dialog.Title>
			<Dialog.Description>
				Create a new global variable that can be accessed across all workflows.
			</Dialog.Description>
		</Dialog.Header>
		<div class="space-y-4 py-4">
			<div class="space-y-2">
				<Label for="name">Variable Name</Label>
				<Input
					id="name"
					placeholder="my_variable"
					bind:value={createName}
				/>
			</div>
			<div class="space-y-2">
				<Label for="value">Value</Label>
				<Textarea
					id="value"
					placeholder="Enter value (type will be inferred: text, 123, true, JSON)"
					bind:value={createValue}
					class="font-mono min-h-[100px]"
				/>
				<p class="text-xs text-muted-foreground">
					Type will be automatically inferred: strings, numbers, booleans (true/false), or JSON objects/arrays
				</p>
			</div>
		</div>
		<div class="flex justify-end gap-2">
			<Button variant="outline" onclick={() => showCreateModal = false} disabled={isCreating}>
				Cancel
			</Button>
			<Button onclick={createVariable} disabled={isCreating}>
				{isCreating ? 'Creating...' : 'Create'}
			</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>
