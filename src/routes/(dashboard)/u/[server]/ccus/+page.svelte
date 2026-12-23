<script lang="ts">
	import {
		ArrowDown,
		ArrowRight,
		ArrowUp,
		ArrowUpDown,
		ImageIcon,
		LayoutGrid,
		List,
		Search
	} from 'lucide-svelte';
	import { CCU_IMAGE_BY_TO_SHIP, purchaseTotalUsd } from '$lib/ccus/ccuExtras';
	import type { CcuCommunityListing } from '$lib/ccus/ccuTypes';
	import { Page, PageToolbar, PageBody, PageState } from '$lib/components/page';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import * as Table from '$lib/components/ui/table';
	import * as Dialog from '$lib/components/ui/dialog';
	import '$lib/styles/ccu-browse.css';

	let { data } = $props<{ data: { serverId: string } }>();

	type DisplayRow = CcuCommunityListing & { displayImage: string | null };

	let rows = $state<DisplayRow[]>([]);
	let loading = $state(true);
	let error = $state('');
	let purchaseDialog = $state<HTMLDialogElement | undefined>(undefined);
	let copiedMessage = $state('');
	let copySucceeded = $state(true);
	let activeListing = $state<DisplayRow | null>(null);
	let q = $state('');
	type ViewMode = 'grid' | 'list';
	type SortKey =
		| 'route'
		| 'from'
		| 'to'
		| 'pledge'
		| 'saving'
		| 'purchase'
		| 'fromMsrp'
		| 'toMsrp'
		| 'insurance';
	let viewMode = $state<ViewMode>('grid');
	let sortKey = $state<SortKey>('to');
	let sortDir = $state<'asc' | 'desc'>('asc');

	const activeSellerLabel = $derived(activeListing ? sellerLabel(activeListing) : '');
	const discordProfileUrl = $derived.by(() => {
		const userId = activeListing?.seller?.discordUserId?.trim();
		return userId ? `https://discord.com/users/${userId}` : null;
	});

	function withDisplayImages(listings: CcuCommunityListing[]): DisplayRow[] {
		return listings.map((row) => ({
			...row,
			displayImage: row.toImageUrl ?? CCU_IMAGE_BY_TO_SHIP[row.to] ?? null
		}));
	}

	function finalPurchase(row: CcuCommunityListing): number {
		if (typeof row.purchaseUsd === 'number' && Number.isFinite(row.purchaseUsd)) {
			return row.purchaseUsd;
		}
		return purchaseTotalUsd(row.pledge, row.saving);
	}

	function fmtMoney(n: number) {
		return new Intl.NumberFormat('en-US', {
			style: 'currency',
			currency: 'USD',
			minimumFractionDigits: 0,
			maximumFractionDigits: 2
		}).format(n);
	}

	function fmtSignedMoney(n: number) {
		return new Intl.NumberFormat('en-US', {
			style: 'currency',
			currency: 'USD',
			minimumFractionDigits: 0,
			maximumFractionDigits: 2,
			signDisplay: 'exceptZero'
		}).format(n);
	}

	function fmtInsurance(ins: string | null): string {
		const t = ins?.trim();
		return t ? t : '-';
	}

	function sellerLabel(row: CcuCommunityListing): string {
		return row.seller.displayName?.trim() || row.seller.userId;
	}

	const filteredRows = $derived.by(() => {
		const needle = q.trim().toLowerCase();
		const parts = needle.split(/\s+/).filter(Boolean);
		if (parts.length === 0) return rows;
		return rows.filter((row) => {
			const fin = finalPurchase(row);
			const sn = sellerLabel(row);
			const hay = [
				row.title,
				row.from,
				row.to,
				row.insurance,
				row.id,
				row.listingId,
				sn,
				row.seller.userId,
				fmtMoney(row.pledge),
				fmtMoney(row.saving),
				fmtMoney(fin)
			]
				.filter((x) => x != null && String(x).length > 0)
				.join(' ')
				.toLowerCase();
			return parts.every((p) => hay.includes(p));
		});
	});

	function sortCompare(a: DisplayRow, b: DisplayRow): number {
		const mul = sortDir === 'asc' ? 1 : -1;
		const routeA = `${a.from}->${a.to}`;
		const routeB = `${b.from}->${b.to}`;
		switch (sortKey) {
			case 'route':
				return mul * routeA.localeCompare(routeB, undefined, { sensitivity: 'base' });
			case 'from':
				return mul * a.from.localeCompare(b.from, undefined, { sensitivity: 'base' });
			case 'to':
				return mul * a.to.localeCompare(b.to, undefined, { sensitivity: 'base' });
			case 'pledge':
				return mul * (a.pledge - b.pledge);
			case 'saving':
				return mul * (a.saving - b.saving);
			case 'purchase':
				return mul * (finalPurchase(a) - finalPurchase(b));
			case 'fromMsrp':
				return mul * (a.fromMsrp - b.fromMsrp);
			case 'toMsrp':
				return mul * (a.toMsrp - b.toMsrp);
			case 'insurance':
				return mul * fmtInsurance(a.insurance).localeCompare(fmtInsurance(b.insurance), undefined, {
					sensitivity: 'base'
				});
			default:
				return 0;
		}
	}

	const sortedFilteredRows = $derived.by(() => {
		const list = [...filteredRows];
		list.sort(sortCompare);
		return list;
	});

	function toggleSort(key: SortKey) {
		if (sortKey === key) {
			sortDir = sortDir === 'asc' ? 'desc' : 'asc';
		} else {
			sortKey = key;
			sortDir = 'asc';
		}
	}

	function sortIndicator(key: SortKey): 'asc' | 'desc' | null {
		return sortKey === key ? sortDir : null;
	}

	function hueFrom(str: string) {
		let h = 0;
		for (let i = 0; i < str.length; i++) h = (h + str.charCodeAt(i) * 17) % 360;
		return h;
	}

	function buildDmMessage(r: DisplayRow): string {
		const price = fmtMoney(finalPurchase(r));
		const ref = r.listingId?.trim() || r.id?.trim() || '';
		const refLine = ref ? `\nListing: \`${ref}\`` : '';
		return `Hi, I'm interested in your CCU: ${r.from} to ${r.to} for ${price}.${refLine}`;
	}

	async function onListingActivate(r: DisplayRow) {
		activeListing = r;
		const msg = buildDmMessage(r);
		copiedMessage = msg;
		copySucceeded = true;
		purchaseDialog?.showModal();
		try {
			await navigator.clipboard.writeText(msg);
		} catch {
			copySucceeded = false;
		}
	}

	function closePurchaseDialog() {
		purchaseDialog?.close();
		activeListing = null;
	}

	function onListRowKeydown(e: KeyboardEvent, r: DisplayRow) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			void onListingActivate(r);
		}
	}

	async function loadServerListings() {
		loading = true;
		error = '';
		try {
			const params = new URLSearchParams({ scope: 'servers', includeOfficial: '0', serverId: data.serverId });
			const response = await fetch(`/api/ccus/community?${params.toString()}`);
			const payload = await response.json();
			if (!response.ok) {
				throw new Error(payload?.error || 'Failed to load server CCUs.');
			}
			rows = withDisplayImages((payload?.listings ?? []) as CcuCommunityListing[]);
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to load server CCUs.';
			rows = [];
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void data.serverId;
		q = '';
		viewMode = 'grid';
		sortKey = 'to';
		sortDir = 'asc';
		void loadServerListings();
	});
