<script lang="ts">
	import { onMount } from 'svelte';
	import { Page, PageToolbar, PageBody, PageState, Panel, Stat, StatStrip } from '$lib/components/page';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Tabs, TabsContent, TabsList, TabsTrigger } from '$lib/components/ui/tabs';
	import { CreditCard, Package } from 'lucide-svelte';
	import { formatNumber, formatCredits, formatUsageDateTime } from '$lib/utils';
	import { toast } from '$lib/toast/toast.svelte';
	import { goto } from '$app/navigation';
	import { ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-svelte';
	import { Label } from '$lib/components/ui/label';
	import { Popover, PopoverContent, PopoverTrigger } from '$lib/components/ui/popover';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { ScrollArea } from '$lib/components/ui/scroll-area';
	import { ChevronDown } from 'lucide-svelte';
	import * as Table from '$lib/components/ui/table';
	import { aiUsageNewEventStore } from '$lib/stores/aiUsageNewEventStore';
	import AiDisabledOverlay from '$lib/components/ai/AiDisabledOverlay.svelte';

	type CreditBalance = {
		freeTokensRemaining?: number;
		paidCredits?: number;
		totalCredits?: number;
		[key: string]: unknown;
	};

	type UsageStats = {
		totalCredits?: number;
		requestsByModel?: Record<string, number>;
		tokensByModel?: Record<string, number>;
		creditsByModel?: Record<string, number>;
		multipliersByModel?: Record<string, number>;
	};

	let { data, form }: { data: any; form: any } = $props();

	let loading = $state(true);
	let error = $state('');

	let balance = $state<CreditBalance | null>(null);
	let usage = $state<any[]>([]);
	let stats = $state<UsageStats | null>(null);

	let purchasing = $state(false);
	let selectedPack = $state<string | null>(null);

	// Credit packs - loaded from API
	let creditPacks = $state<any[]>([]);
	let subscriptionPlans = $state<any[]>([]);

	let packsLoading = $derived(creditPacks.length === 0);

	let activeTab = $state('usage'); // default to Usage History on load
	let aiGloballyDisabled = $derived(data.aiGloballyDisabled === true);
	let aiDisabledReason = $derived(data.aiDisabledReason || 'CoolBot is no longer being actively developed or maintained. AI features have been disabled globally to reduce ongoing costs.');

	// Usage history: filters, sort and pagination
	const PAGE_SIZE = 50;
	let selectedFeatures = $state<Set<string>>(new Set());
	let selectedModels = $state<Set<string>>(new Set());
	let sortBy = $state<'timestamp' | 'model' | 'feature' | 'tokens'>('timestamp');
	let sortOrder = $state<'asc' | 'desc'>('desc');
	let currentPage = $state(1);

	let uniqueFeatures = $derived.by(() => {
		const u = Array.isArray(usage) ? usage : [];
		const set = new Set<string>();
		u.forEach((e) => {
			const f = e.feature;
			const s = f != null && String(f).trim() !== '' ? String(f) : '';
			set.add(s);
		});
		return Array.from(set).sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)));
	});
	let uniqueModels = $derived.by(() => {
		const u = Array.isArray(usage) ? usage : [];
		const set = new Set<string>();
		u.forEach((e) => {
			const m = e.model;
			const s = m != null && String(m).trim() !== '' ? String(m) : '';
			set.add(s);
		});
		return Array.from(set).sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)));
	});

	// When usage data first loads, default to all features and models selected
	let filtersInitialized = $state(false);
	$effect(() => {
		const uf = uniqueFeatures;
		const um = uniqueModels;
		if (!filtersInitialized && uf.length > 0 && um.length > 0) {
			selectedFeatures = new Set(uf);
			selectedModels = new Set(um);
			filtersInitialized = true;
		}
	});

	let filteredUsage = $derived.by(() => {
		const list = Array.isArray(usage) ? [...usage] : [];
		return list.filter((e) => {
			const f = e.feature != null && String(e.feature).trim() !== '' ? String(e.feature) : '';
			const m = e.model != null && String(e.model).trim() !== '' ? String(e.model) : '';
			return selectedFeatures.has(f) && selectedModels.has(m);
		});
	});

	let sortedUsage = $derived.by(() => {
		const list = [...filteredUsage];
		list.sort((a, b) => {
			if (sortBy === 'timestamp') {
				const va = a.timestamp ?? 0;
				const vb = b.timestamp ?? 0;
				return sortOrder === 'desc' ? vb - va : va - vb;
			}
			if (sortBy === 'tokens') {
				const va = a.totalTokens ?? a.tokensUsed ?? 0;
				const vb = b.totalTokens ?? b.tokensUsed ?? 0;
				return sortOrder === 'desc' ? vb - va : va - vb;
			}
			let va: string | number = a[sortBy] ?? '';
			let vb: string | number = b[sortBy] ?? '';
			const sa = String(va).toLowerCase();
			const sb = String(vb).toLowerCase();
			const cmp = sa.localeCompare(sb);
			return sortOrder === 'desc' ? -cmp : cmp;
		});
		return list;
	});

	let totalPages = $derived(Math.max(1, Math.ceil(sortedUsage.length / PAGE_SIZE)));
	let paginatedUsage = $derived.by(() => {
		const start = (currentPage - 1) * PAGE_SIZE;
		return sortedUsage.slice(start, start + PAGE_SIZE);
	});

	function setSort(field: 'timestamp' | 'model' | 'feature' | 'tokens') {
		if (sortBy === field) sortOrder = sortOrder === 'desc' ? 'asc' : 'desc';
		else {
			sortBy = field;
			sortOrder = field === 'timestamp' || field === 'tokens' ? 'desc' : 'asc';
		}
		currentPage = 1;
	}

	function clearFilters() {
		selectedFeatures = new Set(uniqueFeatures);
		selectedModels = new Set(uniqueModels);
		currentPage = 1;
	}

	function toggleFeature(f: string) {
		const next = new Set(selectedFeatures);
		if (next.has(f)) next.delete(f);
		else next.add(f);
		selectedFeatures = next;
		currentPage = 1;
	}
	function toggleModel(m: string) {
		const next = new Set(selectedModels);
		if (next.has(m)) next.delete(m);
		else next.add(m);
		selectedModels = next;
		currentPage = 1;
	}
	function selectAllFeatures() {
		selectedFeatures = new Set(uniqueFeatures);
		currentPage = 1;
	}
	function deselectAllFeatures() {
		selectedFeatures = new Set();
		currentPage = 1;
	}
	function selectAllModels() {
		selectedModels = new Set(uniqueModels);
		currentPage = 1;
	}
	function deselectAllModels() {
		selectedModels = new Set();
		currentPage = 1;
	}

	// e.g. "March 1st" (1st of next month)
	let nextRefreshLabel = $derived.by(() => {
		const d = new Date();
		const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
		return next.toLocaleDateString('en-US', { month: 'long' }) + ' 1st';
	});

	async function loadAll() {
		loading = true;
		error = '';

		try {
			// Load balance
			const balanceResponse = await fetch(`/api/ai-credits/balance?guild=${data.serverId}`);
			if (!balanceResponse.ok) throw new Error('Failed to load balance');
			const balanceResult = await balanceResponse.json();
			balance = balanceResult.data;

			// Load usage history (last 30 days, up to 2000 events)
			const usageResponse = await fetch(`/api/ai-credits/usage?guild=${data.serverId}&start=${Date.now() - 30 * 24 * 60 * 60 * 1000}&end=${Date.now()}&limit=2000`);
			if (!usageResponse.ok) {
				const errorText = await usageResponse.text();
				console.error('[loadUsage] Failed to load usage:', usageResponse.status, errorText);
				// Don't fail completely if usage fails
			} else {
				const usageResult = await usageResponse.json();
				const raw = usageResult?.data;
				usage = Array.isArray(raw) ? raw : [];
				filtersInitialized = false; // re-init selected features/models when data reloads
			}

			// Load stats
			const statsResponse = await fetch(`/api/ai-credits/stats?guild=${data.serverId}`);
			if (!statsResponse.ok) throw new Error('Failed to load stats');
			const statsResult = await statsResponse.json();
			stats = statsResult.data;

			// Load credit packs
			const packsResponse = await fetch('/api/ai-credits/packs');
			if (!packsResponse.ok) {
				console.error('Failed to load credit packs');
				return;
			}
			const packsResult = await packsResponse.json();
			creditPacks = packsResult.data.filter((pack: any) => pack.type === 'one-time');
			subscriptionPlans = packsResult.data.filter((pack: any) => pack.type === 'subscription');

		} catch (err) {
			console.error('Error loading data:', err);
			error = err instanceof Error ? err.message : 'Failed to load data';
		} finally {
			loading = false;
		}
	}

	async function purchaseCredits(pack: { id: string; priceId: string }, isSubscription: boolean = false) {
		if (aiGloballyDisabled) {
			toast.info(aiDisabledReason);
			return;
		}

		purchasing = true;
		selectedPack = pack.id;

		try {
			const successUrl = `${window.location.origin}/u/${data.serverId}/ai/usage?success=true`;
			const cancelUrl = `${window.location.origin}/u/${data.serverId}/ai/usage?canceled=true`;

			const endpoint = isSubscription ? '/api/ai-credits/subscribe' : '/api/ai-credits/checkout';
			const response = await fetch(endpoint, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					guildId: data.serverId,
					priceId: pack.priceId,
					successUrl,
					cancelUrl
				})
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({}));
				throw new Error(errorData.error || 'Failed to create checkout session');
			}

			const result = await response.json();
			window.location.href = result.data?.url ?? result.url;

		} catch (e) {
			console.error('Purchase error:', e);
			error = e instanceof Error ? e.message : 'Failed to purchase credits';
			toast.error(error);
		} finally {
			purchasing = false;
			selectedPack = null;
		}
	}

	function applyUsageToBalance(creditsUsed: number) {
		if (creditsUsed <= 0 || balance == null) return;
		const free = (balance as any).freeTokensRemaining ?? 0;
		const paid = (balance as any).paidCredits ?? 0;
		const fromFree = Math.min(free, creditsUsed);
		const fromPaid = creditsUsed - fromFree;
		balance = {
			...(balance as object),
			freeTokensRemaining: Math.max(0, free - fromFree),
			paidCredits: Math.max(0, paid - fromPaid)
		};
	}

	onMount(() => {
		loadAll();

		// WebSocket: when a new AI usage event is pushed for this guild, prepend it and subtract credits from balance
		const serverId = data.serverId;
		const unsub = aiUsageNewEventStore.subscribe((v) => {
			if (!v || v.guildId !== serverId) return;
			const ev = v.event;
			if (ev && (ev.timestamp != null || ev.feature != null)) {
				usage = [ev, ...(Array.isArray(usage) ? usage : [])];
				const credits = typeof ev.creditsUsed === 'number' ? ev.creditsUsed : 0;
				if (credits > 0) applyUsageToBalance(credits);
			}
		});

		// Check for success/cancel query parameters
		const urlParams = new URLSearchParams(window.location.search);
		if (urlParams.get('success') === 'true') {
			toast.success('Credits purchased successfully!');
			loadAll(); // Refresh data
			// Clear query parameters
			goto(window.location.pathname, { replaceState: true });
		} else if (urlParams.get('canceled') === 'true') {
			toast.info('Purchase canceled');
			goto(window.location.pathname, { replaceState: true });
		}

		return () => {
			unsub();
		};
	});
