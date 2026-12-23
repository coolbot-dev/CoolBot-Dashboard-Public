<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { matchesRealtimeRefresh, onRealtimeRefresh } from '$lib/client/realtimeRefresh';
	import { Button } from '$lib/components/ui/button';
	import { Callout, Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
	import { toast } from '$lib/toast/toast.svelte';
	import StatusBadge from '$lib/components/ui/status-badge.svelte';
	import * as Table from '$lib/components/ui/table';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Badge } from '$lib/components/ui/badge';
	import { Plus, Trash2, Copy, CheckCircle2 } from 'lucide-svelte';

	interface ApiKey {
		keyId: string;
		name: string;
		keyPrefix: string;
		createdAt: number;
		lastUsedAt: number;
		isActive: boolean;
	}

	const apiExampleBase = $derived.by(() => {
		const base = ($page.data.apiBaseUrl as string | undefined) || 'http://localhost:8080';
		const trimmed = base.replace(/\/+$/, '');
		if (trimmed.endsWith('/api/v2')) return trimmed;
		if (trimmed.endsWith('/api/v1')) return `${trimmed.slice(0, -3)}2`;
		if (trimmed.endsWith('/api')) return `${trimmed}/v2`;
		return `${trimmed}/api/v2`;
	});

	let apiKeys = $state<ApiKey[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let showCreateModal = $state(false);
	let showKeyModal = $state(false);
	let createName = $state('');
	let isCreating = $state(false);
	let newApiKey = $state<{ fullKey: string; keyPrefix: string; name: string } | null>(null);
	let copiedKeyId = $state<string | null>(null);

	const serverId = $derived($page.params.server);

	onMount(async () => {
		await loadApiKeys();

		return onRealtimeRefresh((detail) => {
			if (matchesRealtimeRefresh(detail, 'apikey', serverId)) {
				void loadApiKeys();
			}
		});
	});

	async function loadApiKeys() {
		if (!serverId) {
			loading = false;
			return;
		}

		loading = true;
		error = null;
		try {
			const response = await fetch(`/api/apikeys?path=/apikeys/byguild/${serverId}`);
			
			if (!response.ok) {
				throw new Error('Failed to load API keys');
			}
			
			const data = await response.json();
			if (Array.isArray(data)) {
				apiKeys = data;
			} else if (data.data && Array.isArray(data.data)) {
				apiKeys = data.data;
			} else {
				apiKeys = [];
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to load API keys';
			console.error('[loadApiKeys] Error:', e);
		} finally {
			loading = false;
		}
	}

	async function createApiKey() {
		if (!createName.trim()) {
			toast.error('API key name is required');
			return;
		}

		if (!serverId) {
			toast.error('Server ID is required');
			return;
		}

		isCreating = true;
		try {
			const response = await fetch('/api/apikeys?path=/apikeys', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					path: '/apikeys',
					guildId: serverId,
					name: createName.trim()
				})
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to create API key' }));
				throw new Error(errorData.error || 'Failed to create API key');
			}

			const data = await response.json();
			const keyData = Array.isArray(data) ? data[0] : (data.data || data);
			
			newApiKey = {
				fullKey: keyData.fullKey,
				keyPrefix: keyData.keyPrefix,
				name: keyData.name || createName.trim()
			};

			showCreateModal = false;
			showKeyModal = true;
			createName = '';
			await loadApiKeys();
		} catch (e) {
			toast.fail(e, 'Failed to create API key');
		} finally {
			isCreating = false;
		}
	}

	async function deleteApiKey(keyId: string) {
		// TODO(ConfirmDialog)
		if (!confirm('Are you sure you want to delete this API key? This action cannot be undone.')) {
			return;
		}

		try {
			const response = await fetch(`/api/apikeys?path=/apikeys/${keyId}&guildId=${serverId}`, {
				method: 'DELETE'
			});

			if (!response.ok) {
				throw new Error('Failed to delete API key');
			}

			await loadApiKeys();
		} catch (e) {
			toast.fail(e, 'Failed to delete API key');
		}
	}

	async function deactivateApiKey(keyId: string) {
		// TODO(ConfirmDialog)
		if (!confirm('Are you sure you want to deactivate this API key? It will no longer work.')) {
			return;
		}

		try {
			const response = await fetch('/api/apikeys', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					path: `/apikeys/${keyId}/deactivate`,
					guildId: serverId
				})
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Failed to deactivate API key' }));
				console.error('[deactivateApiKey] Error response:', errorData);
				// Handle both wrapped and unwrapped error formats
				const errorMessage = errorData.error?.message || errorData.error?.code || errorData.error || errorData.message || 'Failed to deactivate API key';
				throw new Error(errorMessage);
			}

			// Success - reload the API keys list
			await loadApiKeys();
		} catch (e) {
			console.error('[deactivateApiKey] Error:', e);
			toast.fail(e, 'Failed to deactivate API key');
		}
	}

	function copyToClipboard(text: string, keyId: string) {
		navigator.clipboard.writeText(text).then(() => {
			copiedKeyId = keyId;
			setTimeout(() => {
				copiedKeyId = null;
			}, 2000);
		}).catch(() => {
			toast.error('Failed to copy to clipboard');
		});
	}

	function formatDate(timestamp: number): string {
		if (!timestamp || timestamp === 0) {
			return 'Never';
		}
		return new Date(timestamp).toLocaleString();
	}