</script>

<svelte:head>
	<title>Server CCUs</title>
</svelte:head>

<Page>
	<PageToolbar>
		<div class="relative w-64">
			<Search class="text-muted-foreground pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2" />
			<Input
				id="server-ccu-q"
				type="search"
				placeholder="Ships, prices, IDs..."
				aria-label="Search listings"
				bind:value={q}
				class="h-8 pl-8"
				autocomplete="off"
				disabled={loading}
			/>
		</div>
		{#if q.trim() && !loading}
			<span class="text-muted-foreground text-xs tabular-nums" aria-live="polite">
				{filteredRows.length} of {rows.length}
			</span>
		{/if}
		<select
			id="server-ccu-sort"
			aria-label="Sort"
			class="border-input bg-background ring-offset-background focus-visible:ring-ring flex h-8 rounded-md border px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
			bind:value={sortKey}
			disabled={loading}
		>
			<option value="to">To ship</option>
			<option value="from">From ship</option>
			<option value="route">Route (A-Z)</option>
			<option value="pledge">Pledge</option>
			<option value="saving">Saving</option>
			<option value="purchase">Purchase</option>
			<option value="fromMsrp">From MSRP</option>
			<option value="toMsrp">To MSRP</option>
			<option value="insurance">Insurance</option>
		</select>
		<Button
			type="button"
			variant="outline"
			size="icon"
			class="size-8"
			disabled={loading}
			onclick={() => (sortDir = sortDir === 'asc' ? 'desc' : 'asc')}
			aria-label={sortDir === 'asc' ? 'Sort descending' : 'Sort ascending'}
		>
			{#if sortDir === 'asc'}
				<ArrowUp class="size-4" />
			{:else}
				<ArrowDown class="size-4" />
			{/if}
		</Button>
		{#snippet actions()}
			<Button
				type="button"
				variant={viewMode === 'grid' ? 'default' : 'outline'}
				size="sm"
				class="h-8"
				onclick={() => (viewMode = 'grid')}
			>
				<LayoutGrid class="mr-1 size-4" />
				Cards
			</Button>
			<Button
				type="button"
				variant={viewMode === 'list' ? 'default' : 'outline'}
				size="sm"
				class="h-8"
				onclick={() => (viewMode = 'list')}
			>
				<List class="mr-1 size-4" />
				List
			</Button>
		{/snippet}
	</PageToolbar>

	<PageBody width="full" flush>
		{#if loading}
			<PageState variant="loading" skeleton={viewMode === 'list' ? 'table' : 'cards'} />
		{:else if error}
			<PageState variant="error" title="Failed to load listings" message={error} onRetry={loadServerListings} />
		{:else if rows.length === 0}
			<PageState variant="empty" title="No listings" message="No published listings for this server yet." />
		{:else if filteredRows.length === 0}
			<PageState variant="empty" title="No matching listings" message="No listings match your search.">
				<Button variant="outline" size="sm" onclick={() => (q = '')}>Clear search</Button>
			</PageState>
		{:else if viewMode === 'list'}
			<div class="[&>div]:overflow-visible">
				<Table.Root>
					<Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
						<Table.Row>
							<Table.Head class="w-16">Image</Table.Head>
							<Table.Head>
								<button type="button" class="hover:bg-muted/50 inline-flex items-center gap-1" onclick={() => toggleSort('route')}>
									Route
									{#if sortIndicator('route')}
										{#if sortDir === 'asc'}
											<ArrowUp class="size-3" />
										{:else}
											<ArrowDown class="size-3" />
										{/if}
									{:else}
										<ArrowUpDown class="text-muted-foreground size-3" />
									{/if}
								</button>
							</Table.Head>
							<Table.Head class="hidden md:table-cell text-right">
								<button type="button" class="hover:bg-muted/50 inline-flex items-center gap-1" onclick={() => toggleSort('pledge')}>
									Pledge
									{#if sortIndicator('pledge')}
										{#if sortDir === 'asc'}
											<ArrowUp class="size-3" />
										{:else}
											<ArrowDown class="size-3" />
										{/if}
									{:else}
										<ArrowUpDown class="text-muted-foreground size-3" />
									{/if}
								</button>
							</Table.Head>
							<Table.Head class="text-right">
								<button type="button" class="hover:bg-muted/50 inline-flex items-center gap-1" onclick={() => toggleSort('saving')}>
									Saving
									{#if sortIndicator('saving')}
										{#if sortDir === 'asc'}
											<ArrowUp class="size-3" />
										{:else}
											<ArrowDown class="size-3" />
										{/if}
									{:else}
										<ArrowUpDown class="text-muted-foreground size-3" />
									{/if}
								</button>
							</Table.Head>
							<Table.Head class="text-right">
								<button type="button" class="hover:bg-muted/50 inline-flex items-center gap-1" onclick={() => toggleSort('purchase')}>
									Purchase
									{#if sortIndicator('purchase')}
										{#if sortDir === 'asc'}
											<ArrowUp class="size-3" />
										{:else}
											<ArrowDown class="size-3" />
										{/if}
									{:else}
										<ArrowUpDown class="text-muted-foreground size-3" />
									{/if}
								</button>
							</Table.Head>
							<Table.Head class="hidden lg:table-cell text-right">From MSRP</Table.Head>
							<Table.Head class="hidden lg:table-cell text-right">To MSRP</Table.Head>
							<Table.Head class="hidden sm:table-cell text-right">Ins</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each sortedFilteredRows as row (row.listingId)}
							{@const h = hueFrom(row.to)}
							{@const fin = finalPurchase(row)}
							<Table.Row
								class="cursor-pointer hover:bg-muted/50"
								tabindex={0}
								role="button"
								aria-label="Copy DM message for {row.from} to {row.to}, {fmtMoney(fin)}"
								onclick={() => void onListingActivate(row)}
								onkeydown={(e) => onListRowKeydown(e, row)}
							>
								<Table.Cell>
									<div
										class="ccu-list-thumb"
										style="--grad: linear-gradient(145deg, hsl({h} 44% 22%), hsl({h} 32% 13%)); --ph: hsl({h} 26% 58%);"
									>
										{#if row.displayImage}
											<img src={row.displayImage} alt="" role="presentation" loading="lazy" />
										{:else}
											<div class="ccu-list-thumb-ph"><ImageIcon class="size-4 opacity-50" /></div>
										{/if}
									</div>
								</Table.Cell>
								<Table.Cell>
									<div class="flex min-w-0 flex-wrap items-center gap-1 text-sm">
										<span>{row.from}</span>
										<ArrowRight class="text-muted-foreground size-3.5 shrink-0" />
										<span class="font-medium">{row.to}</span>
									</div>
									<p class="text-muted-foreground text-xs">{sellerLabel(row)}</p>
									{#if row.title?.trim()}
										<p class="text-muted-foreground truncate text-xs">{row.title}</p>
									{/if}
								</Table.Cell>
								<Table.Cell class="hidden md:table-cell text-right tabular-nums">{fmtMoney(row.pledge)}</Table.Cell>
								<Table.Cell class="text-right tabular-nums">{fmtSignedMoney(row.saving)}</Table.Cell>
								<Table.Cell class="text-right font-semibold tabular-nums">{fmtMoney(fin)}</Table.Cell>
								<Table.Cell class="hidden lg:table-cell text-right tabular-nums">{fmtMoney(row.fromMsrp)}</Table.Cell>
								<Table.Cell class="hidden lg:table-cell text-right tabular-nums">{fmtMoney(row.toMsrp)}</Table.Cell>
								<Table.Cell class="hidden sm:table-cell text-right tabular-nums text-muted-foreground">{fmtInsurance(row.insurance)}</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</div>
		{:else}
			<div class="p-4 md:p-6">
			<section class="ccu-grid" aria-label="Server member CCUs">
				{#each sortedFilteredRows as row (row.listingId)}
					{@const h = hueFrom(row.to)}
					{@const fin = finalPurchase(row)}
					<article class="card">
						<button
							type="button"
							class="card-hit"
							aria-label="Copy DM message for {row.from} to {row.to}, {fmtMoney(fin)}"
							onclick={() => void onListingActivate(row)}
						></button>
						<div
							class="visual card-layer"
							style="--grad: linear-gradient(145deg, hsl({h} 44% 22%), hsl({h} 32% 13%)); --ph: hsl({h} 26% 58%);"
						>
							{#if row.displayImage}
								<img class="img" src={row.displayImage} alt="" role="presentation" loading="lazy" />
							{:else}
								<div class="ph"><ImageIcon class="ph-icon" /></div>
							{/if}
						</div>
						<div class="body card-layer">
							<p class="path">
								<span>{row.from}</span>
								<ArrowRight class="arrow" />
								<strong>{row.to}</strong>
							</p>
							<p class="seller-line">{sellerLabel(row)}</p>
							{#if row.title?.trim()}
								<p class="title-line">{row.title}</p>
							{/if}
							<dl class="details">
								<dt>Insurance</dt>
								<dd>{fmtInsurance(row.insurance)}</dd>
								<dt>From MSRP</dt>
								<dd>{fmtMoney(row.fromMsrp)}</dd>
								<dt>To MSRP</dt>
								<dd>{fmtMoney(row.toMsrp)}</dd>
								<dt>Pledge (melt)</dt>
								<dd>{fmtMoney(row.pledge)}</dd>
								<dt>Savings</dt>
								<dd>{fmtSignedMoney(row.saving)}</dd>
								<dt>Purchase</dt>
								<dd class="purchase-dd">
									<span class="purchase-main">{fmtMoney(fin)}</span>
								</dd>
							</dl>
						</div>
					</article>
				{/each}
			</section>
			</div>
		{/if}
	</PageBody>
</Page>

	<dialog
		class="purchase-dlg"
		bind:this={purchaseDialog}
		onclick={(e) => {
			if (e.target === e.currentTarget) closePurchaseDialog();
		}}
	>
		<div class="purchase-dlg-panel">
			<h3 class="purchase-dlg-title">{copySucceeded ? 'Copied to clipboard' : 'Copy this message'}</h3>
			<p class="purchase-dlg-hint">
				{#if copySucceeded}
					Paste it into a Discord DM to <strong>@{activeSellerLabel || 'the seller'}</strong>:
				{:else}
					Your browser did not allow automatic copy. Select the text below, copy it, then paste into a Discord DM
					to <strong>@{activeSellerLabel || 'the seller'}</strong>:
				{/if}
			</p>
			<pre class="purchase-dlg-msg">{copiedMessage}</pre>
			<div class="purchase-dlg-actions">
				{#if discordProfileUrl}
					<a
						class="purchase-dlg-btn purchase-dlg-btn--primary"
						href={discordProfileUrl}
						target="_blank"
						rel="noreferrer"
					>
						Open in Discord
					</a>
				{/if}
				<button type="button" class="purchase-dlg-btn" onclick={closePurchaseDialog}>Close</button>
			</div>
		</div>
	</dialog>