</script>

<svelte:head>
	<title>AI Usage - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Tabs bind:value={activeTab} class="h-full min-h-0">
<Page>
	<PageToolbar>
		<TabsList class="h-8">
			<TabsTrigger value="usage" disabled={loading}>Usage History</TabsTrigger>
			<TabsTrigger value="purchase" disabled={aiGloballyDisabled || loading}>Purchase Credits</TabsTrigger>
			<TabsTrigger value="stats" disabled={loading}>Statistics</TabsTrigger>
		</TabsList>
		{#if activeTab === 'usage' && !loading && !error && Array.isArray(usage) && usage.length > 0}
			<div class="flex items-center gap-2">
				<Label class="whitespace-nowrap text-muted-foreground">Feature</Label>
				<Popover>
					<PopoverTrigger class="inline-flex h-8 w-[180px] items-center justify-between rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
						{#if selectedFeatures.size === uniqueFeatures.length}
							All features
						{:else if selectedFeatures.size === 0}
							None selected
						{:else}
							{selectedFeatures.size} of {uniqueFeatures.length} features
						{/if}
						<ChevronDown class="h-4 w-4 opacity-50" />
					</PopoverTrigger>
					<PopoverContent class="w-[220px] p-0" align="start">
						<div class="flex items-center justify-between border-b px-3 py-2">
							<span class="text-sm font-medium">Show only</span>
							<div class="flex gap-1">
								<Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllFeatures}>All</Button>
								<Button variant="ghost" size="sm" class="h-7 text-xs" onclick={deselectAllFeatures}>None</Button>
							</div>
						</div>
						<ScrollArea class="h-[240px] rounded-b-md border-t border-border/50">
							<div class="space-y-1 p-2">
								{#each uniqueFeatures as f}
									<label class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent">
										<Checkbox checked={selectedFeatures.has(f)} onCheckedChange={() => toggleFeature(f)} />
										<span>{f === '' ? '(none)' : f}</span>
									</label>
								{/each}
							</div>
						</ScrollArea>
					</PopoverContent>
				</Popover>
			</div>
			<div class="flex items-center gap-2">
				<Label class="whitespace-nowrap text-muted-foreground">Model</Label>
				<Popover>
					<PopoverTrigger class="inline-flex h-8 w-[200px] items-center justify-between rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
						{#if selectedModels.size === uniqueModels.length}
							All models
						{:else if selectedModels.size === 0}
							None selected
						{:else}
							{selectedModels.size} of {uniqueModels.length} models
						{/if}
						<ChevronDown class="h-4 w-4 opacity-50" />
					</PopoverTrigger>
					<PopoverContent class="w-[260px] p-0" align="start">
						<div class="flex items-center justify-between border-b px-3 py-2">
							<span class="text-sm font-medium">Show only</span>
							<div class="flex gap-1">
								<Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllModels}>All</Button>
								<Button variant="ghost" size="sm" class="h-7 text-xs" onclick={deselectAllModels}>None</Button>
							</div>
						</div>
						<ScrollArea class="h-[240px] rounded-b-md border-t border-border/50">
							<div class="space-y-1 p-2">
								{#each uniqueModels as m}
									<label class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent">
										<Checkbox checked={selectedModels.has(m)} onCheckedChange={() => toggleModel(m)} />
										<span>{m === '' ? '(none)' : m}</span>
									</label>
								{/each}
							</div>
						</ScrollArea>
					</PopoverContent>
				</Popover>
			</div>
			{#if selectedFeatures.size < uniqueFeatures.length || selectedModels.size < uniqueModels.length}
				<Button variant="ghost" size="sm" class="h-8" onclick={clearFilters}>Show all</Button>
			{/if}
		{/if}
		{#snippet actions()}
			{#if activeTab === 'usage' && !loading && Array.isArray(usage) && usage.length > 0}
				<span class="text-xs text-muted-foreground tabular-nums">
					Showing {sortedUsage.length} of {usage.length} event{usage.length === 1 ? '' : 's'} (last 30 days)
				</span>
			{/if}
		{/snippet}
	</PageToolbar>

	<PageBody width="full" flush>
		{#if loading}
			<PageState variant="loading" skeleton="table" />
		{:else if error}
			<PageState variant="error" title="Failed to load usage" message={error} onRetry={loadAll} />
		{:else}
			<div class="relative">
				{#if aiGloballyDisabled}
					<AiDisabledOverlay reason={aiDisabledReason} guildId={data.serverId} />
				{/if}

				<div class={aiGloballyDisabled ? 'opacity-45' : ''}>
					<!-- Balance Overview -->
					<div class="p-4 pb-0 md:p-6 md:pb-0">
						<StatStrip>
							<Stat label="Free Credits" value={formatNumber(balance?.freeTokensRemaining ?? 0)} delta="Refreshes {nextRefreshLabel}" />
							<Stat label="Paid Credits" value={formatNumber(balance?.paidCredits || 0)} delta="Purchased tokens" />
							<Stat label="Total Available" value={formatNumber((balance?.freeTokensRemaining ?? 0) + (balance?.paidCredits ?? 0))} />
							<Stat label="Credits used" value={formatCredits(stats?.totalCredits ?? 0)} delta="Total credits used" />
						</StatStrip>
					</div>

					<TabsContent value="purchase" class="mt-0 space-y-6 p-4 md:p-6">
						<Panel title="One-time Purchases" bodyClass="space-y-4 p-4">
							<p class="text-xs text-muted-foreground">Buy credits for immediate use</p>
							<div class="grid gap-4 md:grid-cols-3">
								{#each creditPacks as pack}
									<div class="rounded-lg border border-border p-4">
										<p class="text-sm font-medium">{pack.name}</p>
										<p class="text-xs text-muted-foreground tabular-nums">{formatNumber(pack.tokens)} tokens</p>
										<div class="my-4 font-serif text-2xl tabular-nums">${pack.price}</div>
										<Button
											class="w-full"
											onclick={() => purchaseCredits(pack, false)}
											disabled={aiGloballyDisabled || (purchasing && selectedPack === pack.id)}
										>
											{#if purchasing && selectedPack === pack.id}
												<div class="mr-2 h-4 w-4 animate-spin rounded-full border-b-2 border-current"></div>
											{:else}
												<CreditCard class="mr-2 h-4 w-4" />
											{/if}
											Purchase
										</Button>
									</div>
								{/each}
							</div>
						</Panel>

						{#if subscriptionPlans.length > 0}
							<Panel title="Monthly Subscriptions" bodyClass="space-y-4 p-4">
								<p class="text-xs text-muted-foreground">Recurring credits with 10% discount</p>
								<div class="grid gap-4 md:grid-cols-3">
									{#each subscriptionPlans as plan}
										<div class="rounded-lg border border-border p-4">
											<p class="text-sm font-medium">{plan.name}</p>
											<p class="text-xs text-muted-foreground tabular-nums">{formatNumber(plan.tokens)} tokens/month</p>
											<div class="my-4 font-serif text-2xl tabular-nums">${plan.price}/mo</div>
											<Button
												class="w-full"
												onclick={() => purchaseCredits(plan, true)}
												disabled={aiGloballyDisabled || (purchasing && selectedPack === plan.id)}
											>
												{#if purchasing && selectedPack === plan.id}
													<div class="mr-2 h-4 w-4 animate-spin rounded-full border-b-2 border-current"></div>
												{:else}
													<Package class="mr-2 h-4 w-4" />
												{/if}
												Subscribe
											</Button>
										</div>
									{/each}
								</div>
							</Panel>
						{/if}
					</TabsContent>

					<TabsContent value="usage" class="mt-4">
						{#if !Array.isArray(usage) || usage.length === 0}
							<PageState variant="empty" title="No usage history yet" message="AI usage from the last 30 days will appear here." />
						{:else}
							<div class="border-t border-border [&>div]:overflow-visible">
								<Table.Root>
									<Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
										<Table.Row>
											<Table.Head class="pl-4">
												<button
													type="button"
													class="inline-flex items-center gap-1 hover:underline"
													onclick={() => setSort('timestamp')}
												>
													Date / Time
													{#if sortBy === 'timestamp'}
														{#if sortOrder === 'desc'}<ArrowDown class="h-3 w-3" />{:else}<ArrowUp class="h-3 w-3" />{/if}
													{:else}
														<ArrowUpDown class="h-3 w-3 opacity-50" />
													{/if}
												</button>
											</Table.Head>
											<Table.Head>
												<button
													type="button"
													class="inline-flex items-center gap-1 hover:underline"
													onclick={() => setSort('feature')}
												>
													Feature
													{#if sortBy === 'feature'}
														{#if sortOrder === 'desc'}<ArrowDown class="h-3 w-3" />{:else}<ArrowUp class="h-3 w-3" />{/if}
													{:else}
														<ArrowUpDown class="h-3 w-3 opacity-50" />
													{/if}
												</button>
											</Table.Head>
											<Table.Head>
												<button
													type="button"
													class="inline-flex items-center gap-1 hover:underline"
													onclick={() => setSort('model')}
												>
													Model
													{#if sortBy === 'model'}
														{#if sortOrder === 'desc'}<ArrowDown class="h-3 w-3" />{:else}<ArrowUp class="h-3 w-3" />{/if}
													{:else}
														<ArrowUpDown class="h-3 w-3 opacity-50" />
													{/if}
												</button>
											</Table.Head>
											<Table.Head class="text-right">
												<button
													type="button"
													class="ml-auto inline-flex items-center gap-1 hover:underline"
													onclick={() => setSort('tokens')}
												>
													Tokens
													{#if sortBy === 'tokens'}
														{#if sortOrder === 'desc'}<ArrowDown class="h-3 w-3" />{:else}<ArrowUp class="h-3 w-3" />{/if}
													{:else}
														<ArrowUpDown class="h-3 w-3 opacity-50" />
													{/if}
												</button>
											</Table.Head>
											<Table.Head class="pr-4 text-right">Credits</Table.Head>
										</Table.Row>
									</Table.Header>
									<Table.Body>
										{#each paginatedUsage as event (event.timestamp ?? event.feature ?? event.model)}
											<Table.Row class="hover:bg-muted/50">
												<Table.Cell class="whitespace-nowrap pl-4 tabular-nums text-muted-foreground">{formatUsageDateTime(event.timestamp)}</Table.Cell>
												<Table.Cell><Badge variant="muted">{event.feature || '—'}</Badge></Table.Cell>
												<Table.Cell class="font-medium">{event.model || '—'}</Table.Cell>
												<Table.Cell class="text-right tabular-nums">{formatNumber(event.totalTokens ?? event.tokensUsed ?? 0)}</Table.Cell>
												<Table.Cell class="pr-4 text-right tabular-nums">{formatCredits(event.creditsUsed ?? 0)}</Table.Cell>
											</Table.Row>
										{/each}
									</Table.Body>
								</Table.Root>
							</div>
							{#if totalPages > 1}
								<div class="flex flex-wrap items-center justify-between gap-4 border-t border-border px-4 py-2.5">
									<p class="text-sm text-muted-foreground tabular-nums">
										Page {currentPage} of {totalPages} • {sortedUsage.length} event{sortedUsage.length === 1 ? '' : 's'}
									</p>
									<div class="flex items-center gap-2">
										<Button
											variant="outline"
											size="sm"
											disabled={currentPage <= 1}
											onclick={() => (currentPage = Math.max(1, currentPage - 1))}
										>
											<ChevronLeft class="h-4 w-4" />
											Prev
										</Button>
										<Button
											variant="outline"
											size="sm"
											disabled={currentPage >= totalPages}
											onclick={() => (currentPage = Math.min(totalPages, currentPage + 1))}
										>
											Next
											<ChevronRight class="h-4 w-4" />
										</Button>
									</div>
								</div>
							{/if}
						{/if}
					</TabsContent>

					<TabsContent value="stats" class="mt-0 space-y-6 p-4 md:p-6">
						{#if stats && stats.requestsByModel && Object.keys(stats.requestsByModel).length > 0}
							<Panel title="Usage by Model" bodyClass="space-y-3 p-4">
								<p class="text-xs text-muted-foreground tabular-nums">
									Credit usage breakdown per model · {Object.keys(stats.requestsByModel).length} different models used
								</p>
								{#each Object.entries(stats.requestsByModel) as [model, count] (model)}
									{@const tokens = stats.tokensByModel?.[model] ?? 0}
									{@const credits = stats.creditsByModel?.[model] ?? 0}
									{@const multiplier = stats.multipliersByModel?.[model] ?? 1.0}
									<div class="space-y-2 rounded-lg border p-3">
										<div class="flex items-center justify-between">
											<span class="font-medium">{model}</span>
											<Badge variant="outline">{multiplier}x multiplier</Badge>
										</div>
										<div class="grid grid-cols-3 gap-2 text-sm tabular-nums">
											<div>
												<div class="text-muted-foreground">Requests</div>
												<div class="font-medium">{count}</div>
											</div>
											<div>
												<div class="text-muted-foreground">Tokens</div>
												<div class="font-medium">{formatNumber(tokens)}</div>
											</div>
											<div>
												<div class="text-muted-foreground">Credits</div>
												<div class="font-medium">{formatCredits(credits)}</div>
											</div>
										</div>
									</div>
								{/each}
							</Panel>
						{:else}
							<PageState variant="empty" title="No usage data available yet" />
						{/if}
					</TabsContent>
				</div>
			</div>
		{/if}
	</PageBody>
</Page>
</Tabs>