<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageData } from './$types';
	import { rosterStore } from '$lib/stores/rosterStore';
	import { Page, PageBody, PageSection, PageState, PageToolbar } from '$lib/components/page';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { CheckCircle2, AlertCircle, Loader2, Share2 } from 'lucide-svelte';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Switch } from '$lib/components/ui/switch';
	import RoleMultiSelect from '$lib/components/ui/RoleMultiSelect.svelte';
	import ImageUploadZone from '$lib/components/ImageUploadZone.svelte';
	import RosterShowcaseCard from '$lib/components/roster/RosterShowcaseCard.svelte';
	import type { RosterShowcaseCardData } from '$lib/components/roster/RosterShowcaseCard.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Trash2, GripVertical } from 'lucide-svelte';

	interface RosterOption {
		id: string;
		name: string;
		archived: boolean;
		template?: boolean;
		draft?: boolean;
		startTime?: number;
		signedUpCount?: number;
		attendedCount?: number | null;
		durationSeconds?: number | null;
		description?: string | null;
		mediaUrl?: string | null;
	}

	interface RosterEntry {
		rosterId: string;
		showCount: boolean;
		showDuration: boolean;
		showDate: boolean;
	}

	function snippet(s: string | null | undefined, max: number): string {
		if (s == null || typeof s !== 'string') return '';
		const t = s.replace(/\s+/g, ' ').trim();
		return t.length <= max ? t : t.slice(0, max - 3) + '...';
	}

	function rosterToOption(r: any, archived: boolean): RosterOption {
		const id = r?.snowflakeID ?? r?.object_id ?? r?.id ?? '';
		return {
			id: String(id),
			name: r?.name ?? '',
			archived,
			template: !!r?.template,
			draft: !!r?.draft,
			startTime: typeof r?.startTime === 'number' ? r.startTime : undefined,
			signedUpCount: typeof r?.signedUpCount === 'number' ? r.signedUpCount : undefined,
			attendedCount: archived && typeof r?.attendedCount === 'number' ? r.attendedCount : undefined,
			durationSeconds: archived && typeof r?.durationSeconds === 'number' ? r.durationSeconds : undefined,
			description: r?.description != null ? snippet(r.description, 200) : null,
			mediaUrl: r?.mediaUrl ?? null
		};
	}

	let { data, formAction }: { data: PageData; formAction: import('@sveltejs/kit').Action } = $props();

	let pageTitle = $state(data.showcaseConfig?.pageTitle ?? '');
	let pageDescription = $state(data.showcaseConfig?.pageDescription ?? '');
	let logoUrl = $state(data.showcaseConfig?.logoUrl ?? '');
	let rosterEntries = $state<RosterEntry[]>(
		data.showcaseConfig?.rosters?.map((r) => ({
			rosterId: r.rosterId,
			showCount: r.showCount,
			showDuration: r.showDuration,
			showDate: r.showDate ?? false
		})) ?? []
	);
	let selectedRosterIds = $state<string[]>(
		(data.showcaseConfig?.rosters ?? []).map((r) => r.rosterId).filter(Boolean)
	);

	let saveStatus = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let saveError = $state('');
	let embedDialogOpen = $state(false);
	let embedCopied = $state(false);

	/** Rosters referenced by showcase config but missing from the paginated store list (list is capped at 200) or unnamed in store. */
	let fetchedShowcaseExtras = $state<Record<string, RosterOption>>({});
	let showcaseExtrasLoading = $state(false);

	const serverId = $derived(data.serverId ?? '');

	function hasRosterRowId(r: any): boolean {
		const id = r?.snowflakeID ?? r?.object_id ?? r?.id;
		return id != null && String(id).trim() !== '';
	}

	// Roster options from rosterStore (same server as layout; store is loaded by roster layout)
	const rosterOptions = $derived.by((): RosterOption[] => {
		const store = $rosterStore;
		if (!serverId) return [];
		const storeMatches = store.serverId === serverId;
		const base: RosterOption[] = storeMatches
			? [
					...[...store.linkedRosters, ...store.draftRosters, ...store.templateRosters]
						.filter(hasRosterRowId)
						.map((r) => rosterToOption(r, false)),
					...(store.archivedRosters ?? [])
						.filter(hasRosterRowId)
						.map((r) => rosterToOption(r, true))
				]
			: [];
		const byId = new Map(base.map((o) => [o.id, o]));
		for (const [id, opt] of Object.entries(fetchedShowcaseExtras)) {
			if (id && opt) byId.set(id, opt);
		}
		return Array.from(byId.values());
	});

	let showcaseFetchSeq = 0;
	let prevShowcaseServerId = '';
	$effect(() => {
		const sid = serverId;
		const entries = rosterEntries;
		const store = $rosterStore;

		if (sid !== prevShowcaseServerId) {
			prevShowcaseServerId = sid;
			fetchedShowcaseExtras = {};
		}

		const needed = [...new Set(entries.map((e) => String(e.rosterId ?? '').trim()).filter(Boolean))];
		if (!sid || needed.length === 0) {
			fetchedShowcaseExtras = {};
			showcaseExtrasLoading = false;
			return;
		}

		const storeMatches = store.serverId === sid;
		const inStoreIds = new Set<string>();
		if (storeMatches) {
			for (const r of [
				...store.linkedRosters,
				...store.draftRosters,
				...store.templateRosters,
				...(store.archivedRosters ?? [])
			]) {
				if (!hasRosterRowId(r)) continue;
				const id = String(r.snowflakeID ?? r.object_id ?? r.id).trim();
				inStoreIds.add(id);
			}
		}

		const pruned: Record<string, RosterOption> = {};
		for (const id of needed) {
			if (fetchedShowcaseExtras[id]) pruned[id] = fetchedShowcaseExtras[id];
		}

		const toFetch = needed.filter((id) => !inStoreIds.has(id) && !pruned[id]);
		if (toFetch.length === 0) {
			showcaseExtrasLoading = false;
			if (Object.keys(pruned).length !== Object.keys(fetchedShowcaseExtras).length) {
				fetchedShowcaseExtras = pruned;
			}
			return;
		}

		const seq = ++showcaseFetchSeq;
		let cancelled = false;
		showcaseExtrasLoading = true;

		void (async () => {
			const merged: Record<string, RosterOption> = { ...pruned };
			try {
				for (const id of toFetch) {
					if (cancelled || seq !== showcaseFetchSeq) return;
					try {
						let row = await rosterStore.getRoster(id, sid);
						let arch = false;
						if (!row) {
							row = await rosterStore.getArchivedRoster(id, sid);
							arch = true;
						}
						if (row) {
							merged[id] = rosterToOption(row, arch || !!row.archived);
						}
					} catch {
						// keep slot empty; UI shows not found if still missing
					}
				}
				if (!cancelled && seq === showcaseFetchSeq) {
					fetchedShowcaseExtras = merged;
				}
			} finally {
				if (seq === showcaseFetchSeq) {
					showcaseExtrasLoading = false;
				}
			}
		})();

		return () => {
			cancelled = true;
		};
	});
	const canManageShowcase = $derived(data.canManageShowcase ?? false);

	const hasChanges = $derived(
		pageTitle !== (data.showcaseConfig?.pageTitle ?? '') ||
			pageDescription !== (data.showcaseConfig?.pageDescription ?? '') ||
			logoUrl !== (data.showcaseConfig?.logoUrl ?? '') ||
			JSON.stringify(rosterEntries) !== JSON.stringify(data.showcaseConfig?.rosters ?? [])
	);

	const MAX_SHOWCASE_ROSTERS = 8;
	// Sync multi-select selection to roster entries (preserve options, clamp to max)
	$effect(() => {
		const invalid = ['DEFAULT_VALUE', '', 'unknown', 'null', 'undefined'];
		const ids = selectedRosterIds
			.filter((id) => id && !invalid.includes(id))
			.slice(0, MAX_SHOWCASE_ROSTERS);
		const currentIds = rosterEntries.map((e) => e.rosterId);
		if (JSON.stringify(ids) === JSON.stringify(currentIds)) return;
		rosterEntries = ids.map((id) => {
			const old = rosterEntries.find((e) => String(e.rosterId) === String(id));
			const opt = rosterOptions.find((o) => String(o.id) === String(id));
			return old
				? { ...old }
				: {
						rosterId: id,
						showCount: true,
						showDuration: opt?.archived ?? false,
						showDate: false
					};
		});
		const validCount = selectedRosterIds.filter((id) => id && !invalid.includes(id)).length;
		if (validCount > MAX_SHOWCASE_ROSTERS) {
			selectedRosterIds = [...ids];
		}
	});

	function setShowCount(index: number, value: boolean) {
		const next = [...rosterEntries];
		next[index] = { ...next[index], showCount: value };
		rosterEntries = next;
	}

	function setShowDuration(index: number, value: boolean) {
		const next = [...rosterEntries];
		next[index] = { ...next[index], showDuration: value };
		rosterEntries = next;
	}

	function setShowDate(index: number, value: boolean) {
		const next = [...rosterEntries];
		next[index] = { ...next[index], showDate: value };
		rosterEntries = next;
	}

	function formatRosterLabel(o: {
		name: string;
		archived?: boolean;
		template?: boolean;
		startTime?: number;
		signedUpCount?: number;
		attendedCount?: number | null;
	}): string {
		const displayName = o.template ? `${o.name} (template)` : o.name;
		const parts: string[] = [displayName];
		if (o.startTime != null) {
			parts.push(
				new Date(o.startTime * 1000).toLocaleDateString(undefined, {
					month: 'short',
					day: 'numeric',
					year: 'numeric'
				})
			);
		}
		if (o.archived && o.attendedCount != null) {
			parts.push(`${o.attendedCount} attended`);
		} else if (!o.archived && o.signedUpCount != null) {
			parts.push(`${o.signedUpCount} signed up`);
		}
		return parts.join(' · ');
	}

	const rosterSelectOptions = $derived(
		rosterOptions.map((o) => ({
			object_id: o.id,
			object_name: formatRosterLabel(o)
		}))
	);

	// Preview cards for the config page (same shape as embed)
	const previewCards = $derived.by((): RosterShowcaseCardData[] => {
		const out: RosterShowcaseCardData[] = [];
		for (const entry of rosterEntries) {
			const opt = rosterOptions.find((o) => String(o.id) === String(entry.rosterId));
			if (!opt) continue;
			const count =
				entry.showCount && (opt.archived ? opt.attendedCount != null : opt.signedUpCount != null)
					? (opt.archived ? opt.attendedCount : opt.signedUpCount) ?? undefined
					: undefined;
			const durationSeconds =
				entry.showDuration && opt.durationSeconds != null ? opt.durationSeconds : undefined;
			out.push({
				rosterId: opt.id,
				name: opt.name,
				description: opt.description ?? undefined,
				mediaUrls: opt.mediaUrl ? [opt.mediaUrl] : undefined,
				count: count ?? undefined,
				fromArchive: opt.archived,
				durationSeconds,
				startTime: opt.startTime,
				showDate: entry.showDate
			});
		}
		return out;
	});

	function removeRosterFromList(rosterId: string) {
		selectedRosterIds = selectedRosterIds.filter((id) => id !== rosterId && id !== 'DEFAULT_VALUE');
		if (selectedRosterIds.length === 0) selectedRosterIds = [];
	}

	// Drag-and-drop reorder (order matches public page)
	let draggedCardIndex = $state<number | null>(null);
	function handleCardDragStart(_e: DragEvent, index: number) {
		draggedCardIndex = index;
	}
	function handleCardDragOver(e: DragEvent) {
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
	}
	function handleCardDrop(e: DragEvent, dropIndex: number) {
		e.preventDefault();
		if (draggedCardIndex === null || draggedCardIndex === dropIndex) {
			draggedCardIndex = null;
			return;
		}
		const next = [...rosterEntries];
		const [removed] = next.splice(draggedCardIndex, 1);
		const insertIndex = dropIndex > draggedCardIndex ? dropIndex - 1 : dropIndex;
		next.splice(insertIndex, 0, removed);
		rosterEntries = next;
		selectedRosterIds = next.map((entry) => entry.rosterId);
		draggedCardIndex = null;
	}
	function handleCardDragEnd() {
		draggedCardIndex = null;
	}

	const embedBaseUrl = $derived(typeof window !== 'undefined' ? window.location.origin : '');
	const EMBED_THEMES = ['light', 'dark', 'grey', 'classic', 'league'] as const;
	let embedTheme = $state<(typeof EMBED_THEMES)[number]>('light');
	const listUrl = $derived(`${embedBaseUrl}/embed/${embedTheme}/rosters/${serverId}`);

	async function copyEmbed() {
		try {
			await navigator.clipboard.writeText(listUrl);
			embedCopied = true;
			setTimeout(() => (embedCopied = false), 2000);
		} catch (_) {}
	}

	async function copyIframe() {
		const code = `<iframe src="${listUrl}" width="100%" height="600" frameborder="0" title="Roster showcase"></iframe>`;
		try {
			await navigator.clipboard.writeText(code);
			embedCopied = true;
			setTimeout(() => (embedCopied = false), 2000);
		} catch (_) {}
	}