</script>

<svelte:head>
	<title>API Keys - Workflows</title>
</svelte:head>

<Page>
	<PageToolbar>
		<span class="text-sm text-muted-foreground tabular-nums">
			{#if !loading && !error}{apiKeys.length} key{apiKeys.length === 1 ? '' : 's'}{/if}
		</span>
		{#snippet actions()}
			<Button size="sm" onclick={() => (showCreateModal = true)}>
				<Plus class="h-4 w-4 mr-2" />
				Create API Key
			</Button>
		{/snippet}
	</PageToolbar>

	<div class="shrink-0 border-b border-border p-3">
		<Callout variant="info">
			<span class="font-medium">API key security.</span>
			API keys provide full access (create, read, update, delete) to global variables. Keep your keys secure and never share them publicly.
			Each key is scoped to your server and can be deactivated or deleted at any time.
		</Callout>
	</div>

	<PageBody width="full" flush>
		{#if loading}
			<PageState variant="loading" skeleton="table" />
		{:else if error}
			<PageState variant="error" title="Failed to load API keys" message={error} onRetry={loadApiKeys} />
		{:else if apiKeys.length === 0}
			<PageState variant="empty" title="No API keys yet" message="Create your first API key to get started.">
				<Button size="sm" onclick={() => (showCreateModal = true)}>
					<Plus class="h-4 w-4 mr-2" />
					Create API Key
				</Button>
			</PageState>
		{:else}
			<table class="w-full caption-bottom text-sm">
				<Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
					<Table.Row>
						<Table.Head class="h-9">Name</Table.Head>
						<Table.Head class="h-9">Key Prefix</Table.Head>
						<Table.Head class="h-9">Status</Table.Head>
						<Table.Head class="h-9">Created</Table.Head>
						<Table.Head class="h-9">Last Used</Table.Head>
						<Table.Head class="h-9 text-right">Actions</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each apiKeys as key}
						<Table.Row>
							<Table.Cell class="font-medium">{key.name}</Table.Cell>
							<Table.Cell>
								<code class="px-2 py-1 bg-muted rounded font-mono text-[0.8125rem]">{key.keyPrefix}...</code>
							</Table.Cell>
							<Table.Cell>
								{#if key.isActive}
									<Badge variant="success">
										<CheckCircle2 class="h-3 w-3 mr-1" />
										Active
									</Badge>
								{:else}
									<StatusBadge status="inactive" label="Inactive" />
								{/if}
							</Table.Cell>
							<Table.Cell class="text-muted-foreground text-sm tabular-nums">
								{formatDate(key.createdAt)}
							</Table.Cell>
							<Table.Cell class="text-muted-foreground text-sm tabular-nums">
								{formatDate(key.lastUsedAt)}
							</Table.Cell>
							<Table.Cell class="text-right">
								<div class="flex justify-end gap-2">
									{#if key.isActive}
										<Button
											variant="ghost"
											size="sm"
											onclick={() => deactivateApiKey(key.keyId)}
										>
											Deactivate
										</Button>
									{/if}
									<Button
										variant="ghost"
										size="sm"
										aria-label="Delete API key"
										onclick={() => deleteApiKey(key.keyId)}
									>
										<Trash2 class="h-4 w-4 text-danger" />
									</Button>
								</div>
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</table>
		{/if}
	</PageBody>
</Page>
<!-- Create API Key Modal -->
<Dialog.Root bind:open={showCreateModal}>
	<Dialog.Content class="!max-w-md">
		<Dialog.Header>
			<Dialog.Title>Create API Key</Dialog.Title>
			<Dialog.Description>
				Create a new API key for programmatic access to global variables. Give it a descriptive name to help you identify it later.
			</Dialog.Description>
		</Dialog.Header>
		<div class="space-y-4 py-4">
			<div class="space-y-2">
				<Label for="name">API Key Name</Label>
				<Input
					id="name"
					placeholder="My Integration API Key"
					bind:value={createName}
				/>
				<p class="text-xs text-muted-foreground">
					Choose a descriptive name to identify this key (e.g., "Production Bot", "Development Script")
				</p>
			</div>
		</div>
		<div class="flex justify-end gap-2">
			<Button variant="outline" onclick={() => showCreateModal = false} disabled={isCreating}>
				Cancel
			</Button>
			<Button onclick={createApiKey} disabled={isCreating || !createName.trim()}>
				{isCreating ? 'Creating...' : 'Create'}
			</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>

<!-- Show New API Key Modal -->
<Dialog.Root bind:open={showKeyModal}>
	<Dialog.Content class="!max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>API Key Created</Dialog.Title>
			<Dialog.Description>
				Your API key has been created. <strong class="text-danger">Save this key now - it will not be shown again!</strong>
			</Dialog.Description>
		</Dialog.Header>
		<div class="space-y-4 py-4">
			<Callout variant="warning">
				<span class="font-medium">Important.</span>
				This is the only time you'll see the full API key. Make sure to copy and save it securely.
			</Callout>
			
			<div class="space-y-2">
				<Label>API Key Name</Label>
				<div class="p-3 bg-muted rounded-md text-sm font-medium">{newApiKey?.name || ''}</div>
			</div>
			
			<div class="space-y-2">
				<Label>Your API Key</Label>
				<div class="flex gap-2">
					<code class="flex-1 p-3 bg-muted rounded-md text-sm font-mono break-all select-all">
						{newApiKey?.fullKey || ''}
					</code>
					<Button
						variant="outline"
						size="icon"
						class="flex-shrink-0"
						onclick={() => newApiKey && copyToClipboard(newApiKey.fullKey, 'new-key')}
						title="Copy to clipboard"
					>
						{#if copiedKeyId === 'new-key'}
							<CheckCircle2 class="h-4 w-4 text-success" />
						{:else}
							<Copy class="h-4 w-4" />
						{/if}
					</Button>
				</div>
			</div>
			
			<div class="space-y-2">
				<Label>Usage Example</Label>
				<div class="p-3 bg-muted rounded-md">
					<pre class="text-xs font-mono whitespace-pre-wrap break-all overflow-wrap-anywhere"><code>curl -H "Authorization: Bearer {newApiKey?.fullKey || 'YOUR_API_KEY'}" \
  {apiExampleBase}/variables/byguild/{serverId || 'GUILD_ID'}</code></pre>
				</div>
			</div>
		</div>
		<div class="flex justify-end gap-2">
			<Button onclick={() => { showKeyModal = false; newApiKey = null; }}>
				I've Saved My Key
			</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>
