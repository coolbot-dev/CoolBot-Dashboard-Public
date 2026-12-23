<script lang="ts">
	import { goto } from '$app/navigation';
	import type { PageData } from './$types';
	import type { CcuShipCatalogEntry } from '$lib/ccus/ccuTypes';
	import { deleteShipCatalogShip, fetchShipCatalog, upsertShipCatalog } from '$lib/ccus/ccuCommunityClient';
	import {
		BUILTIN_SHIP_NAMES,
		buildDefaultShipCatalogEntries,
		downloadTextFile,
		parseShipCatalogCsv,
		shipCatalogEntriesToCsv
	} from '$lib/ccus/ccuShipCatalogHelpers';
	import { parseObservationDeckShipListHtml } from '$lib/ccus/parseObservationDeckHtml';
	import ShipNameSearchSelect from '$lib/components/ccu/ShipNameSearchSelect.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Download, Loader2, Plus, Save, Ship, Trash2, Upload } from 'lucide-svelte';
	import { DashboardPageActions, DashboardPageContent } from '$lib/components/dashboard';

	type Row = CcuShipCatalogEntry & { _localId: string };

	let { data }: { data: PageData } = $props();

	let rows = $state<Row[]>([]);
	let saving = $state(false);
	let message = $state<{ type: 'success' | 'error'; text: string } | null>(null);
	let busyDelete = $state<string | null>(null);
	let catalogCsvInput = $state<HTMLInputElement | null>(null);
	let catalogCsvLabel = $state('');
	let deckHtmlInput = $state<HTMLInputElement | null>(null);
	let deckHtmlLabel = $state('');
	let csvImportMode = $state<'replace' | 'merge'>('replace');

	const namePickerOptions = $derived.by(() => {
		const s = new Set(BUILTIN_SHIP_NAMES);
		for (const r of rows) {
			const n = r.name.trim();
			if (n) s.add(n);
		}
		return [...s].sort((a, b) => a.localeCompare(b));
	});

	function toRows(ships: CcuShipCatalogEntry[]): Row[] {
		return ships.map((s) => ({
			...s,
			imageUrl: s.imageUrl ?? '',
			_localId: crypto.randomUUID()
		}));
	}

	$effect(() => {
		rows = toRows(data.catalog?.ships ?? []);
	});

	function namesUsedByOtherRows(row: Row): string[] {
		return rows
			.filter((rr) => rr._localId !== row._localId)
			.map((rr) => rr.name.trim())
			.filter(Boolean);
	}

	function addRow() {
		rows = [
			...rows,
			{
				_localId: crypto.randomUUID(),
				name: '',
				imageUrl: '',
				allowedAsSource: true,
				allowedAsTarget: true
			}
		];
	}

	async function reload() {
		message = null;
		try {
			const next = await fetchShipCatalog();
			rows = toRows(next.ships);
		} catch (e) {
			message = { type: 'error', text: e instanceof Error ? e.message : 'Reload failed.' };
		}
	}

	function loadBuiltinDefaultsIntoEditor() {
		const defaults = buildDefaultShipCatalogEntries();
		const hasNamed = rows.some((r) => r.name.trim());
		if (hasNamed && !confirm('Replace the editor table with the built-in starter ship list? Unsaved rows are lost.')) {
			return;
		}
		rows = toRows(defaults);
		message = {
			type: 'success',
			text: `Loaded ${defaults.length} ships from the built-in starter list (not saved until you click Save to API).`
		};
	}

	function downloadBuiltinCsv() {
		const entries = buildDefaultShipCatalogEntries();
		downloadTextFile('ccu-ship-catalog-starter.csv', shipCatalogEntriesToCsv(entries));
	}

	function downloadCurrentCsv() {
		const entries = rows
			.map((r) => ({
				name: r.name.trim(),
				imageUrl: (r.imageUrl ?? '').toString().trim(),
				allowedAsSource: true,
				allowedAsTarget: true
			}))
			.filter((e) => e.name.length > 0);
		downloadTextFile('ccu-ship-catalog-current.csv', shipCatalogEntriesToCsv(entries));
	}

	function openCatalogCsvPicker() {
		catalogCsvInput?.click();
	}

	function openDeckHtmlPicker() {
		deckHtmlInput?.click();
	}

	function applyImportedEntries(parsed: CcuShipCatalogEntry[], label: string) {
		const normalized = parsed.map((e) => ({
			...e,
			allowedAsSource: true,
			allowedAsTarget: true
		}));
		if (csvImportMode === 'replace') {
			rows = toRows(normalized);
			message = { type: 'success', text: `${label}: ${normalized.length} row(s) (replaced table).` };
			return;
		}
		const unnamed = rows.filter((r) => !r.name.trim());
		const map = new Map<string, Row>();
		for (const r of rows) {
			const k = r.name.trim();
			if (k) map.set(k, r);
		}
		for (const e of normalized) {
			const key = e.name.trim();
			if (!key) continue;
			const prev = map.get(key);
			if (prev) {
				prev.imageUrl = e.imageUrl ?? '';
				prev.allowedAsSource = true;
				prev.allowedAsTarget = true;
			} else {
				map.set(key, {
					_localId: crypto.randomUUID(),
					name: e.name,
					imageUrl: e.imageUrl ?? '',
					allowedAsSource: true,
					allowedAsTarget: true
				});
			}
		}
		rows = [...[...map.values()].sort((a, b) => a.name.localeCompare(b.name)), ...unnamed];
		message = { type: 'success', text: `${label}: merged ${normalized.length} row(s).` };
	}

	async function handleCatalogCsvChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement | null;
		const file = input?.files?.[0];
		if (!file) {
			catalogCsvLabel = '';
			return;
		}
		catalogCsvLabel = file.name;
		message = null;
		try {
			const text = await file.text();
			const parsed = parseShipCatalogCsv(text);
			applyImportedEntries(parsed, 'CSV');
		} catch (e) {
			message = { type: 'error', text: e instanceof Error ? e.message : 'Could not parse CSV.' };
		} finally {
			if (input) input.value = '';
		}
	}

	async function handleDeckHtmlChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement | null;
		const file = input?.files?.[0];
		if (!file) {
			deckHtmlLabel = '';
			return;
		}
		deckHtmlLabel = file.name;
		message = null;
		try {
			const text = await file.text();
			const parsed = parseObservationDeckShipListHtml(text, {
				fillFromCcuImageMap: true
			});
			if (parsed.length === 0) {
				message = {
					type: 'error',
					text: 'No ships found. Use a saved page from odeck.space (links like https://odeck.space/ships/…).'
				};
				return;
			}
			applyImportedEntries(parsed, 'Observation Deck HTML');
		} catch (e) {
			message = { type: 'error', text: e instanceof Error ? e.message : 'Could not parse HTML.' };
		} finally {
			if (input) input.value = '';
		}
	}

	async function saveAll() {
		const entries = rows
			.map((r) => ({
				name: r.name.trim(),
				imageUrl: (r.imageUrl ?? '').toString().trim(),
				allowedAsSource: true,
				allowedAsTarget: true
			}))
			.filter((e) => e.name.length > 0);
		if (entries.length === 0) {
			message = { type: 'error', text: 'Add at least one ship with a non-empty name.' };
			return;
		}
		saving = true;
		message = null;
		try {
			const result = await upsertShipCatalog(entries);
			message = { type: 'success', text: `Saved ${result.upserted ?? entries.length} ship(s).` };
			await reload();
		} catch (e) {
			message = { type: 'error', text: e instanceof Error ? e.message : 'Save failed.' };
		} finally {
			saving = false;
		}
	}

	async function removeRow(row: Row) {
		const name = row.name.trim();
		if (!name) {
			rows = rows.filter((r) => r._localId !== row._localId);
			return;
		}
		if (!confirm(`Remove "${name}" from the catalog?`)) return;
		busyDelete = row._localId;
		message = null;
		try {
			await deleteShipCatalogShip(name);
			message = { type: 'success', text: `Removed ${name}.` };
			await reload();
		} catch (e) {
			message = { type: 'error', text: e instanceof Error ? e.message : 'Delete failed.' };
		} finally {
			busyDelete = null;
		}
	}
