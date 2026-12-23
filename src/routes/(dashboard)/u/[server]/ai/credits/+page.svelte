<script lang="ts">
	import { onMount } from 'svelte';
	import { Page, PageToolbar, PageBody, PageState, Panel, Stat, StatStrip } from '$lib/components/page';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import { Tabs, TabsContent, TabsList, TabsTrigger } from '$lib/components/ui/tabs';
	import { CreditCard, Package } from 'lucide-svelte';
	import type { PageData } from './$types';
	import { page } from '$app/stores';
	import { toast } from '$lib/toast/toast.svelte';
	import { goto } from '$app/navigation';
	import AiDisabledOverlay from '$lib/components/ai/AiDisabledOverlay.svelte';

	let { data }: { data: PageData } = $props();

	const serverId = $derived((data.server as any)?.object_id || data.serverId);
	const aiGloballyDisabled = $derived(data.aiGloballyDisabled === true);
	const aiDisabledReason = $derived(data.aiDisabledReason || 'CoolBot is no longer being actively developed or maintained. AI features have been disabled globally to reduce ongoing costs.');

	// Credit balance state
	let balance = $state<any>(null);
	let usage = $state<any[]>([]);
	let stats = $state<any>(null);
	let loading = $state(true);
	let loadingUsage = $state(false);
	let error = $state<string | null>(null);

	// Purchase state
	let activeTab = $state('purchase');
	let purchasing = $state(false);
	let selectedPack = $state<string | null>(null);

	// Credit packs - loaded from API
	let creditPacks = $state<any[]>([]);
	let subscriptionPlans = $state<any[]>([]);
	let packsLoading = $state(true);

	async function loadPacks() {
		try {
			const response = await fetch('/api/ai-credits/packs');
			if (!response.ok) {
				console.error('Failed to load credit packs');
				return;
			}
			const result = await response.json();
			const allPacks = result.data || [];
			creditPacks = allPacks.filter((p: any) => p.type === 'one-time');
			subscriptionPlans = allPacks.filter((p: any) => p.type === 'subscription');
		} catch (e) {
			console.error('Failed to load credit packs:', e);
		} finally {
			packsLoading = false;
		}
	}

	async function loadBalance() {
		try {
			const response = await fetch(`/api/ai-credits/balance?guild=${serverId}`);
			if (!response.ok) throw new Error('Failed to load balance');
			const result = await response.json();
			balance = result.data;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to load balance';
		}
	}

	async function loadUsage() {
		try {
			loadingUsage = true;
			const endTime = Date.now();
			const startTime = endTime - (30 * 24 * 60 * 60 * 1000); // Last 30 days
			const response = await fetch(`/api/ai-credits/usage?guild=${serverId}&start=${startTime}&end=${endTime}&limit=100`);
			if (!response.ok) {
				const errorText = await response.text();
				console.error('[loadUsage] Failed to load usage:', response.status, errorText);
				usage = [];
				return;
			}
			const result = await response.json();
			// Handle different response structures
			let data = null;
			if (result.success && result.data !== undefined) {
				data = result.data;
			} else if (result.data !== undefined) {
				data = result.data;
			} else if (Array.isArray(result)) {
				data = result;
			} else {
				console.warn('[loadUsage] Unexpected response format:', result);
				data = [];
			}
			// Ensure usage is always an array
			usage = Array.isArray(data) ? data : [];
		} catch (e) {
			console.error('Failed to load usage:', e);
			usage = []; // Ensure it's always an array even on error
		} finally {
			loadingUsage = false;
		}
	}

	async function loadStats() {
		try {
			const response = await fetch(`/api/ai-credits/stats?guild=${serverId}`);
			if (!response.ok) throw new Error('Failed to load stats');
			const result = await response.json();
			stats = result.data;
		} catch (e) {
			console.error('Failed to load stats:', e);
		}
	}

	async function purchaseCredits(packId: string, isSubscription: boolean = false) {
		if (aiGloballyDisabled) {
			toast.info(aiDisabledReason);
			return;
		}

		purchasing = true;
		selectedPack = packId;
		
		try {
			const pack = isSubscription 
				? subscriptionPlans.find(p => p.id === packId)
				: creditPacks.find(p => p.id === packId);
			
			if (!pack) {
				throw new Error('Invalid pack selected');
			}

			const successUrl = `${window.location.origin}/u/${serverId}/ai/credits?success=true`;
			const cancelUrl = `${window.location.origin}/u/${serverId}/ai/credits?canceled=true`;

			const endpoint = isSubscription ? '/api/ai-credits/subscribe' : '/api/ai-credits/checkout';
			const response = await fetch(endpoint, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					guildId: serverId,
					priceId: pack.priceId,
					successUrl,
					cancelUrl
				})
			});

			if (!response.ok) {
				const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
				throw new Error(errorData.error || 'Failed to create checkout session');
			}

			const result = await response.json();
			if (result.data?.url) {
				window.location.href = result.data.url;
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to purchase credits';
			toast.error(error);
		} finally {
			purchasing = false;
			selectedPack = null;
		}
	}

	async function loadAll() {
		loading = true;
		error = null;
		await Promise.all([loadBalance(), loadUsage(), loadStats()]);
		loading = false;
	}

	onMount(() => {
		loadAll();
		loadPacks();

		// Check for success/cancel from Stripe redirect
		const urlParams = new URLSearchParams(window.location.search);
		if (urlParams.get('success') === 'true') {
			setTimeout(() => {
				loadAll();
				toast.success('Credits purchased successfully!');
				// Clear query parameters
				goto(window.location.pathname, { replaceState: true });
			}, 1000);
		} else if (urlParams.get('canceled') === 'true') {
			toast.warning('Purchase was canceled.');
			// Clear query parameters
			goto(window.location.pathname, { replaceState: true });
		}
	});

	function formatNumber(num: number): string {
		if (num >= 1000000) {
			return (num / 1000000).toFixed(2) + 'M';
		} else if (num >= 1000) {
			return (num / 1000).toFixed(2) + 'K';
		}
		return num.toString();
	}

	function formatDate(timestamp: number): string {
		return new Date(timestamp).toLocaleDateString();
	}

	function getPackDiscount(pack: any): string | null {
		if (pack.type === 'subscription') {
			// Find matching one-time pack
			const matchingOneTime = creditPacks.find(p => p.tokens === pack.tokens);
			if (matchingOneTime) {
				const discount = ((matchingOneTime.price - pack.price) / matchingOneTime.price) * 100;
				return `${discount.toFixed(0)}% off`;
			}
		}
		return null;
	}

	function getPackValueTier(pack: any): string {
		const per1M = pack.price / (pack.tokens / 1000000);
		if (per1M <= 1.0) return 'Best Value';
		if (per1M <= 1.25) return 'Great Value';
		if (per1M <= 1.6) return 'Good Value';
		if (per1M <= 2.0) return 'Standard';
		return 'Entry';
	}
