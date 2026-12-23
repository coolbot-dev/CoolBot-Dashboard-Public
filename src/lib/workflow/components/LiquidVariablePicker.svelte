<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Popover from '$lib/components/ui/popover';
	import { Label } from '$lib/components/ui/label';
	import { ChevronRight, Search, Package, Link, User, Building2, Hash, BarChart3, Users } from 'lucide-svelte';
	import { Input } from '$lib/components/ui/input';
	import { fetchContextVariables, type VariableCategory } from '$lib/workflow/contextVariableService';

	let {
		onInsert,
		availableOutputs = [],
		persistent = false,
		inLoop = false
	}: {
		onInsert: (value: string) => void;
		availableOutputs?: Array<{ label: string; value: string }>;
		persistent?: boolean;
		inLoop?: boolean;
	} = $props();

	let open = $state(persistent);
	let searchQuery = $state('');
	let contextCategories = $state<VariableCategory[]>([]);
	let loading = $state(true);

	// Map icon identifiers to Lucide icon components
	const iconMap: Record<string, any> = {
		user: User,
		guild: Building2,
		channel: Hash,
		analytics: BarChart3,
		roster: Users,
		vars: Package,
		global: Package,
		link: Link
	};

	// Combine context categories with Block Outputs and Loop Variables
	const categories = $derived.by(() => {
		const mappedCategories = contextCategories.map((cat) => ({
			...cat,
			icon: iconMap[cat.icon] || Package
		}));

		// Add Loop Variables category only when inside a loop subgraph
		if (inLoop) {
			mappedCategories.push({
				name: 'Loop Variables',
				icon: Package,
				variables: [
					{ label: 'Current Item', value: '{{loop.item}}', description: 'The current item in the loop' },
					{ label: 'Index (1-based)', value: '{{loop.index}}', description: 'Current position starting from 1' },
					{ label: 'Index (0-based)', value: '{{loop.index0}}', description: 'Current position starting from 0' },
					{ label: 'Is First', value: '{{loop.first}}', description: 'True if this is the first iteration' },
					{ label: 'Is Last', value: '{{loop.last}}', description: 'True if this is the last iteration' },
					{ label: 'Total Length', value: '{{loop.length}}', description: 'Total number of items in the collection' }
				]
			});
		}

		// Add Block Outputs category if there are any outputs
		if (availableOutputs.length > 0) {
			mappedCategories.push({
				name: 'Block Outputs',
				icon: Link,
				variables: availableOutputs
			});
		}

		return mappedCategories;
	});

	// Initialize expanded categories based on loaded data
	let expandedCategories = $state<Set<string>>(new Set());

	onMount(async () => {
		try {
			const metadata = await fetchContextVariables();
			contextCategories = metadata.categories || [];
			// Expand all categories by default
			const defaultExpanded = new Set(contextCategories.map(cat => cat.name));
			if (availableOutputs.length > 0) {
				defaultExpanded.add('Block Outputs');
			}
			expandedCategories = defaultExpanded;
		} catch (error) {
			console.error('[LiquidVariablePicker] Error loading context variables:', error);
		} finally {
			loading = false;
		}
	});

	const filteredCategories = $derived.by(() => {
		if (!searchQuery.trim()) {
			return categories;
		}
		const query = searchQuery.toLowerCase();
		return categories.map((cat) => ({
			...cat,
			variables: cat.variables.filter((v) => 
				v.label.toLowerCase().includes(query) || 
				v.value.toLowerCase().includes(query)
			)
		})).filter((cat) => cat.variables.length > 0);
	});

	function toggleCategory(name: string) {
		if (expandedCategories.has(name)) {
			expandedCategories.delete(name);
		} else {
			expandedCategories.add(name);
		}
		expandedCategories = new Set(expandedCategories);
	}

	function insertVariable(value: string) {
		onInsert(value);
		if (!persistent) {
			open = false;
			searchQuery = '';
		}
	}
	
</script>