</script>

<svelte:head>
	<title>CCU ship catalog (owner)</title>
</svelte:head>

<DashboardPageContent>
	<Card>
		<CardHeader class="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
			<div class="space-y-1">
				<CardTitle class="text-xl">CCU ship catalog</CardTitle>
				<CardDescription>
					Runtime allowlist for CCU listings. When at least one ship exists, names are enforced against this catalog.
				</CardDescription>
			</div>
			<DashboardPageActions>
				<Button type="button" variant="outline" onclick={() => goto('/u/owner/dashboard')}>Owner dashboard</Button>
				<Button type="button" variant="outline" onclick={reload} disabled={saving}>Reload from API</Button>
			</DashboardPageActions>
		</CardHeader>
	</Card>

	{#if data.catalogLoadError}
		<p class="text-destructive text-sm">{data.catalogLoadError}</p>
	{/if}

	<Card>
		<CardHeader>
			<CardTitle class="text-lg">Starter list & CSV</CardTitle>
			<CardDescription>
				Starter rows use the built-in ship image map (one pool for from/to). CSV columns:
				<code class="text-xs">name,imageUrl</code> (optional boolean columns are ignored; API always stores ships as both
				source and target).
			</CardDescription>
		</CardHeader>
		<CardContent class="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
			<Button type="button" variant="secondary" onclick={loadBuiltinDefaultsIntoEditor}>Load starter list into editor</Button>
			<Button type="button" variant="outline" onclick={downloadBuiltinCsv}>
				<Download class="mr-2 size-4" /> Download starter CSV
			</Button>
			<Button type="button" variant="outline" onclick={downloadCurrentCsv}>
				<Download class="mr-2 size-4" /> Download current table CSV
			</Button>
			<div class="flex w-full min-w-[min(100%,20rem)] flex-col gap-2 sm:w-auto">
				<div class="flex flex-wrap items-center gap-3 text-sm">
					<label class="flex cursor-pointer items-center gap-2">
						<input type="radio" name="csvImport" value="replace" bind:group={csvImportMode} />
						Import replaces table
					</label>
					<label class="flex cursor-pointer items-center gap-2">
						<input type="radio" name="csvImport" value="merge" bind:group={csvImportMode} />
						Import merges by name
					</label>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<input
						bind:this={catalogCsvInput}
						type="file"
						accept=".csv,text/csv"
						class="sr-only"
						onchange={handleCatalogCsvChange}
					/>
					<Button type="button" variant="outline" size="sm" onclick={openCatalogCsvPicker}>
						<Upload class="mr-2 size-4" /> Choose catalog CSV
					</Button>
					{#if catalogCsvLabel}
						<span class="text-muted-foreground max-w-[200px] truncate text-sm" title={catalogCsvLabel}>{catalogCsvLabel}</span>
					{/if}
				</div>
			</div>
		</CardContent>
	</Card>

	<Card>
		<CardHeader>
			<CardTitle class="text-lg">Observation Deck (odeck.space)</CardTitle>
			<CardDescription>
				Save the ship list page from <a class="underline" href="https://odeck.space/" target="_blank" rel="noopener noreferrer">odeck.space</a>
				(File → Save Page As… HTML). Import that file: we read each card’s hero image basename and set
				<code class="text-xs">https://odeck.space/ships/&lt;filename&gt;.webp</code> (same assets odeck serves live—no local
				<code class="text-xs">_files</code> upload needed).
			</CardDescription>
		</CardHeader>
		<CardContent class="flex flex-col gap-4">
			<div class="flex flex-wrap items-center gap-2">
				<input
					bind:this={deckHtmlInput}
					type="file"
					accept=".html,.htm,text/html"
					class="sr-only"
					onchange={handleDeckHtmlChange}
				/>
				<Button type="button" variant="secondary" size="sm" onclick={openDeckHtmlPicker}>
					<Upload class="mr-2 size-4" /> Choose saved Observation Deck HTML
				</Button>
				{#if deckHtmlLabel}
					<span class="text-muted-foreground max-w-[220px] truncate text-sm" title={deckHtmlLabel}>{deckHtmlLabel}</span>
				{/if}
			</div>
			<p class="text-muted-foreground text-xs">
				Uses the same replace / merge mode as CSV above. Parser finds <code class="text-xs">https://odeck.space/ships/…</code> links and maps
				each card’s hero <code class="text-xs">src</code> basename to <code class="text-xs">https://odeck.space/ships/&lt;basename&gt;</code>.
			</p>
		</CardContent>
	</Card>

	<Card>
		<CardHeader>
			<CardTitle class="flex items-center gap-2 text-lg">
				<Ship class="size-4" />
				Ships
			</CardTitle>
			<CardDescription>
				One ship list: names + image URLs. Searchable picker includes built-in ship names and every name already in the table.
				Save pushes all rows to the API (upsert by ship name).
			</CardDescription>
			<div class="flex flex-wrap items-center gap-2 pt-2">
				<Badge variant={data.catalog?.enforced ? 'default' : 'secondary'}>
					{data.catalog?.enforced ? 'Enforcement on (non-empty catalog)' : 'Enforcement off (empty catalog)'}
				</Badge>
			</div>
		</CardHeader>
		<CardContent class="space-y-4">
			<div class="flex flex-wrap gap-2">
				<Button type="button" variant="secondary" size="sm" onclick={addRow}>
					<Plus class="mr-1 size-4" /> Add row
				</Button>
				<Button type="button" onclick={saveAll} disabled={saving}>
					{#if saving}<Loader2 class="mr-2 size-4 animate-spin" />{/if}
					<Save class="mr-2 size-4" /> Save to API
				</Button>
			</div>

			{#if message}
				<p class={message.type === 'error' ? 'text-destructive text-sm' : 'text-sm text-green-600 dark:text-green-400'}>
					{message.text}
				</p>
			{/if}

			<div class="space-y-4">
				{#each rows as row (row._localId)}
					<div class="bg-muted/40 grid gap-3 rounded-lg border p-4 md:grid-cols-12 md:items-end">
						<div class="space-y-2 md:col-span-3">
							<Label for="ship-{row._localId}">Name</Label>
							<ShipNameSearchSelect
								id="ship-{row._localId}"
								bind:value={row.name}
								options={namePickerOptions}
								excludeNames={namesUsedByOtherRows(row)}
								placeholder="Search or pick ship…"
								searchPlaceholder="Search ships…"
								emptyListLabel="ships"
							/>
						</div>
						<div class="space-y-2 md:col-span-7">
							<Label for="img-{row._localId}">Image URL</Label>
							<Input id="img-{row._localId}" bind:value={row.imageUrl} placeholder="https://…" />
						</div>
						<div class="flex md:col-span-2 md:justify-end">
							<Button
								type="button"
								variant="outline"
								size="sm"
								class="text-destructive"
								disabled={busyDelete === row._localId}
								onclick={() => removeRow(row)}
							>
								{#if busyDelete === row._localId}
									<Loader2 class="size-4 animate-spin" />
								{:else}
									<Trash2 class="size-4" />
								{/if}
							</Button>
						</div>
					</div>
				{:else}
					<p class="text-muted-foreground text-sm">No ships yet. Add a row, load the starter list, import CSV, or import Observation Deck HTML.</p>
				{/each}
			</div>
		</CardContent>
	</Card>
</DashboardPageContent>
