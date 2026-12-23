<script lang="ts">
	import {
		DEFAULT_PRICING_POLICY,
		computePurchaseFromPolicy,
		computeSavingFromMsrpAndPledge,
		createListing,
		deleteListing,
		fetchCommunityFeed,
		fetchShipCatalog,
		parseCcuCsvForUpload,
		patchListing,
		savePricingPolicy,
		uploadCcuCatalog
	} from '$lib/ccus/ccuCommunityClient';
	import type { CcuCommunityListing, CcuPricingPolicy, CcuShipCatalogPayload, CcuUploadDraft } from '$lib/ccus/ccuTypes';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Card, CardContent, CardTitle } from '$lib/components/ui/card';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Separator } from '$lib/components/ui/separator';
	import * as Sheet from '$lib/components/ui/sheet';
	import * as Table from '$lib/components/ui/table';
	import * as Dialog from '$lib/components/ui/dialog';
	import { page } from '$app/state';
	import { Loader2, Pencil, Plus, Settings, Trash2, Upload } from 'lucide-svelte';
	import ShipNameSearchSelect from '$lib/components/ccu/ShipNameSearchSelect.svelte';
	import FieldTooltip from '$lib/components/FieldTooltip.svelte';
	import {
		DashboardFiltersCard,
		DashboardPageActions,
		DashboardPageContent,
		DashboardStateCard,
		DashboardTableCard
	} from '$lib/components/dashboard';
	import { onMount } from 'svelte';

	const pricingHelp = {
		section:
			'Buyer price (without per-listing override) = pledge + base fee + share of saving. Base fee is low or high depending on pledge vs cutoff. Share uses the first rate while saving ≤ first tier max (default $20), then the second rate. Saving on each row is (to MSRP − from MSRP − pledge).',
		pledgeCutoff: 'Pledge at or below this (USD) uses base low; above uses base high.',
		baseLow: 'Flat fee (USD) added to pledge when pledge ≤ cutoff.',
		baseHigh: 'Flat fee (USD) added to pledge when pledge > cutoff.',
		rateLow:
			'Decimal fee on saving for the first tier (e.g. 0.10 = 10%). Applies while saving ≤ first threshold max (default $20).',
		rateHigh: 'Decimal fee on saving above the first tier (e.g. 0.15 = 15%).',
		round: 'Round computed buyer price to the nearest $0.50.'
	} as const;

	let q = $state('');
	let replaceExisting = $state(false);
	let uploadDraft = $state<CcuUploadDraft | null>(null);
	let csvFileInput = $state<HTMLInputElement | null>(null);
	let csvChosenName = $state('');
	let uploadError = $state('');
	let uploadSuccess = $state('');
	let uploadBusy = $state(false);
	let pricingPolicy = $state<CcuPricingPolicy>(structuredClone(DEFAULT_PRICING_POLICY));
	let pricingBusy = $state(false);
	let pricingStatus = $state('');
	let visibilityMode = $state<'public' | 'server'>('public');
	let availableServers = $state<Array<{ serverId: string; serverName: string }>>([]);
	let selectedServerIds = $state<string[]>([]);
	let myListings = $state<CcuCommunityListing[]>([]);
	let loadingListings = $state(true);
	let viewerDiscordUserId = $state<string | null>(null);
	let catalog = $state<CcuShipCatalogPayload | null>(null);
	let catalogError = $state('');
	let manageOpen = $state(false);

	let newFrom = $state('');
	let newTo = $state('');
	let newCount = $state(1);
	let newPledge = $state(0);
	let newFromMsrp = $state(0);
	let newToMsrp = $state(0);
	let insuranceChoice = $state<'none' | '10year'>('none');
	let newOverrideUsd = $state('');
	let addVisibility = $state<'public' | 'server'>('public');
	let addServerIds = $state<string[]>([]);
	let addBusy = $state(false);
	let addError = $state('');
	let addSuccess = $state('');

	let rowBusy = $state<Record<string, boolean>>({});

	let sortBy = $state<'route' | 'title' | 'visibility' | 'price' | 'updated'>('updated');
	let sortDirection = $state<'asc' | 'desc'>('desc');
	let selectedIds = $state<Set<string>>(new Set());

	let editDialogOpen = $state(false);
	let editTargetIds = $state<string[]>([]);
	let editVis = $state<'public' | 'server'>('public');
	let editServerIds = $state<string[]>([]);
	let editOverride = $state('');
	let editCount = $state(1);
	let editTitle = $state('');
	let editBulkPrice = $state<'unchanged' | 'set' | 'clear'>('unchanged');
	let editBulkApplyCount = $state(false);
	let editBulkCount = $state(1);
	let editPledge = $state(0);
	let editFromMsrp = $state(0);
	let editToMsrp = $state(0);
	let editBulkApplyPledgeSaving = $state(false);
	let editBulkPledge = $state(0);
	let editBulkApplyMsrp = $state(false);
	let editBulkFromMsrp = $state(0);
	let editBulkToMsrp = $state(0);
	let editModalBusy = $state(false);
	let editModalError = $state('');
	const draftStats = $derived.by(() => {
		if (!uploadDraft) return null;
		const totalRows = uploadDraft.rows.length;
		const totalUnits = uploadDraft.rows.reduce((sum, row) => sum + row.count, 0);
		return { totalRows, totalUnits };
	});

	const filteredListings = $derived.by(() => {
		const needle = q.trim().toLowerCase();
		if (!needle) return myListings;
		return myListings.filter(
			(row) =>
				row.title.toLowerCase().includes(needle) ||
				row.from.toLowerCase().includes(needle) ||
				row.to.toLowerCase().includes(needle)
		);
	});

	const sortedFilteredListings = $derived.by(() => {
		const list = [...filteredListings];
		const dir = sortDirection === 'asc' ? 1 : -1;
		list.sort((a, b) => {
			let c = 0;
			if (sortBy === 'route') {
				c = `${a.from}→${a.to}`.localeCompare(`${b.from}→${b.to}`);
			} else if (sortBy === 'title') {
				c = (a.title || '').localeCompare(b.title || '');
			} else if (sortBy === 'visibility') {
				c = visibilityLabel(a.visibility).localeCompare(visibilityLabel(b.visibility));
			} else if (sortBy === 'price') {
				c = a.purchaseUsd - b.purchaseUsd;
			} else {
				c = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
			}
			return c * dir;
		});
		return list;
	});

	const allFilteredSelected = $derived.by(() => {
		const rows = sortedFilteredListings;
		if (rows.length === 0) return false;
		return rows.every((r) => selectedIds.has(r.listingId));
	});

	const someFilteredSelected = $derived.by(() =>
		sortedFilteredListings.some((r) => selectedIds.has(r.listingId))
	);

	const allShipOptions = $derived.by(() => {
		const ships = catalog?.ships ?? [];
		return [...new Set(ships.map((s) => s.name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
	});

	const newSavingDerived = $derived(
		computeSavingFromMsrpAndPledge(Number(newFromMsrp) || 0, Number(newToMsrp) || 0, Number(newPledge) || 0)
	);

	const previewComputed = $derived(
		computePurchaseFromPolicy(Number(newPledge) || 0, newSavingDerived, pricingPolicy)
	);

	const selectClass =
		'border-input bg-background ring-offset-background focus-visible:ring-ring flex h-10 w-full rounded-md border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2';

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
			signDisplay: 'exceptZero',
			minimumFractionDigits: 0,
			maximumFractionDigits: 2
		}).format(n);
	}

	function fmtShortDate(iso: string) {
		const t = new Date(iso).getTime();
		if (!Number.isFinite(t)) return '—';
		return new Intl.DateTimeFormat('en-US', {
			month: 'short',
			day: 'numeric',
			year: 'numeric'
		}).format(new Date(t));
	}

	function visibilityLabel(v: string): string {
		if (v === 'public') return 'Public';
		if (v === 'server') return 'Server-only';
		return v ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : '';
	}

	const editPricingPolicy = $derived.by(() => {
		if (editTargetIds.length !== 1) return pricingPolicy;
		const r = myListings.find((x) => x.listingId === editTargetIds[0]);
		return r?.pricingPolicy ?? pricingPolicy;
	});

	const editSavingDerived = $derived(
		computeSavingFromMsrpAndPledge(Number(editFromMsrp) || 0, Number(editToMsrp) || 0, Number(editPledge) || 0)
	);

	const editComputedPreview = $derived(
		computePurchaseFromPolicy(Number(editPledge) || 0, editSavingDerived, editPricingPolicy)
	);

	function toggleServer(arr: string[], serverId: string): string[] {
		return arr.includes(serverId) ? arr.filter((id) => id !== serverId) : [...arr, serverId];
	}

	function openCsvPicker() {
		csvFileInput?.click();
	}

	function clearShipPick(rowIndex: number, field: 'from' | 'to') {
		if (!uploadDraft?.shipPicksNeeded) return;
		const rows = uploadDraft.rows.map((r, i) => {
			if (i !== rowIndex) return r;
			const m = r.id.match(/:(\d+)$/);
			if (r.id.includes('->') && m) {
				return { ...r, id: `${r.from}->${r.to}:${m[1]}` };
			}
			return r;
		});
		const picks = uploadDraft.shipPicksNeeded.filter((x) => !(x.rowIndex === rowIndex && x.field === field));
		uploadDraft = {
			...uploadDraft,
			rows,
			shipPicksNeeded: picks.length > 0 ? picks : undefined
		};
	}

	const catalogShipPickerOptions = $derived.by(() => {
		const ships = catalog?.ships ?? [];
		if (ships.length > 0) {
			return [...new Set(ships.map((s) => s.name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
		}
		return allShipOptions;
	});

	function toggleSort(column: typeof sortBy) {
		if (sortBy === column) {
			sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
		} else {
			sortBy = column;
			sortDirection = column === 'route' || column === 'title' ? 'asc' : 'desc';
		}
	}

	function toggleSelectAllFiltered() {
		const ids = sortedFilteredListings.map((r) => r.listingId);
		const allOn = ids.length > 0 && ids.every((id) => selectedIds.has(id));
		const next = new Set(selectedIds);
		if (allOn) {
			for (const id of ids) next.delete(id);
		} else {
			for (const id of ids) next.add(id);
		}
		selectedIds = next;
	}

	function toggleRowSelect(listingId: string) {
		const next = new Set(selectedIds);
		if (next.has(listingId)) next.delete(listingId);
		else next.add(listingId);
		selectedIds = next;
	}

	function openEditOne(row: CcuCommunityListing) {
		editTargetIds = [row.listingId];
		editVis = row.visibility;
		editServerIds = [...(row.serverIds ?? [])];
		editOverride = row.purchaseUsdOverride != null ? String(row.purchaseUsdOverride) : '';
		editCount = Math.max(1, Math.floor(Number(row.count)) || 1);
		editTitle = row.title ?? '';
		editPledge = Number(row.pledge ?? 0) || 0;
		editFromMsrp = Number(row.fromMsrp ?? 0) || 0;
		editToMsrp = Number(row.toMsrp ?? 0) || 0;
		editBulkPrice = 'unchanged';
		editBulkApplyCount = false;
		editBulkCount = editCount;
		editBulkApplyPledgeSaving = false;
		editBulkPledge = editPledge;
		editBulkApplyMsrp = false;
		editBulkFromMsrp = editFromMsrp;
		editBulkToMsrp = editToMsrp;
		editModalError = '';
		editDialogOpen = true;
	}

	function openEditMany() {
		const ids = [...selectedIds];
		if (ids.length === 0) return;
		editTargetIds = ids;
		const first = myListings.find((r) => r.listingId === ids[0]);
		editVis = first?.visibility ?? 'public';
		editServerIds = [...(first?.serverIds ?? [])];
		editOverride = '';
		editBulkPrice = 'unchanged';
		editBulkApplyCount = false;
		editBulkCount = 1;
		editBulkApplyPledgeSaving = false;
		editBulkPledge = first?.pledge ?? 0;
		editBulkApplyMsrp = false;
		editBulkFromMsrp = first?.fromMsrp ?? 0;
		editBulkToMsrp = first?.toMsrp ?? 0;
		editModalError = '';
		editDialogOpen = true;
	}

	async function submitEditModal() {
		editModalBusy = true;
		editModalError = '';
		try {
			const isSingle = editTargetIds.length === 1;
			for (const listingId of editTargetIds) {
				const row = myListings.find((r) => r.listingId === listingId);
				const body: Record<string, unknown> = {
					visibility: editVis,
					serverIds: editVis === 'server' ? editServerIds : []
				};
				if (isSingle) {
					const raw = editOverride.trim();
					if (raw === '') {
						body.purchaseUsdOverride = null;
					} else {
						const v = Number.parseFloat(raw);
						if (!Number.isFinite(v)) {
							throw new Error('Price override must be a valid number, or leave blank for automatic pricing.');
						}
						body.purchaseUsdOverride = v;
					}
					body.count = Math.max(1, Math.floor(Number(editCount)) || 1);
					const t = editTitle.trim();
					body.title = t || row?.title || (row ? `Upgrade - ${row.from} to ${row.to}` : '');
					body.pledge = Number(editPledge) || 0;
					body.fromMsrp = Number(editFromMsrp) || 0;
					body.toMsrp = Number(editToMsrp) || 0;
					body.saving = computeSavingFromMsrpAndPledge(
						body.fromMsrp as number,
						body.toMsrp as number,
						body.pledge as number
					);
				} else {
					if (editBulkPrice === 'set') {
						const v = Number.parseFloat(editOverride.trim());
						if (!Number.isFinite(v)) {
							throw new Error('Enter a valid price for “Set for all”, or choose another price option.');
						}
						body.purchaseUsdOverride = v;
					} else if (editBulkPrice === 'clear') {
						body.purchaseUsdOverride = null;
					}
					if (editBulkApplyCount) {
						body.count = Math.max(1, Math.floor(Number(editBulkCount)) || 1);
					}
					if (editBulkApplyPledgeSaving) {
						body.pledge = Number(editBulkPledge) || 0;
					}
					if (editBulkApplyMsrp) {
						body.fromMsrp = Number(editBulkFromMsrp) || 0;
						body.toMsrp = Number(editBulkToMsrp) || 0;
					}
					if (editBulkApplyPledgeSaving || editBulkApplyMsrp) {
						const from = editBulkApplyMsrp
							? Number(editBulkFromMsrp) || 0
							: (row?.fromMsrp ?? 0);
						const to = editBulkApplyMsrp ? Number(editBulkToMsrp) || 0 : (row?.toMsrp ?? 0);
						const pledge = editBulkApplyPledgeSaving
							? Number(editBulkPledge) || 0
							: (row?.pledge ?? 0);
						body.saving = computeSavingFromMsrpAndPledge(from, to, pledge);
					}
				}
				await patchListing(listingId, body as Parameters<typeof patchListing>[1]);
			}
			editDialogOpen = false;
			selectedIds = new Set();
			await loadSelfData();
		} catch (error) {
			editModalError = error instanceof Error ? error.message : 'Update failed.';
		} finally {
			editModalBusy = false;
		}
	}

	async function loadSelfData() {
		loadingListings = true;
		catalogError = '';
		try {
			const [feed, shipPayload] = await Promise.all([
				fetchCommunityFeed({ scope: 'mine', includeOfficial: false }),
				fetchShipCatalog().catch((e) => {
					catalogError = e instanceof Error ? e.message : 'Could not load ship catalog.';
					return { ships: [], enforced: false } satisfies CcuShipCatalogPayload;
				})
			]);
			viewerDiscordUserId = feed.viewerDiscordUserId?.trim() || null;
			catalog = shipPayload;
			availableServers = (feed.availableServers ?? []).map((server) => ({
				serverId: server.serverId,
				serverName: server.serverName
			}));
			myListings = (feed.listings ?? []) as CcuCommunityListing[];
		} finally {
			loadingListings = false;
		}
	}

	async function handleCsvChange(event: Event) {
		uploadError = '';
		uploadSuccess = '';
		const input = event.currentTarget as HTMLInputElement | null;
		const file = input?.files?.[0];
		if (!file) {
			csvChosenName = '';
			return;
		}
		csvChosenName = file.name;
		try {
			const shipPayload =
				catalog?.ships && catalog.ships.length > 0
					? catalog
					: await fetchShipCatalog().catch(() => null);
			const names = (shipPayload?.ships ?? []).map((s) => s.name).filter(Boolean);
			if (!catalog?.ships?.length && shipPayload?.ships?.length) {
				catalog = shipPayload;
			}
			uploadDraft = parseCcuCsvForUpload(await file.text(), file.name, names.length ? names : null);
		} catch (error) {
			uploadError = error instanceof Error ? error.message : 'Could not parse CSV.';
			uploadDraft = null;
		}
	}

	async function submitUpload() {
		if (!uploadDraft) return;
		if (uploadDraft.shipPicksNeeded?.length) {
			uploadError = 'Choose a ship for each highlighted row before publishing.';
			return;
		}
		uploadBusy = true;
		uploadError = '';
		uploadSuccess = '';
		try {
			const result = await uploadCcuCatalog({
				rows: uploadDraft.rows,
				pricingPolicy,
				visibility: visibilityMode,
				serverIds: visibilityMode === 'server' ? selectedServerIds : [],
				sourceFileName: uploadDraft.sourceFileName,
				replaceExisting
			});
			const skipped = result.skippedCount ?? 0;
			uploadSuccess = `Published ${result.listingCount ?? 0} listing(s)${skipped ? `, skipped ${skipped} duplicate(s)` : ''}.`;
			await loadSelfData();
		} catch (error) {
			uploadError = error instanceof Error ? error.message : 'Upload failed.';
		} finally {
			uploadBusy = false;
		}
	}

	async function persistPricing() {
		pricingBusy = true;
		pricingStatus = '';
		try {
			await savePricingPolicy(pricingPolicy);
			pricingStatus = 'Saved.';
		} catch (error) {
			pricingStatus = error instanceof Error ? error.message : 'Save failed.';
		} finally {
			pricingBusy = false;
		}
	}

	async function submitNewListing() {
		addBusy = true;
		addError = '';
		addSuccess = '';
		try {
			const from = newFrom.trim();
			const to = newTo.trim();
			if (!from || !to) {
				addError = 'From and to ships are required.';
				return;
			}
			const body: Record<string, unknown> = {
				pricingPolicy,
				visibility: addVisibility,
				serverIds: addVisibility === 'server' ? addServerIds : [],
				from,
				to,
				count: Math.max(1, Math.floor(Number(newCount)) || 1),
				pledge: Number(newPledge) || 0,
				fromMsrp: Number(newFromMsrp) || 0,
				toMsrp: Number(newToMsrp) || 0,
				saving: computeSavingFromMsrpAndPledge(
					Number(newFromMsrp) || 0,
					Number(newToMsrp) || 0,
					Number(newPledge) || 0
				),
				title: `Upgrade - ${from} to ${to}`
			};
			if (insuranceChoice === '10year') {
				body.insurance = '10 year';
			}
			const o = newOverrideUsd.trim();
			if (o !== '') {
				const v = Number(o);
				if (!Number.isFinite(v)) {
					addError = 'Override price must be a number.';
					return;
				}
				body.purchaseUsdOverride = v;
			}
			await createListing(body);
			addSuccess = 'Added.';
			insuranceChoice = 'none';
			newOverrideUsd = '';
			manageOpen = false;
			await loadSelfData();
		} catch (error) {
			addError = error instanceof Error ? error.message : 'Could not create listing.';
		} finally {
			addBusy = false;
		}
	}

	async function removeListing(listingId: string) {
		if (!confirm('Remove this listing?')) return;
		rowBusy = { ...rowBusy, [listingId]: true };
		try {
			await deleteListing(listingId);
			selectedIds = new Set([...selectedIds].filter((id) => id !== listingId));
			await loadSelfData();
		} catch (error) {
			alert(error instanceof Error ? error.message : 'Delete failed.');
		} finally {
			rowBusy = { ...rowBusy, [listingId]: false };
		}
	}

	onMount(() => {
		void loadSelfData();
	});
</script>

<svelte:head>
	<title>My CCUs</title>
</svelte:head>

<DashboardPageContent>
	<Card>
		<CardContent class="pt-6">
			<CardTitle class="text-xl">My CCUs</CardTitle>
			<p class="text-muted-foreground mt-1 text-sm">Manage your cross-chassis upgrade listings and pricing.</p>
		</CardContent>
	</Card>

	{#if catalogError}
		<DashboardStateCard variant="error" message={catalogError} />
	{/if}

	<DashboardFiltersCard>
		<div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
			<div class="min-w-0 flex-1">
				<Input class="w-full" type="search" placeholder="Search" bind:value={q} />
			</div>
			<DashboardPageActions>
				{#if selectedIds.size > 0}
					<Button type="button" variant="secondary" class="gap-2" title="Edit selected" onclick={openEditMany}>
						<Pencil class="size-4" />
						{selectedIds.size}
					</Button>
				{/if}
				<Button type="button" variant="outline" class="gap-2" onclick={() => (manageOpen = true)}>
					<Settings class="size-4" aria-hidden="true" />
					Settings
				</Button>
			</DashboardPageActions>
		</div>
	</DashboardFiltersCard>

	{#if loadingListings}
		<DashboardStateCard variant="loading" loadingLabel="Loading listings…" />
	{:else if sortedFilteredListings.length === 0}
		<DashboardStateCard
			variant={q.trim() ? 'filtered-empty' : 'empty'}
			title={q.trim() ? undefined : 'No listings yet'}
			message={q.trim() ? undefined : 'Open Settings to upload a catalog or add listings.'}
			onClearFilters={q.trim() ? () => (q = '') : undefined}
		>
			{#if !q.trim()}
				<Button type="button" size="sm" variant="secondary" class="gap-2" onclick={() => (manageOpen = true)}>
					<Settings class="size-4" aria-hidden="true" />
					Settings
				</Button>
			{/if}
		</DashboardStateCard>
	{:else}
		<DashboardTableCard>
				<Table.Root>
					<Table.Header>
						<Table.Row>
							<Table.Head class="w-10 px-2">
								<Checkbox
									checked={allFilteredSelected}
									indeterminate={someFilteredSelected && !allFilteredSelected}
									onCheckedChange={() => toggleSelectAllFiltered()}
									aria-label="Select all visible listings"
								/>
							</Table.Head>
							<Table.Head class="w-12 px-0" />
							<Table.Head class="cursor-pointer select-none hover:bg-muted/50" onclick={() => toggleSort('route')}>
								Route {sortBy === 'route' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
							</Table.Head>
							<Table.Head class="hidden cursor-pointer select-none hover:bg-muted/50 xl:table-cell" onclick={() => toggleSort('title')}>
								Title {sortBy === 'title' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
							</Table.Head>
							<Table.Head class="cursor-pointer select-none hover:bg-muted/50" onclick={() => toggleSort('visibility')}>
								Visibility {sortBy === 'visibility' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
							</Table.Head>
							<Table.Head class="cursor-pointer select-none text-right hover:bg-muted/50" onclick={() => toggleSort('price')}>
								Price {sortBy === 'price' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
							</Table.Head>
							<Table.Head class="hidden cursor-pointer select-none sm:table-cell" onclick={() => toggleSort('updated')}>
								Updated {sortBy === 'updated' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
							</Table.Head>
							<Table.Head class="w-[120px] text-right">Actions</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each sortedFilteredListings as row (row.listingId)}
							<Table.Row class="hover:bg-muted/40">
								<Table.Cell class="px-2 align-middle" onclick={(e) => e.stopPropagation()}>
									<Checkbox
										checked={selectedIds.has(row.listingId)}
										onCheckedChange={() => toggleRowSelect(row.listingId)}
										aria-label={`Select ${row.from} to ${row.to}`}
									/>
								</Table.Cell>
								<Table.Cell class="px-1 align-middle">
									{#if row.toImageUrl}
										<img
											src={row.toImageUrl}
											alt=""
											class="border-border size-9 shrink-0 rounded border object-cover"
											loading="lazy"
										/>
									{/if}
								</Table.Cell>
								<Table.Cell class="align-middle">
									<div class="font-medium">{row.from} → {row.to}</div>
									<p class="text-muted-foreground max-w-[220px] truncate text-xs xl:hidden">{row.title}</p>
								</Table.Cell>
								<Table.Cell class="text-muted-foreground hidden max-w-xs truncate align-middle text-sm xl:table-cell">
									{row.title}
								</Table.Cell>
								<Table.Cell class="align-middle">
									<Badge variant="secondary">{visibilityLabel(row.visibility)}</Badge>
								</Table.Cell>
								<Table.Cell class="text-right align-middle text-sm tabular-nums">
									{fmtMoney(row.purchaseUsd)}
								</Table.Cell>
								<Table.Cell class="text-muted-foreground hidden align-middle text-sm sm:table-cell">
									{fmtShortDate(row.updatedAt)}
								</Table.Cell>
								<Table.Cell class="text-right align-middle" onclick={(e) => e.stopPropagation()}>
									<div class="flex justify-end gap-1">
										<Button
											type="button"
											variant="outline"
											size="sm"
											class="h-8"
											disabled={rowBusy[row.listingId]}
											onclick={(e) => {
												e.preventDefault();
												e.stopPropagation();
												openEditOne(row);
											}}
										>
											<Pencil class="size-3.5 sm:mr-1" />
											<span class="hidden sm:inline">Edit</span>
										</Button>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											class="text-destructive hover:text-destructive size-8"
											disabled={rowBusy[row.listingId]}
											onclick={() => removeListing(row.listingId)}
											aria-label="Remove listing"
										>
											<Trash2 class="size-4" />
										</Button>
									</div>
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
		</DashboardTableCard>
	{/if}
</DashboardPageContent>

<Dialog.Root bind:open={editDialogOpen}>
	<Dialog.Content class="max-h-[90vh] max-w-lg overflow-y-auto">
		<Dialog.Header>
			<Dialog.Title>Edit</Dialog.Title>
		</Dialog.Header>

		<div class="space-y-4 py-2">
			<div class="space-y-2">
				<div class="flex items-center gap-1">
					<Label class="text-xs">Visibility</Label>
					<FieldTooltip
						content="Public: feed + servers. Server-only: chosen servers only, not public feed."
					/>
				</div>
				<div class="flex flex-wrap gap-3 text-sm">
					<label class="flex cursor-pointer items-center gap-2">
						<input type="radio" name="editvis" value="public" bind:group={editVis} />
						Public
					</label>
					<label class="flex cursor-pointer items-center gap-2">
						<input type="radio" name="editvis" value="server" bind:group={editVis} />
						Server-only
					</label>
				</div>
			</div>

			{#if editVis === 'server' && availableServers.length > 0}
				<div class="space-y-1.5">
					<Label class="text-xs">Servers</Label>
					<div class="flex flex-wrap gap-1.5">
						{#each availableServers as server}
							<Button
								type="button"
								variant={editServerIds.includes(server.serverId) ? 'default' : 'outline'}
								size="sm"
								class="h-7 rounded-full px-2.5 text-xs"
								onclick={() => (editServerIds = toggleServer(editServerIds, server.serverId))}
							>
								{server.serverName}
							</Button>
						{/each}
					</div>
				</div>
			{/if}

			{#if editTargetIds.length === 1}
				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1.5">
						<Label class="text-xs" for="edit-pledge">Pledge (USD)</Label>
						<Input id="edit-pledge" type="number" class="h-9" bind:value={editPledge} step="0.01" />
					</div>
					<div class="space-y-1.5">
						<Label class="text-xs" for="edit-from-msrp">From MSRP</Label>
						<Input id="edit-from-msrp" type="number" class="h-9" bind:value={editFromMsrp} step="0.01" />
					</div>
					<div class="space-y-1.5">
						<Label class="text-xs" for="edit-to-msrp">To MSRP</Label>
						<Input id="edit-to-msrp" type="number" class="h-9" bind:value={editToMsrp} step="0.01" />
					</div>
				</div>
				<div class="text-muted-foreground flex items-center justify-between gap-2 text-xs">
					<span class="flex items-center gap-1">
						Saving
						<FieldTooltip content="(to MSRP − from MSRP − pledge), auto." />
					</span>
					<span class="tabular-nums">{fmtSignedMoney(editSavingDerived)}</span>
				</div>
				<div class="space-y-1.5">
					<div class="flex items-center gap-1">
						<Label class="text-xs" for="edit-override">Override</Label>
						<FieldTooltip content="Blank uses policy from pledge + saving." />
					</div>
					<Input id="edit-override" class="h-9" bind:value={editOverride} />
					<div class="text-muted-foreground flex justify-between text-xs tabular-nums">
						<span>Preview</span>
						<span>{fmtMoney(editComputedPreview)}</span>
					</div>
				</div>
				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1.5">
						<Label class="text-xs" for="edit-count">Quantity</Label>
						<Input id="edit-count" type="number" class="h-9" bind:value={editCount} min="1" step="1" />
					</div>
				</div>
				<div class="space-y-1.5">
					<Label class="text-xs" for="edit-title">Title</Label>
					<Input id="edit-title" class="h-9" bind:value={editTitle} />
				</div>
			{:else}
				<div class="space-y-2">
					<Label class="text-xs">Override</Label>
					<div class="flex flex-col gap-2 text-sm">
						<label class="flex cursor-pointer items-center gap-2">
							<input type="radio" name="bulkprice" value="unchanged" bind:group={editBulkPrice} />
							Keep
						</label>
						<label class="flex cursor-pointer items-center gap-2">
							<input type="radio" name="bulkprice" value="set" bind:group={editBulkPrice} />
							Set
						</label>
						<label class="flex cursor-pointer items-center gap-2">
							<input type="radio" name="bulkprice" value="clear" bind:group={editBulkPrice} />
							Clear
						</label>
					</div>
					{#if editBulkPrice === 'set'}
						<Input class="h-9" bind:value={editOverride} />
					{/if}
				</div>
				<div class="space-y-2">
					<label class="flex cursor-pointer items-center gap-2 text-sm">
						<Checkbox bind:checked={editBulkApplyPledgeSaving} id="bulk-pledge-saving" />
						<Label for="bulk-pledge-saving" class="cursor-pointer text-xs font-normal">Pledge</Label>
					</label>
					{#if editBulkApplyPledgeSaving}
						<Input type="number" class="h-9 max-w-xs" bind:value={editBulkPledge} step="0.01" />
					{/if}
				</div>
				<div class="space-y-2">
					<label class="flex cursor-pointer items-center gap-2 text-sm">
						<Checkbox bind:checked={editBulkApplyMsrp} id="bulk-msrp" />
						<Label for="bulk-msrp" class="cursor-pointer text-xs font-normal">MSRP</Label>
					</label>
					{#if editBulkApplyMsrp}
						<div class="grid grid-cols-2 gap-2">
							<Input type="number" class="h-9" bind:value={editBulkFromMsrp} step="0.01" />
							<Input type="number" class="h-9" bind:value={editBulkToMsrp} step="0.01" />
						</div>
					{/if}
				</div>
				<div class="space-y-2">
					<label class="flex cursor-pointer items-center gap-2 text-sm">
						<Checkbox bind:checked={editBulkApplyCount} id="bulk-count" />
						<Label for="bulk-count" class="cursor-pointer text-xs font-normal">Qty</Label>
					</label>
					{#if editBulkApplyCount}
						<Input type="number" class="h-9 w-28" bind:value={editBulkCount} min="1" step="1" />
					{/if}
				</div>
			{/if}

			{#if editModalError}
				<p class="text-destructive text-sm">{editModalError}</p>
			{/if}
		</div>

		<Dialog.Footer class="gap-2 sm:gap-0">
			<Button type="button" variant="outline" onclick={() => (editDialogOpen = false)} disabled={editModalBusy}>
				Cancel
			</Button>
			<Button type="button" onclick={submitEditModal} disabled={editModalBusy}>
				{#if editModalBusy}<Loader2 class="mr-2 size-4 animate-spin" />{/if}
				Save
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<Sheet.Root bind:open={manageOpen}>
	<Sheet.Content side="right" class="flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
		<div class="border-b px-6 pb-4 pt-12">
			<Sheet.Header class="space-y-0 text-left">
				<Sheet.Title>Settings</Sheet.Title>
			</Sheet.Header>
		</div>

		<div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
			<section class="bg-muted/40 space-y-3 rounded-lg border p-4">
				<h2 class="text-sm font-medium">Add</h2>
				<div class="grid gap-2 sm:grid-cols-2">
					<div class="space-y-1">
						<Label class="text-xs" for="add-from">From</Label>
						<ShipNameSearchSelect
							id="add-from"
							bind:value={newFrom}
							options={allShipOptions}
							excludeNames={newTo.trim() ? [newTo.trim()] : []}
							placeholder="Ship…"
							searchPlaceholder="Search…"
							emptyListLabel="ships"
						/>
					</div>
					<div class="space-y-1">
						<Label class="text-xs" for="add-to">To</Label>
						<ShipNameSearchSelect
							id="add-to"
							bind:value={newTo}
							options={allShipOptions}
							excludeNames={newFrom.trim() ? [newFrom.trim()] : []}
							placeholder="Ship…"
							searchPlaceholder="Search…"
							emptyListLabel="ships"
						/>
					</div>
				</div>
				<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
					<div class="space-y-1">
						<Label class="text-xs">Count</Label>
						<Input type="number" class="h-8" bind:value={newCount} min="1" step="1" />
					</div>
					<div class="space-y-1">
						<Label class="text-xs">Pledge</Label>
						<Input type="number" class="h-8" bind:value={newPledge} step="0.01" />
					</div>
					<div class="space-y-1">
						<Label class="text-xs">Override $</Label>
						<Input class="h-8" bind:value={newOverrideUsd} placeholder="opt" />
					</div>
					<div class="space-y-1">
						<Label class="text-xs">From MSRP</Label>
						<Input type="number" class="h-8" bind:value={newFromMsrp} step="0.01" />
					</div>
					<div class="space-y-1">
						<Label class="text-xs">To MSRP</Label>
						<Input type="number" class="h-8" bind:value={newToMsrp} step="0.01" />
					</div>
				</div>
				<div class="text-muted-foreground flex items-center justify-between text-xs tabular-nums">
					<span class="flex items-center gap-1">
						Saving
						<FieldTooltip content="to − from − pledge" />
					</span>
					<span>{fmtSignedMoney(newSavingDerived)}</span>
				</div>
				{#if newFrom.trim() && newTo.trim()}
					<div class="text-muted-foreground flex justify-between text-xs tabular-nums">
						<span>Preview</span>
						<span>{fmtMoney(previewComputed)}</span>
					</div>
				{/if}
				<div class="space-y-1 sm:max-w-xs">
					<Label class="text-xs">Insurance</Label>
					<select class={selectClass + ' h-8'} bind:value={insuranceChoice}>
						<option value="none">None</option>
						<option value="10year">10 year</option>
					</select>
				</div>
				<div class="flex flex-wrap gap-3 text-xs">
					<label class="flex items-center gap-1.5">
						<input type="radio" name="addvis" value="public" bind:group={addVisibility} />
						Public
					</label>
					<label class="flex items-center gap-1.5">
						<input type="radio" name="addvis" value="server" bind:group={addVisibility} />
						Server-only
					</label>
				</div>
				{#if addVisibility === 'server' && availableServers.length > 0}
					<div class="flex flex-wrap gap-1.5">
						{#each availableServers as server}
							<Button
								type="button"
								variant={addServerIds.includes(server.serverId) ? 'default' : 'outline'}
								size="sm"
								class="h-7 rounded-full px-2.5 text-xs"
								onclick={() => (addServerIds = toggleServer(addServerIds, server.serverId))}
							>
								{server.serverName}
							</Button>
						{/each}
					</div>
				{/if}
				<Button type="button" size="sm" class="gap-2" onclick={submitNewListing} disabled={addBusy}>
					{#if addBusy}<Loader2 class="mr-2 size-4 animate-spin" />{:else}<Plus class="size-4" />{/if}
					Add listing
				</Button>
				{#if addError}<p class="text-destructive text-xs">{addError}</p>{/if}
				{#if addSuccess}<p class="text-xs text-green-600 dark:text-green-400">{addSuccess}</p>{/if}
			</section>

			<Separator />

			<section class="bg-muted/40 space-y-3 rounded-lg border p-4">
				<h2 class="text-sm font-medium">CSV</h2>
				<p class="text-muted-foreground text-xs leading-relaxed">
					File must be a CCU export CSV from{' '}
					<a class="text-foreground underline underline-offset-2 hover:no-underline" href="https://ccugame.app" target="_blank" rel="noopener noreferrer">ccugame.app</a>.
					Other spreadsheets will not parse.
				</p>
				<div class="flex flex-wrap items-center gap-2">
					<input
						bind:this={csvFileInput}
						type="file"
						accept=".csv,text/csv"
						class="sr-only"
						onchange={handleCsvChange}
					/>
					<Button type="button" variant="outline" size="sm" onclick={openCsvPicker} class="gap-2">
						<Upload class="size-4" />
						Choose file
					</Button>
					{#if csvChosenName}
						<span class="text-muted-foreground max-w-[200px] truncate text-xs" title={csvChosenName}>
							{csvChosenName}
						</span>
					{/if}
				</div>
				<div class="flex items-center gap-2">
					<Checkbox id="replace" bind:checked={replaceExisting} />
					<Label for="replace" class="text-xs font-normal">Replace all listings first</Label>
				</div>
				<div class="flex flex-wrap gap-3 text-xs">
					<label class="flex items-center gap-1.5">
						<input type="radio" name="vis" value="public" bind:group={visibilityMode} />
						Public
					</label>
					<label class="flex items-center gap-1.5">
						<input type="radio" name="vis" value="server" bind:group={visibilityMode} />
						Server-only
					</label>
				</div>
				{#if visibilityMode === 'server' && availableServers.length > 0}
					<div class="flex flex-wrap gap-1.5">
						{#each availableServers as server}
							<Button
								type="button"
								variant={selectedServerIds.includes(server.serverId) ? 'default' : 'outline'}
								size="sm"
								class="h-7 rounded-full px-2.5 text-xs"
								onclick={() => (selectedServerIds = toggleServer(selectedServerIds, server.serverId))}
							>
								{server.serverName}
							</Button>
						{/each}
					</div>
				{/if}
				{#if draftStats}
					<p class="text-muted-foreground text-xs">
						{draftStats.totalRows} rows · {draftStats.totalUnits} units
					</p>
				{/if}
				{#if uploadDraft?.warnings?.length}
					<ul class="text-muted-foreground max-h-24 list-inside list-disc overflow-y-auto text-xs">
						{#each uploadDraft.warnings.slice(0, 12) as w}
							<li>{w}</li>
						{/each}
						{#if uploadDraft.warnings.length > 12}
							<li>…and {uploadDraft.warnings.length - 12} more</li>
						{/if}
					</ul>
				{/if}
				{#if uploadDraft && uploadDraft.shipPicksNeeded && uploadDraft.shipPicksNeeded.length > 0}
					<div class="border-input space-y-3 rounded-md border border-dashed p-3">
						<p class="text-xs font-medium">Match</p>
						{#each uploadDraft.shipPicksNeeded as p (`${p.rowIndex}-${p.field}`)}
							<div class="space-y-1.5">
								<Label class="text-xs font-normal">
									Row {p.rowIndex + 1}, {p.field === 'from' ? 'starting' : 'destination'} ship
								</Label>
								<p class="text-muted-foreground font-mono text-xs">"{p.csvValue}"</p>
								{#if p.field === 'from'}
									<ShipNameSearchSelect
										id="ship-pick-{p.rowIndex}-from"
										options={catalogShipPickerOptions}
										allowCustom={false}
										bind:value={uploadDraft.rows[p.rowIndex].from}
										excludeNames={[uploadDraft.rows[p.rowIndex].to]}
										placeholder="Select ship…"
										searchPlaceholder="Search…"
										emptyListLabel="ships"
										onShipSelect={() =>
											queueMicrotask(() => clearShipPick(p.rowIndex, 'from'))}
									/>
								{:else}
									<ShipNameSearchSelect
										id="ship-pick-{p.rowIndex}-to"
										options={catalogShipPickerOptions}
										allowCustom={false}
										bind:value={uploadDraft.rows[p.rowIndex].to}
										excludeNames={[uploadDraft.rows[p.rowIndex].from]}
										placeholder="Select ship…"
										searchPlaceholder="Search…"
										emptyListLabel="ships"
										onShipSelect={() =>
											queueMicrotask(() => clearShipPick(p.rowIndex, 'to'))}
									/>
								{/if}
							</div>
						{/each}
					</div>
				{/if}
				<Button
					type="button"
					size="sm"
					onclick={submitUpload}
					disabled={!uploadDraft || uploadBusy || (uploadDraft?.shipPicksNeeded?.length ?? 0) > 0}
				>
					{#if uploadBusy}<Loader2 class="mr-2 size-4 animate-spin" />{/if}
					Publish CSV
				</Button>
				{#if uploadError}<p class="text-destructive text-xs">{uploadError}</p>{/if}
				{#if uploadSuccess}<p class="text-xs text-green-600 dark:text-green-400">{uploadSuccess}</p>{/if}
			</section>

			<Separator />

			<section class="bg-muted/40 space-y-3 rounded-lg border p-4">
				<div class="flex items-center gap-1.5">
					<h2 class="text-sm font-medium">Default pricing</h2>
					<FieldTooltip content={pricingHelp.section} />
				</div>
				<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
					<div class="space-y-1">
						<div class="flex items-center gap-1">
							<Label class="text-xs">Pledge cutoff</Label>
							<FieldTooltip content={pricingHelp.pledgeCutoff} />
						</div>
						<Input type="number" class="h-8" bind:value={pricingPolicy.pledgeCutoffUsd} min="0" step="1" />
					</div>
					<div class="space-y-1">
						<div class="flex items-center gap-1">
							<Label class="text-xs">Base low</Label>
							<FieldTooltip content={pricingHelp.baseLow} />
						</div>
						<Input type="number" class="h-8" bind:value={pricingPolicy.baseFeeLowUsd} min="0" step="0.5" />
					</div>
					<div class="space-y-1">
						<div class="flex items-center gap-1">
							<Label class="text-xs">Base high</Label>
							<FieldTooltip content={pricingHelp.baseHigh} />
						</div>
						<Input type="number" class="h-8" bind:value={pricingPolicy.baseFeeHighUsd} min="0" step="0.5" />
					</div>
					<div class="space-y-1">
						<div class="flex items-center gap-1">
							<Label class="text-xs">Rate low</Label>
							<FieldTooltip content={pricingHelp.rateLow} />
						</div>
						<Input
							type="number"
							class="h-8"
							bind:value={pricingPolicy.savingsThresholds[0].rate}
							min="0"
							max="1"
							step="0.01"
						/>
					</div>
					<div class="space-y-1">
						<div class="flex items-center gap-1">
							<Label class="text-xs">Rate high</Label>
							<FieldTooltip content={pricingHelp.rateHigh} />
						</div>
						<Input
							type="number"
							class="h-8"
							bind:value={pricingPolicy.savingsThresholds[1].rate}
							min="0"
							max="1"
							step="0.01"
						/>
					</div>
				</div>
				<div class="flex items-center gap-2 text-xs">
					<label class="flex cursor-pointer items-center gap-2">
						<input type="checkbox" bind:checked={pricingPolicy.roundToHalfDollar} />
						<span>Round $0.50</span>
					</label>
					<FieldTooltip content={pricingHelp.round} />
				</div>
				<Button type="button" variant="secondary" size="sm" onclick={persistPricing} disabled={pricingBusy}>
					{#if pricingBusy}<Loader2 class="mr-2 size-4 animate-spin" />{/if}
					Save pricing
				</Button>
				{#if pricingStatus}<p class="text-muted-foreground text-xs">{pricingStatus}</p>{/if}
			</section>
		</div>
	</Sheet.Content>
</Sheet.Root>