{#if persistent}
	<!-- Persistent mode - render directly without popover -->
	<div class="space-y-3">
		<div class="space-y-2">
			<Label>Search Variables</Label>
			<Input
				placeholder="Search..."
				value={searchQuery}
				oninput={(e) => searchQuery = e.currentTarget.value}
			/>
		</div>

		{#if loading}
			<div class="text-sm text-muted-foreground p-4 text-center">Loading variables...</div>
		{:else if filteredCategories.length === 0}
			<div class="text-sm text-muted-foreground p-4 text-center">No variables found</div>
		{:else}
			<div class="space-y-2">
				{#each filteredCategories as category}
					{#if category.variables.length > 0}
						{@const IconComponent = category.icon}
						<div>
							<button
								type="button"
								class="w-full flex items-center justify-between p-2 hover:bg-accent rounded text-sm font-medium"
								onclick={() => toggleCategory(category.name)}
							>
								<span class="flex items-center gap-2">
									<IconComponent class="h-4 w-4" />
									{category.name}
								</span>
								<span
									class="h-4 w-4 transition-transform"
									class:rotate-90={expandedCategories.has(category.name)}
								>
									<ChevronRight class="h-4 w-4" />
								</span>
							</button>
							{#if expandedCategories.has(category.name)}
								<div class="ml-4 space-y-1 mt-1">
									{#each category.variables as variable}
										<button
											type="button"
											class="w-full text-left px-2 py-1.5 text-sm hover:bg-accent rounded flex flex-col gap-1 group"
											onclick={() => insertVariable(variable.value)}
										>
											<div class="flex items-center justify-between w-full">
												<span class="text-foreground font-medium">{variable.label}</span>
											</div>
											<code class="text-xs bg-muted px-1.5 py-0.5 rounded group-hover:bg-muted/80 text-muted-foreground w-full text-left">
												{variable.value}
											</code>
											{#if variable.description}
												<p class="text-xs text-muted-foreground">{variable.description}</p>
											{/if}
										</button>
									{/each}
								</div>
							{/if}
						</div>
					{/if}
				{/each}
			</div>
		{/if}
	</div>
{:else}
	<!-- Popover mode - original behavior -->
	<Popover.Root bind:open={open}>
		<Popover.Trigger asChild>
			{#snippet child({ props })}
				<button
					{...props}
					type="button"
					class="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-9 px-3"
				>
					<Search class="h-4 w-4 mr-2" />
					Insert Variable
				</button>
			{/snippet}
		</Popover.Trigger>
		<Popover.Content 
			class="!z-[200] w-96 max-h-[500px] overflow-y-auto" 
			side="bottom" 
			align="end"
		>
		<div class="space-y-3">
			<div class="space-y-2">
				<Label>Search Variables</Label>
				<Input
					placeholder="Search..."
					value={searchQuery}
					oninput={(e) => searchQuery = e.currentTarget.value}
				/>
			</div>

			{#if loading}
				<div class="text-sm text-muted-foreground p-4 text-center">Loading variables...</div>
			{:else if filteredCategories.length === 0}
				<div class="text-sm text-muted-foreground p-4 text-center">No variables found</div>
			{:else}
				<div class="space-y-2">
					{#each filteredCategories as category}
						{#if category.variables.length > 0}
							{@const IconComponent = category.icon}
							<div>
								<button
									type="button"
									class="w-full flex items-center justify-between p-2 hover:bg-accent rounded text-sm font-medium"
									onclick={() => toggleCategory(category.name)}
								>
									<span class="flex items-center gap-2">
										<IconComponent class="h-4 w-4" />
										{category.name}
									</span>
									<span
										class="h-4 w-4 transition-transform"
										class:rotate-90={expandedCategories.has(category.name)}
									>
										<ChevronRight class="h-4 w-4" />
									</span>
								</button>
								{#if expandedCategories.has(category.name)}
									<div class="ml-4 space-y-1 mt-1">
										{#each category.variables as variable}
											<button
												type="button"
												class="w-full text-left px-2 py-1.5 text-sm hover:bg-accent rounded flex flex-col gap-1 group"
												onclick={() => insertVariable(variable.value)}
											>
												<div class="flex items-center justify-between w-full">
													<span class="text-foreground font-medium">{variable.label}</span>
												</div>
												<code class="text-xs bg-muted px-1.5 py-0.5 rounded group-hover:bg-muted/80 text-muted-foreground w-full text-left">
													{variable.value}
												</code>
												{#if variable.description}
													<p class="text-xs text-muted-foreground">{variable.description}</p>
												{/if}
											</button>
										{/each}
									</div>
								{/if}
							</div>
						{/if}
					{/each}
				</div>
			{/if}
		</div>
	</Popover.Content>
	</Popover.Root>
{/if}