</script>

<svelte:head>
	<title>Roster Showcase - {(data.server as any)?.object_name ?? data.serverId}</title>
</svelte:head>

<Page>
	<PageToolbar>
		{#if canManageShowcase}
			<div class="flex items-center gap-2 text-sm text-muted-foreground">
				{#if saveStatus === 'saving'}
					<Loader2 class="h-4 w-4 animate-spin" />
					Saving...
				{:else if saveStatus === 'saved'}
					<CheckCircle2 class="h-4 w-4 text-success" />
					Saved
				{:else if saveStatus === 'error'}
					<AlertCircle class="h-4 w-4 text-destructive" />
					{saveError}
				{:else if hasChanges}
					<AlertCircle class="h-4 w-4 text-warning" />
					Unsaved changes
				{:else}
					<CheckCircle2 class="h-4 w-4 text-muted-foreground" />
					No changes made
				{/if}
			</div>
		{/if}
		{#snippet actions()}
			{#if canManageShowcase}
				<Button variant="outline" size="sm" onclick={() => (embedDialogOpen = true)}>
					<Share2 class="h-4 w-4 mr-1" />
					Embed & share
				</Button>
				<form
					action="?/update"
					method="POST"
					use:enhance={() => {
						saveStatus = 'saving';
						saveError = '';
						return async ({ result }) => {
							const data = result.type === 'success' ? (result as { data?: { success?: boolean; error?: string } }).data : undefined;
							if (data?.success) {
								saveStatus = 'saved';
								setTimeout(() => (saveStatus = 'idle'), 2000);
							} else {
								saveStatus = 'error';
								saveError = data?.error ?? 'Save failed';
							}
						};
					}}>
					<input type="hidden" name="pageTitle" value={pageTitle} />
					<input type="hidden" name="pageDescription" value={pageDescription} />
					<input type="hidden" name="logoUrl" value={logoUrl} />
					<input type="hidden" name="rosters" value={JSON.stringify(rosterEntries)} />
					<Button type="submit" size="sm" disabled={saveStatus === 'saving' || !hasChanges}>
						{saveStatus === 'saving' ? 'Saving...' : 'Save'}
					</Button>
				</form>
			{/if}
		{/snippet}
	</PageToolbar>

	{#if !canManageShowcase}
		<PageBody>
			<PageState variant="empty" title="No permission" message="You don't have permission to manage the roster showcase." />
		</PageBody>
	{:else}
		<PageBody>
			<PageSection title="Page details">
					<div class="grid gap-2">
						<Label for="pageTitle">Page title (optional)</Label>
						<Input id="pageTitle" type="text" bind:value={pageTitle} placeholder="e.g. Our Events" class="max-w-md" />
					</div>
					<div class="grid gap-2">
						<Label for="pageDescription">Page description (optional)</Label>
						<Input
							id="pageDescription"
							type="text"
							bind:value={pageDescription}
							placeholder="Short copy for the public page"
							class="max-w-md"
						/>
					</div>
			</PageSection>
			<PageSection title="Banner image">
					<div class="grid gap-2">
						<p class="text-sm text-muted-foreground">Upload a banner for the public showcase page, or paste a URL below.</p>
						{#if logoUrl}
							<div class="flex flex-wrap items-start gap-3">
								<img src={logoUrl} alt="Banner preview" class="max-h-24 rounded-lg object-contain border" />
								<Button type="button" variant="outline" size="sm" onclick={() => (logoUrl = '')}>
									Remove banner
								</Button>
							</div>
						{/if}
						<ImageUploadZone
							endpoint="showcaseBanner"
							hint="Upload one image (banner or logo)"
							label="Drop banner here or click to choose"
							onComplete={(files) => {
								if (files[0]?.ufsUrl) logoUrl = files[0].ufsUrl;
							}}
						/>
						<div class="grid gap-1">
							<Label for="logoUrl" class="text-muted-foreground text-xs">Or paste image URL</Label>
							<Input id="logoUrl" type="url" bind:value={logoUrl} placeholder="https://…" class="max-w-md" />
						</div>
					</div>

			</PageSection>
			<PageSection title="Rosters to show (max {MAX_SHOWCASE_ROSTERS})">
				<div>
						<p class="text-sm text-muted-foreground mt-1">
							Select rosters below. Each card shows how it will look on the public page; use the toggles to show or hide count, duration, and date.
						</p>
						<div class="mt-4 space-y-4">
							<RoleMultiSelect
								options={rosterSelectOptions}
								bind:selectedValues={selectedRosterIds}
								placeholder="Select rosters…"
								itemLabel="rosters"
								searchPlaceholder="Search rosters..."
								hideSelectedBadges={true}
								max={MAX_SHOWCASE_ROSTERS}
								class="max-w-md"
							/>
							{#if rosterEntries.length > 0}
								<p class="text-sm text-muted-foreground">Drag the grip to reorder; order is used on the public page.</p>
								<div class="showcase-config-grid">
									{#each rosterEntries as entry, i (entry.rosterId)}
										{@const card = previewCards.find((c) => String(c.rosterId) === String(entry.rosterId))}
										{@const opt = rosterOptions.find((o) => String(o.id) === String(entry.rosterId))}
										{@const isArchived = opt?.archived ?? false}
										<div
											class="roster-showcase-config-card flex flex-col rounded-lg border border-border overflow-hidden bg-card min-h-0 relative"
											class:opacity-50={draggedCardIndex === i}
											role="group"
											aria-label="Roster card slot"
											ondragover={handleCardDragOver}
											ondrop={(e) => handleCardDrop(e, i)}
										>
											<div class="relative flex-1 min-h-0 flex flex-col">
												<div
													class="config-card-drag-handle absolute top-2 left-2 z-10 cursor-grab active:cursor-grabbing touch-none p-1.5 text-muted-foreground hover:text-foreground bg-card/90 hover:bg-muted border border-border rounded shadow-sm"
													draggable="true"
													ondragstart={(e) => handleCardDragStart(e, i)}
													ondragend={handleCardDragEnd}
													title="Drag to reorder"
													role="button"
													tabindex="0"
													onkeydown={(e) => {
														if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
													}}
												>
													<GripVertical class="size-4" />
												</div>
												{#if card}
													<RosterShowcaseCard {card} hideDateSubtitle={true} class="flex-1 rounded-b-none border-0" />
												{:else if showcaseExtrasLoading && entry.rosterId}
													<div class="flex-1 p-4 text-muted-foreground text-sm flex items-center gap-2">
														<Loader2 class="size-4 shrink-0 animate-spin" aria-hidden="true" />
														<span>Loading roster…</span>
													</div>
												{:else}
													<div class="flex-1 p-4 text-muted-foreground text-sm">Roster not found (may have been deleted)</div>
												{/if}
											</div>
											<div class="border-t bg-muted/30 shrink-0">
												<div class="flex flex-wrap items-center gap-2 px-3 pt-2 pb-1.5 text-sm">
													{#if opt?.startTime != null}
														<span class="text-muted-foreground">
															{new Date(opt.startTime * 1000).toLocaleDateString(undefined, {
																month: 'short',
																day: 'numeric',
																year: 'numeric'
															})}
														</span>
													{/if}
													{#if opt?.archived && opt.attendedCount != null}
														<Badge variant="secondary" class="text-xs font-normal">{opt.attendedCount} attended</Badge>
													{:else if opt?.signedUpCount != null}
														<Badge variant="secondary" class="text-xs font-normal">{opt.signedUpCount} signed up</Badge>
													{/if}
													{#if opt?.archived}
														<Badge variant="outline" class="text-xs font-normal">Archived</Badge>
													{:else if opt?.template}
														<Badge variant="outline" class="text-xs font-normal">Template</Badge>
													{:else if opt?.draft}
														<Badge variant="outline" class="text-xs font-normal">Draft</Badge>
													{:else}
														<Badge variant="outline" class="text-xs font-normal">Linked</Badge>
													{/if}
												</div>
												<div class="flex flex-wrap items-center gap-3 px-3 pb-3 pt-0 text-sm">
													<label class="flex items-center gap-1.5">
														<Switch checked={entry.showCount} onCheckedChange={(v) => setShowCount(i, !!v)} />
														<span>Count</span>
													</label>
													<label class="flex items-center gap-1.5" class:opacity-60={!isArchived} title={!isArchived ? 'Only for archived rosters' : ''}>
														<Switch
															checked={entry.showDuration}
															onCheckedChange={(v) => setShowDuration(i, !!v)}
															disabled={!isArchived}
														/>
														<span>Duration</span>
													</label>
													<label class="flex items-center gap-1.5">
														<Switch checked={entry.showDate} onCheckedChange={(v) => setShowDate(i, !!v)} />
														<span>Date</span>
													</label>
													<Button type="button" variant="ghost" size="icon" class="size-8 text-destructive hover:text-destructive ml-auto" onclick={() => removeRosterFromList(entry.rosterId)} title="Remove from showcase">
														<Trash2 class="size-4" />
													</Button>
												</div>
											</div>
										</div>
									{/each}
								</div>
							{/if}
						</div>
					</div>
			</PageSection>
		</PageBody>
	{/if}
</Page>

<!-- Embed & share dialog -->
<Dialog.Root bind:open={embedDialogOpen}>
	<Dialog.Content class="!max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Embed & share</Dialog.Title>
			<Dialog.Description>
				Share the public roster showcase. Use the link or embed code below.
			</Dialog.Description>
		</Dialog.Header>
		<div class="space-y-3">
			<div>
				<Label class="text-xs text-muted-foreground">Theme</Label>
				<select
					class="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
					bind:value={embedTheme}
				>
					{#each EMBED_THEMES as t}
						<option value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
					{/each}
				</select>
			</div>
			<div>
				<Label class="text-xs text-muted-foreground">Public link</Label>
				<div class="flex gap-2 mt-1">
					<Input type="text" readonly value={listUrl} class="font-mono text-sm" />
					<Button variant="outline" size="sm" onclick={copyEmbed}>{embedCopied ? 'Copied!' : 'Copy'}</Button>
				</div>
			</div>
			<div>
				<Label class="text-xs text-muted-foreground">Iframe code</Label>
				<div class="flex gap-2 mt-1">
					<Input type="text" readonly value={`<iframe src="${listUrl}" ...></iframe>`} class="font-mono text-xs" />
					<Button variant="outline" size="sm" onclick={copyIframe}>{embedCopied ? 'Copied!' : 'Copy code'}</Button>
				</div>
			</div>
		</div>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (embedDialogOpen = false)}>Close</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<style>
	/* Same 4-wide grid as public embed page */
	.showcase-config-grid {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 1.25rem;
	}
	@media (max-width: 768px) {
		.showcase-config-grid {
			grid-template-columns: repeat(2, 1fr);
		}
	}
	@media (max-width: 400px) {
		.showcase-config-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