</script>

<Tabs bind:value={activeTab} class="h-full min-h-0">
<Page>
	<PageToolbar>
		<TabsList class="h-8">
			<TabsTrigger value="purchase" disabled={aiGloballyDisabled || loading}>Purchase Credits</TabsTrigger>
			<TabsTrigger value="usage" disabled={loading}>Usage History</TabsTrigger>
			<TabsTrigger value="stats" disabled={loading}>Statistics</TabsTrigger>
		</TabsList>
	</PageToolbar>

	<PageBody width="wide">
		{#if loading}
			<PageState variant="loading" skeleton="cards" />
		{:else if error}
			<PageState variant="error" title="Failed to load credits" message={error} onRetry={loadAll} />
		{:else}
			<div class="relative space-y-6">
				{#if aiGloballyDisabled}
					<AiDisabledOverlay reason={aiDisabledReason} guildId={data.serverId} />
				{/if}

				<div class="space-y-6 {aiGloballyDisabled ? 'opacity-45' : ''}">
					<!-- Balance Overview -->
					<StatStrip>
						<Stat label="Free Tokens" value={formatNumber(balance?.freeTokensRemaining || 0)} />
						<Stat label="Paid Credits" value={formatNumber(balance?.paidCredits || 0)} delta="Purchased tokens" />
						<Stat label="Total Available" value={formatNumber(balance?.totalAvailable || 0)}>
							{#if balance?.totalAvailable && balance.totalAvailable < 10000}
								<p class="mt-0.5 text-xs text-danger">Low balance</p>
							{:else}
								<p class="mt-0.5 text-xs text-muted-foreground">Ready to use</p>
							{/if}
						</Stat>
						<Stat label="Monthly free allocation" value={formatNumber(250000)} />
					</StatStrip>

					<TabsContent value="purchase" class="mt-0 space-y-6">
						<!-- Credit Packs -->
						<Panel title="Credit Packs" bodyClass="space-y-4 p-4">
							<p class="text-xs text-muted-foreground">One-time purchases of AI credits</p>
							<div class="grid gap-4 md:grid-cols-3">
								{#each creditPacks as pack}
									<div class="relative rounded-lg border border-border p-4">
										<p class="text-sm font-medium tabular-nums">{formatNumber(pack.tokens)} tokens</p>
										<p class="text-xs text-muted-foreground">{getPackValueTier(pack)}</p>
										<div class="my-4 font-serif text-3xl tabular-nums">${pack.price}</div>
										<Button
											class="w-full"
											onclick={() => purchaseCredits(pack.id, false)}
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

						<!-- Subscriptions -->
						<Panel title="Monthly Subscriptions" bodyClass="space-y-4 p-4">
							<p class="text-xs text-muted-foreground">Recurring monthly credit allocations</p>
							<div class="grid gap-4 md:grid-cols-3">
								{#each subscriptionPlans as plan}
									{@const discount = getPackDiscount(plan)}
									<div class="relative rounded-lg border border-border p-4">
										<p class="text-sm font-medium tabular-nums">{formatNumber(plan.tokens)} tokens/month</p>
										<p class="text-xs text-muted-foreground">
											{#if discount}
												<span class="font-medium text-primary">{discount}</span> vs one-time
											{:else}
												Monthly subscription
											{/if}
										</p>
										<div class="my-4 font-serif text-3xl tabular-nums">${plan.price}<span class="font-sans text-sm font-normal text-muted-foreground">/mo</span></div>
										<Button
											class="w-full"
											variant="outline"
											onclick={() => purchaseCredits(plan.id, true)}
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
					</TabsContent>

					<TabsContent value="usage" class="mt-0 space-y-6">
						<Panel title="Recent Usage" bodyClass="space-y-3 p-4">
							<p class="text-xs text-muted-foreground">Last 30 days of AI usage</p>
							{#if loadingUsage}
								<p class="py-8 text-center text-muted-foreground">Loading usage history...</p>
							{:else if !Array.isArray(usage) || usage.length === 0}
								<p class="py-8 text-center text-muted-foreground">No usage recorded yet</p>
							{:else}
								<div class="space-y-2">
									{#each (Array.isArray(usage) ? usage : []).slice(0, 50) as event}
										<div class="flex items-center justify-between rounded-lg border p-3">
											<div class="flex-1">
												<div class="font-medium">{event.feature || 'unknown'} - {event.model || 'unknown'}</div>
												<div class="text-sm text-muted-foreground tabular-nums">
													{formatDate(event.timestamp)} • {formatNumber(event.totalTokens || 0)} tokens
													{#if event.costMultiplier}
														• {event.costMultiplier}x multiplier
													{/if}
												</div>
											</div>
											<div class="text-right tabular-nums">
												<div class="font-medium text-primary">
													{formatNumber(event.creditsUsed || 0)} credits
												</div>
												<div class="text-sm text-muted-foreground">
													${(event.finalCost || 0).toFixed(4)}
												</div>
											</div>
										</div>
									{/each}
								</div>
							{/if}
						</Panel>
					</TabsContent>

					<TabsContent value="stats" class="mt-0 space-y-6">
						{#if stats}
							<div class="grid gap-4 md:grid-cols-2">
								<Panel title="Usage Summary" bodyClass="space-y-4 p-4">
									<div>
										<div class="text-sm text-muted-foreground">Total Requests</div>
										<div class="font-serif text-2xl tabular-nums">{stats.totalRequests || 0}</div>
									</div>
									<div>
										<div class="text-sm text-muted-foreground">Total Tokens Used</div>
										<div class="font-serif text-2xl tabular-nums">{formatNumber(stats.totalTokens || 0)}</div>
									</div>
									<div>
										<div class="text-sm text-muted-foreground">Total Credits Used</div>
										<div class="font-serif text-2xl tabular-nums">{formatNumber(stats.totalCredits || 0)}</div>
									</div>
								</Panel>

								<Panel title="Usage by Model" bodyClass="space-y-3 p-4">
									<p class="text-xs text-muted-foreground">Token usage and multipliers per model</p>
									{#if stats.requestsByModel && Object.keys(stats.requestsByModel).length > 0}
										<div class="space-y-3">
											{#each Object.entries(stats.requestsByModel) as [model, count]}
												{@const tokens = stats.tokensByModel?.[model] || 0}
												{@const credits = stats.creditsByModel?.[model] || 0}
												{@const multiplier = stats.multipliersByModel?.[model] || 1.0}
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
															<div class="font-medium">{formatNumber(credits)}</div>
														</div>
													</div>
												</div>
											{/each}
										</div>
									{:else}
										<p class="py-4 text-center text-muted-foreground">No model usage data</p>
									{/if}
								</Panel>
							</div>
						{:else}
							<p class="py-8 text-center text-muted-foreground">No statistics available</p>
						{/if}
					</TabsContent>
				</div>
			</div>
		{/if}
	</PageBody>
</Page>
</Tabs>