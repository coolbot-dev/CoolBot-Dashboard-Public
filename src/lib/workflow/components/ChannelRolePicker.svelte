<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Popover from '$lib/components/ui/popover';
	import { Label } from '$lib/components/ui/label';
	import { Hash, Shield, Search } from 'lucide-svelte';
	import { Input } from '$lib/components/ui/input';
	import { insertIntoFocusedField } from './variablePickerContext.svelte';

	let {
		serverId,
		persistent = false
	}: {
		serverId: string;
		persistent?: boolean;
	} = $props();

	let open = $state(persistent);
	let searchQuery = $state('');
	let channels = $state<Array<{ object_id: string; object_name: string; type?: number }>>([]);
	let roles = $state<Array<{ object_id: string; object_name: string }>>([]);
	let loading = $state(true);

	onMount(async () => {
		if (!serverId) {
			console.error('[ChannelRolePicker] No serverId provided');
			loading = false;
			return;
		}
		try {
			// Fetch channels and roles in one request
			const channelsResponse = await fetch(`/api/guild-full`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ serverId })
			});

			if (channelsResponse.ok) {
				const channelsData = await channelsResponse.json();
				const allChannels = channelsData.data?.channels || channelsData.data?.textChannels || [];
				channels = allChannels.map((ch: any) => ({
					object_id: ch.object_id || ch.id,
					object_name: ch.object_name || ch.name,
					type: ch.type
				}));

				const rolesArray = channelsData.data?.roles || [];
				roles = rolesArray.map((r: any) => ({
					object_id: r.object_id,
					object_name: r.object_name
				}));
			}
		} catch (error) {
			console.error('[ChannelRolePicker] Error loading channels/roles:', error);
		} finally {
			loading = false;
		}
	});

	const filteredChannels = $derived(
		channels.filter((ch) =>
			ch.object_name.toLowerCase().includes(searchQuery.toLowerCase())
		)
	);

	const filteredRoles = $derived(
		roles.filter((r) =>
			r.object_name.toLowerCase().includes(searchQuery.toLowerCase())
		)
	);

	function insertId(id: string) {
		if (insertIntoFocusedField(id)) {
			if (!persistent) {
				open = false;
				searchQuery = '';
			}
		}
	}
</script>

{#if persistent}
	<!-- Persistent mode - render directly without popover -->
	<div class="space-y-3">
		<div class="space-y-2">
			<Label>Search Channels & Roles</Label>
			<Input
				placeholder="Search..."
				value={searchQuery}
				oninput={(e) => searchQuery = e.currentTarget.value}
			/>
		</div>

		{#if loading}
			<div class="text-sm text-muted-foreground p-4 text-center">Loading...</div>
		{:else}
			<div class="space-y-4">
				<!-- Channels Section -->
				{#if filteredChannels.length > 0}
					<div>
						<div class="flex items-center gap-2 mb-2 px-2">
							<Hash class="h-4 w-4" />
							<Label class="text-sm font-medium">Channels</Label>
						</div>
						<div class="space-y-1 max-h-48 overflow-y-auto">
							{#each filteredChannels as channel}
								<button
									type="button"
									class="w-full text-left px-2 py-1.5 text-sm hover:bg-accent rounded flex items-center justify-between group"
									onclick={() => insertId(channel.object_id)}
								>
									<span class="text-foreground">{channel.object_name}</span>
									<code class="text-xs bg-muted px-1.5 py-0.5 rounded group-hover:bg-muted/80 text-muted-foreground">
										{channel.object_id}
									</code>
								</button>
							{/each}
						</div>
					</div>
				{/if}

				<!-- Roles Section -->
				{#if filteredRoles.length > 0}
					<div>
						<div class="flex items-center gap-2 mb-2 px-2">
							<Shield class="h-4 w-4" />
							<Label class="text-sm font-medium">Roles</Label>
						</div>
						<div class="space-y-1 max-h-48 overflow-y-auto">
							{#each filteredRoles as role}
								<button
									type="button"
									class="w-full text-left px-2 py-1.5 text-sm hover:bg-accent rounded flex items-center justify-between group"
									onclick={() => insertId(role.object_id)}
								>
									<span class="text-foreground">{role.object_name}</span>
									<code class="text-xs bg-muted px-1.5 py-0.5 rounded group-hover:bg-muted/80 text-muted-foreground">
										{role.object_id}
									</code>
								</button>
							{/each}
						</div>
					</div>
				{/if}

				{#if !loading && filteredChannels.length === 0 && filteredRoles.length === 0}
					<div class="text-sm text-muted-foreground p-4 text-center">No results found</div>
				{/if}
			</div>
		{/if}
	</div>
{:else}
	<!-- Popover mode -->
	<Popover.Root bind:open={open}>
		<Popover.Trigger>
			<Button variant="outline" size="sm">
				<Hash class="h-4 w-4 mr-2" />
				Insert ID
			</Button>
		</Popover.Trigger>
		<Popover.Content 
			class="!z-[200] w-96 max-h-[500px] overflow-y-auto" 
			side="bottom" 
			align="end"
		>
			<div class="space-y-3">
				<div class="space-y-2">
					<Label>Search Channels & Roles</Label>
					<Input
						placeholder="Search..."
						value={searchQuery}
						oninput={(e) => searchQuery = e.currentTarget.value}
					/>
				</div>

				{#if loading}
					<div class="text-sm text-muted-foreground p-4 text-center">Loading...</div>
				{:else}
					<div class="space-y-4">
						<!-- Channels Section -->
						{#if filteredChannels.length > 0}
							<div>
								<div class="flex items-center gap-2 mb-2 px-2">
									<Hash class="h-4 w-4" />
									<Label class="text-sm font-medium">Channels</Label>
								</div>
								<div class="space-y-1 max-h-48 overflow-y-auto">
									{#each filteredChannels as channel}
										<button
											type="button"
											class="w-full text-left px-2 py-1.5 text-sm hover:bg-accent rounded flex items-center justify-between group"
											onclick={() => insertId(channel.object_id)}
										>
											<span class="text-foreground">{channel.object_name}</span>
											<code class="text-xs bg-muted px-1.5 py-0.5 rounded group-hover:bg-muted/80 text-muted-foreground">
												{channel.object_id}
											</code>
										</button>
									{/each}
								</div>
							</div>
						{/if}

						<!-- Roles Section -->
						{#if filteredRoles.length > 0}
							<div>
								<div class="flex items-center gap-2 mb-2 px-2">
									<Shield class="h-4 w-4" />
									<Label class="text-sm font-medium">Roles</Label>
								</div>
								<div class="space-y-1 max-h-48 overflow-y-auto">
									{#each filteredRoles as role}
										<button
											type="button"
											class="w-full text-left px-2 py-1.5 text-sm hover:bg-accent rounded flex items-center justify-between group"
											onclick={() => insertId(role.object_id)}
										>
											<span class="text-foreground">{role.object_name}</span>
											<code class="text-xs bg-muted px-1.5 py-0.5 rounded group-hover:bg-muted/80 text-muted-foreground">
												{role.object_id}
											</code>
										</button>
									{/each}
								</div>
							</div>
						{/if}

						{#if !loading && filteredChannels.length === 0 && filteredRoles.length === 0}
							<div class="text-sm text-muted-foreground p-4 text-center">No results found</div>
						{/if}
					</div>
				{/if}
			</div>
		</Popover.Content>
	</Popover.Root>
{/if}
