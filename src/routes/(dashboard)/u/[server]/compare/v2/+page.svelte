<script lang="ts">
	import type { PageData } from './$types';
	import { onMount } from 'svelte';
	import {
		initCompareLogic,
		compareRows,
		compareFetching,
		compareError,
		searchQuery,
		statusFilter,
		orgStatusFilter,
		visibilityFilter,
		STATUS_FILTER_OPTIONS,
		ORG_FILTER_OPTIONS,
		VISIBILITY_FILTER_OPTIONS,
		ignoreInactive,
		sortColumn,
		sortDirection,
		selectedRowKeys,
		getRowKey,
		setRankLoadingRowKey,
		setRankMessage,
		kickLoadingRowKey,
		kickMessage,
		bulkRankChoice,
		bulkRankUpdating,
		bulkKickUpdating,
		extensionFetching,
		extensionMessage,
		isUpdatingNicknames,
		updateError,
		updateSuccess,
		runCompare,
		fetchAdminHtmlFromExtension,
		setRankOnRsi,
		kickFromRsi,
		kickDiscordOnlyMember,
		bulkSetRankOnRsi,
		bulkKickFromRsi,
		bulkKickDiscordOnly,
		bulkUpdateNicknames,
		toggleSort,
		toggleRowSelection,
		toggleSelectAllRows,
		clearSelection,
		checkAutoFetch,
		loadCompareCache,
		lastCompareRunAt,
		compareConfigTimestamps,
		relativeTimeTick,
		getRoleIdByName,
		canBotChangeNickname,
		filteredAndSortedData,
		unifiedTotalCount,
		unifiedPerfectCount,
		unifiedRoleMismatchCount,
		unifiedNameMismatchCount,
		unifiedRsiOnlyCount,
		unifiedDiscordOnlyCount,
		sortedRankEntries,
		sortedRoleEntriesForSetDiscordRole,
		showSelectionColumn,
		canSetRankOnRsi,
		setDiscordRole,
		setDiscordRoleLoadingRowKey,
		setDiscordRoleMessage,
		bulkAddDiscordRole,
		bulkSetDiscordRoleToSuggested,
		bulkSetRankAndDiscordToSuggested,
		bulkDiscordRoleUpdating,
		bulkDiscordRoleAddChoice,
		selectedDiscordRoleAddCount,
		selectedDiscordRoleRemoveCount,
		selectedSetDiscordRoleToSuggestedCount,
		selectedSetRankAndDiscordToSuggestedCount,
		selectedCount,
		selectedSetRankCount,
		selectedKickCount,
		selectedDiscordOnlyKickCount,
		selectedSuggestedRankCount,
		selectedNicknameCount,
		bulkSetSuggestedRankOnRsiForSelected,
		nicknameUpdateMap,
		blockedByRoleCount
	} from '$lib/compare/compareLogic';
	import { rsiExtensionInstalled, checkRsiExtension } from '$lib/stores/rsiExtension';
	import { Page, PageToolbar, PageState, Callout } from '$lib/components/page';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Switch } from '$lib/components/ui/switch';
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
	import {
		DropdownMenu,
		DropdownMenuContent,
		DropdownMenuItem,
		DropdownMenuTrigger
	} from '$lib/components/ui/dropdown-menu';
	import { Popover, PopoverContent, PopoverTrigger } from '$lib/components/ui/popover';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { Label } from '$lib/components/ui/label';
	import { ScrollArea } from '$lib/components/ui/scroll-area';
	import { ArrowUpDown, Search, Upload, CheckCircle2, AlertTriangle, X, Loader2, ChevronDown, PanelRight } from 'lucide-svelte';
	import * as Sheet from '$lib/components/ui/sheet';
	import type { CompareTableRow } from '$lib/compare/compareTypes';
	import { cn } from '$lib/utils.js';

	export let data: PageData;

	let detailRowKey: string | null = null;

	$: detailRow =
		detailRowKey != null
			? $filteredAndSortedData.find((r: CompareTableRow) => getRowKey(r) === detailRowKey) ?? null
			: null;

	onMount(() => {
		initCompareLogic(data);
		loadCompareCache(serverId);
		checkRsiExtension();
		checkAutoFetch();
		// Tick every 60s so "X min ago" strings update (real timestamps stay the same)
		const interval = setInterval(() => relativeTimeTick.set(Date.now()), 60_000);
		return () => clearInterval(interval);
	});

	function formatLastRun(ms: number | null, now?: number): string {
		if (ms == null) return '';
		const t = now ?? Date.now();
		const sec = Math.floor((t - ms) / 1000);
		if (sec < 60) return 'Your last run: just now';
		if (sec < 3600) return `Your last run: ${Math.floor(sec / 60)} min ago`;
		if (sec < 86400) return `Your last run: ${Math.floor(sec / 3600)} hr ago`;
		return `Your last run: ${Math.floor(sec / 86400)} d ago`;
	}

	function formatAgo(ms: number | null | undefined, label: string, now?: number): string {
		if (ms == null || ms <= 0) return '';
		const t = now ?? Date.now();
		const sec = Math.floor((t - ms) / 1000);
		if (sec < 60) return `${label}: just now`;
		if (sec < 3600) return `${label}: ${Math.floor(sec / 60)} min ago`;
		if (sec < 86400) return `${label}: ${Math.floor(sec / 3600)} hr ago`;
		return `${label}: ${Math.floor(sec / 86400)} d ago`;
	}

	const serverId = (data.server as any)?.object_id || data.serverId;

	const statusLabels: Record<string, string> = {
		perfect: 'Perfect',
		'role-mismatch': 'Wrong role',
		'name-mismatch': 'Similar',
		'rsi-only': 'RSI only',
		'discord-only': 'Discord only'
	};
	const orgLabels: Record<string, string> = { main: 'Main', affiliate: 'Affiliate' };
	const visibilityLabels: Record<string, string> = { visible: 'Visible', hidden: 'Hidden', redacted: 'Redacted' };

	function toggleStatus(v: string) {
		statusFilter.update((s) => {
			const next = new Set(s);
			if (next.has(v)) next.delete(v);
			else next.add(v);
			return next;
		});
	}
	function selectAllStatus() {
		statusFilter.set(new Set(STATUS_FILTER_OPTIONS));
	}
	function deselectAllStatus() {
		statusFilter.set(new Set());
	}
	function toggleOrg(v: string) {
		orgStatusFilter.update((s) => {
			const next = new Set(s);
			if (next.has(v)) next.delete(v);
			else next.add(v);
			return next;
		});
	}
	function selectAllOrg() {
		orgStatusFilter.set(new Set(ORG_FILTER_OPTIONS));
	}
	function deselectAllOrg() {
		orgStatusFilter.set(new Set());
	}
	function toggleVisibility(v: string) {
		visibilityFilter.update((s) => {
			const next = new Set(s);
			if (next.has(v)) next.delete(v);
			else next.add(v);
			return next;
		});
	}
	function selectAllVisibility() {
		visibilityFilter.set(new Set(VISIBILITY_FILTER_OPTIONS));
	}
	function deselectAllVisibility() {
		visibilityFilter.set(new Set());
	}
	function clearFilters() {
		selectAllStatus();
		selectAllOrg();
		selectAllVisibility();
	}

	$: hasAnySelection = $selectedCount > 0;
	$: filtersApplied =
		$statusFilter.size < STATUS_FILTER_OPTIONS.length ||
		$orgStatusFilter.size < ORG_FILTER_OPTIONS.length ||
		$visibilityFilter.size < VISIBILITY_FILTER_OPTIONS.length;
</script>

<svelte:head>
	<title>RSI Compare (v2) – {data.site?.brandName ?? 'Cool Bot'}</title>
</svelte:head>

<Page>
	<PageToolbar>
		<p class="text-xs text-muted-foreground">
					{#if $lastCompareRunAt != null}
						<span class="ml-1.5 text-xs text-muted-foreground/80">{formatLastRun($lastCompareRunAt, $relativeTimeTick)}</span>
					{/if}
					{#if $compareConfigTimestamps.storedRosterAt}
						<span class="ml-1.5 text-xs text-muted-foreground/80">| {formatAgo($compareConfigTimestamps.storedRosterAt, 'Roster updated', $relativeTimeTick)}</span>
					{/if}
					{#if $compareConfigTimestamps.storedHtmlAt}
						<span class="ml-1.5 text-xs text-muted-foreground/80">| {formatAgo($compareConfigTimestamps.storedHtmlAt, 'HTML uploaded', $relativeTimeTick)}</span>
					{/if}
		</p>
		{#snippet actions()}
				<!-- Inline action status (left of Extension ready so buttons don't shift) -->
				{#if $bulkRankUpdating || $bulkKickUpdating || $bulkDiscordRoleUpdating || $setRankLoadingRowKey || $kickLoadingRowKey || $setDiscordRoleLoadingRowKey}
					<span class="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
						<Loader2 class="h-3.5 w-3.5 animate-spin shrink-0" />
						{$bulkKickUpdating ? 'Kicking…' : 'Updating…'}
					</span>
				{:else if $setRankMessage || $kickMessage || $setDiscordRoleMessage || $updateSuccess || $updateError}
					{@const isSuccess = ($setRankMessage && ($setRankMessage.startsWith('Rank updated') || $setRankMessage.startsWith('Updated'))) || ($kickMessage && $kickMessage.startsWith('Kicked')) || $setDiscordRoleMessage || $updateSuccess}
					{@const msg = $setRankMessage || $kickMessage || $setDiscordRoleMessage || $updateSuccess || $updateError}
					<span
						class="inline-flex items-center gap-1.5 text-xs {isSuccess ? 'text-success' : 'text-destructive'}"
					>
						{#if isSuccess}
							<CheckCircle2 class="h-3.5 w-3.5 shrink-0" />
						{:else}
							<AlertTriangle class="h-3.5 w-3.5 shrink-0" />
						{/if}
						<span>{msg}</span>
						<button
							type="button"
							class="ml-0.5 rounded p-0.5 opacity-70 hover:opacity-100"
							onclick={() => { setRankMessage.set(''); kickMessage.set(''); setDiscordRoleMessage.set(''); updateSuccess.set(''); updateError.set(''); }}
							aria-label="Dismiss"
						>
							<X class="h-3 w-3" />
						</button>
					</span>
				{/if}
				{#if $rsiExtensionInstalled === true}
					<span class="text-xs text-muted-foreground flex items-center gap-1.5">
						<span class="h-2 w-2 rounded-full bg-success"></span>
						Extension ready
					</span>
				{:else if $rsiExtensionInstalled === false}
					<span class="text-xs text-muted-foreground">Extension not detected</span>
				{/if}
				<Button
					variant="outline"
					size="sm"
					disabled={$extensionFetching || $rsiExtensionInstalled !== true}
					onclick={fetchAdminHtmlFromExtension}
				>
					{#if $extensionFetching}
						<span class="animate-pulse">Uploading…</span>
					{:else}
						<Upload class="h-4 w-4 mr-2" />
						Refresh via extension
					{/if}
				</Button>
				<Button size="sm" disabled={$compareFetching || !serverId} onclick={runCompare}>
						{#if $compareFetching}
							<span class="animate-pulse">Running…</span>
						{:else}
							Run Compare
						{/if}
					</Button>
		{/snippet}
	</PageToolbar>

	<!-- Scrollable content area (fills remaining height, like KB/workflow editor) -->
	<div class="flex-1 min-h-0 flex flex-col overflow-hidden px-4 py-4">
		<div class="flex-1 min-h-0 overflow-y-auto overflow-x-hidden space-y-4">
		{#if $compareError}
			<Callout variant="danger">{$compareError}</Callout>
		{/if}

		{#if $compareRows.length === 0 && !$compareFetching}
			<!-- Empty state -->
			<PageState variant="empty" title="No compare results yet" message="Run Compare to sync Discord with your RSI org.">
				<Button disabled={!serverId} onclick={runCompare}>Run Compare</Button>
			</PageState>
		{:else}
			<!-- Stats strip -->
			<div class="flex flex-wrap items-center gap-4 py-2 px-3 rounded-lg bg-muted/40">
				<span class="text-sm font-medium">Total</span>
				<span class="text-sm text-muted-foreground">{$unifiedTotalCount}</span>
				<span class="text-muted-foreground">|</span>
				<span class="text-sm text-success">Perfect {$unifiedPerfectCount}</span>
				<span class="text-sm text-warning">Wrong role {$unifiedRoleMismatchCount}</span>
				<span class="text-sm text-warning">Similar {$unifiedNameMismatchCount}</span>
				<span class="text-sm text-danger">RSI only {$unifiedRsiOnlyCount}</span>
				<span class="text-sm text-danger">Discord only {$unifiedDiscordOnlyCount}</span>
			</div>

			<!-- Toolbar -->
			<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4 flex-wrap">
				<div class="relative flex-1 min-w-[200px] max-w-md">
					<Search class="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
					<Input
						type="text"
						placeholder="Search members..."
						bind:value={$searchQuery}
						class="pl-9 h-9"
					/>
				</div>
				<div class="flex items-center gap-2">
					<Label class="text-muted-foreground whitespace-nowrap text-sm">Status</Label>
					<Popover>
						<PopoverTrigger class="inline-flex h-9 w-[180px] items-center justify-between rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
							{#if $statusFilter.size === STATUS_FILTER_OPTIONS.length}
								All statuses
							{:else if $statusFilter.size === 0}
								None selected
							{:else}
								{$statusFilter.size} of {STATUS_FILTER_OPTIONS.length} statuses
							{/if}
							<ChevronDown class="h-4 w-4 opacity-50" />
						</PopoverTrigger>
						<PopoverContent class="w-[220px] p-0" align="start">
							<div class="flex items-center justify-between border-b px-3 py-2">
								<span class="text-sm font-medium">Show only</span>
								<div class="flex gap-1">
									<Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllStatus}>All</Button>
									<Button variant="ghost" size="sm" class="h-7 text-xs" onclick={deselectAllStatus}>None</Button>
								</div>
							</div>
							<ScrollArea class="h-[200px] rounded-b-md border-t border-border/50">
								<div class="p-2 space-y-1">
									{#each STATUS_FILTER_OPTIONS as v}
										<label class="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm cursor-pointer hover:bg-accent">
											<Checkbox checked={$statusFilter.has(v)} onCheckedChange={() => toggleStatus(v)} />
											<span>{statusLabels[v] ?? v}</span>
										</label>
									{/each}
								</div>
							</ScrollArea>
						</PopoverContent>
					</Popover>
				</div>
				<div class="flex items-center gap-2">
					<Label class="text-muted-foreground whitespace-nowrap text-sm">Org</Label>
					<Popover>
						<PopoverTrigger class="inline-flex h-9 w-[140px] items-center justify-between rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
							{#if $orgStatusFilter.size === ORG_FILTER_OPTIONS.length}
								All
							{:else if $orgStatusFilter.size === 0}
								None selected
							{:else}
								{$orgStatusFilter.size} of {ORG_FILTER_OPTIONS.length}
							{/if}
							<ChevronDown class="h-4 w-4 opacity-50" />
						</PopoverTrigger>
						<PopoverContent class="w-[200px] p-0" align="start">
							<div class="flex items-center justify-between border-b px-3 py-2">
								<span class="text-sm font-medium">Show only</span>
								<div class="flex gap-1">
									<Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllOrg}>All</Button>
									<Button variant="ghost" size="sm" class="h-7 text-xs" onclick={deselectAllOrg}>None</Button>
								</div>
							</div>
							<ScrollArea class="max-h-[180px] rounded-b-md border-t border-border/50">
								<div class="p-2 space-y-1">
									{#each ORG_FILTER_OPTIONS as v}
										<label class="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm cursor-pointer hover:bg-accent">
											<Checkbox checked={$orgStatusFilter.has(v)} onCheckedChange={() => toggleOrg(v)} />
											<span>{orgLabels[v] ?? v}</span>
										</label>
									{/each}
								</div>
							</ScrollArea>
						</PopoverContent>
					</Popover>
				</div>
				<div class="flex items-center gap-2">
					<Label class="text-muted-foreground whitespace-nowrap text-sm">Visibility</Label>
					<Popover>
						<PopoverTrigger class="inline-flex h-9 w-[140px] items-center justify-between rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
							{#if $visibilityFilter.size === VISIBILITY_FILTER_OPTIONS.length}
								All
							{:else if $visibilityFilter.size === 0}
								None selected
							{:else}
								{$visibilityFilter.size} of {VISIBILITY_FILTER_OPTIONS.length}
							{/if}
							<ChevronDown class="h-4 w-4 opacity-50" />
						</PopoverTrigger>
						<PopoverContent class="w-[200px] p-0" align="start">
							<div class="flex items-center justify-between border-b px-3 py-2">
								<span class="text-sm font-medium">Show only</span>
								<div class="flex gap-1">
									<Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllVisibility}>All</Button>
									<Button variant="ghost" size="sm" class="h-7 text-xs" onclick={deselectAllVisibility}>None</Button>
								</div>
							</div>
							<ScrollArea class="max-h-[180px] rounded-b-md border-t border-border/50">
								<div class="p-2 space-y-1">
									{#each VISIBILITY_FILTER_OPTIONS as v}
										<label class="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm cursor-pointer hover:bg-accent">
											<Checkbox checked={$visibilityFilter.has(v)} onCheckedChange={() => toggleVisibility(v)} />
											<span>{visibilityLabels[v] ?? v}</span>
										</label>
									{/each}
								</div>
							</ScrollArea>
						</PopoverContent>
					</Popover>
				</div>
				<div class="flex items-center gap-4">
					<label class="flex items-center gap-2 text-sm cursor-pointer">
						<Switch bind:checked={$ignoreInactive} />
						Ignore inactive
					</label>
					{#if filtersApplied}
						<Button variant="ghost" size="sm" onclick={clearFilters}>
							Show all
						</Button>
					{/if}
					<p class="text-sm text-muted-foreground ml-auto">
						Showing {$filteredAndSortedData?.length ?? 0} of {$unifiedTotalCount} member{($unifiedTotalCount ?? 0) === 1 ? '' : 's'}
					</p>
				</div>
			</div>

			<!-- Bulk action bar: always visible, sticky below header when scrolling -->
			<div class="sticky top-0 z-10 -mx-4 px-4 pt-2 pb-3 bg-background border-b border-border/80 shadow-sm">
				<div class="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-muted/60 border">
					<span class="text-sm font-medium">{$selectedCount} selected</span>
					{#if $selectedSetRankCount > 0}
						<select
							class="h-8 rounded-md border border-input bg-background px-2 text-sm"
							bind:value={$bulkRankChoice}
							onchange={(e) => bulkRankChoice.set((e.target as HTMLSelectElement).value)}
						>
							<option value="">Select rank…</option>
							{#each $sortedRankEntries as [rankId, rankLabel]}
								<option value={rankId}>{rankLabel} ({rankId})</option>
							{/each}
						</select>
						<Button
							size="sm"
							disabled={$bulkRankUpdating || !$bulkRankChoice || $rsiExtensionInstalled !== true}
							onclick={() => $bulkRankChoice && bulkSetRankOnRsi($bulkRankChoice)}
						>
							{$bulkRankUpdating ? 'Updating…' : `Set rank (${$selectedSetRankCount})`}
						</Button>
					{/if}
					{#if $selectedKickCount > 0}
						<Button variant="destructive" size="sm" disabled={$bulkKickUpdating || $rsiExtensionInstalled !== true} onclick={bulkKickFromRsi}>
							{$bulkKickUpdating ? 'Kicking…' : `Kick from RSI (${$selectedKickCount})`}
						</Button>
					{/if}
					{#if $selectedDiscordOnlyKickCount > 0}
						<Button variant="destructive" size="sm" disabled={$bulkKickUpdating} onclick={bulkKickDiscordOnly}>
							{$bulkKickUpdating ? 'Kicking…' : `Kick from Discord (${$selectedDiscordOnlyKickCount})`}
						</Button>
					{/if}
					{#if $selectedSuggestedRankCount > 0 && $canSetRankOnRsi}
						<Button
							variant="outline"
							size="sm"
							disabled={$bulkRankUpdating}
							onclick={bulkSetSuggestedRankOnRsiForSelected}
						>
							{$bulkRankUpdating ? 'Updating…' : `Set ${$selectedSuggestedRankCount} to suggested rank`}
						</Button>
					{/if}
					{#if $selectedSetRankAndDiscordToSuggestedCount > 0}
						<Button
							variant="outline"
							size="sm"
							disabled={$bulkRankUpdating || $bulkDiscordRoleUpdating || $rsiExtensionInstalled !== true}
							onclick={bulkSetRankAndDiscordToSuggested}
						>
							{$bulkRankUpdating || $bulkDiscordRoleUpdating ? 'Updating…' : `Set rank + Discord to suggested (${$selectedSetRankAndDiscordToSuggestedCount})`}
						</Button>
					{/if}
					{#if $selectedSetDiscordRoleToSuggestedCount > 0}
						<Button
							variant="outline"
							size="sm"
							disabled={$bulkDiscordRoleUpdating}
							onclick={bulkSetDiscordRoleToSuggested}
						>
							{$bulkDiscordRoleUpdating ? 'Updating…' : `Set Discord role to suggested (${$selectedSetDiscordRoleToSuggestedCount})`}
						</Button>
					{/if}
					{#if $selectedNicknameCount > 0}
						<Button
							size="sm"
							variant="outline"
							disabled={$isUpdatingNicknames}
							onclick={() => bulkUpdateNicknames(serverId)}
						>
							{$isUpdatingNicknames ? 'Updating…' : `Update nickname(s) (${$selectedNicknameCount})`}
						</Button>
					{/if}
					{#if $selectedDiscordRoleAddCount > 0 && $sortedRoleEntriesForSetDiscordRole?.length > 0}
						<select
							class="h-8 rounded-md border border-input bg-background px-2 text-sm"
							bind:value={$bulkDiscordRoleAddChoice}
							onchange={(e) => bulkDiscordRoleAddChoice.set((e.target as HTMLSelectElement).value)}
						>
							<option value="">Set role…</option>
							{#each $sortedRoleEntriesForSetDiscordRole as [roleId, roleName]}
								<option value={roleId}>{roleName}</option>
							{/each}
						</select>
						<Button
							size="sm"
							variant="outline"
							disabled={$bulkDiscordRoleUpdating || !$bulkDiscordRoleAddChoice}
							onclick={() => $bulkDiscordRoleAddChoice && bulkAddDiscordRole($bulkDiscordRoleAddChoice)}
						>
							{$bulkDiscordRoleUpdating ? '…' : `Set role (${$selectedDiscordRoleAddCount})`}
						</Button>
					{/if}
					<Button variant="ghost" size="sm" onclick={clearSelection}>
						Clear
					</Button>
				</div>
			</div>

			<!-- Table -->
			<div class="w-full overflow-hidden rounded-lg border border-border">
					<div class="w-full overflow-x-auto min-h-[50vh]">
						<Table>
							<TableHeader>
								<TableRow>
									{#if $showSelectionColumn}
										<TableHead class="w-10 text-center">
											<input
												type="checkbox"
												checked={
													$selectedCount > 0 &&
													$selectedCount === $filteredAndSortedData.length
												}
												onchange={toggleSelectAllRows}
												class="cursor-pointer"
												title="Select all"
											/>
										</TableHead>
									{/if}
									<TableHead class="w-16 text-center">Kick</TableHead>
									<TableHead class="cursor-pointer" onclick={() => toggleSort('status')}>
										<div class="flex items-center gap-1">Status {$sortColumn === 'status' ? ($sortDirection === 'asc' ? '↑' : '↓') : ''}</div>
									</TableHead>
									<TableHead
										class={cn(
											'cursor-pointer max-lg:sticky max-lg:z-20 max-lg:bg-card max-lg:border-r max-lg:border-border max-lg:shadow-[4px_0_12px_-6px_rgba(0,0,0,0.15)] dark:max-lg:shadow-[4px_0_12px_-6px_rgba(0,0,0,0.4)]',
											$showSelectionColumn ? 'max-lg:left-44' : 'max-lg:left-0',
											'lg:static lg:z-auto lg:border-0 lg:shadow-none lg:bg-transparent'
										)}
										onclick={() => toggleSort('name')}
									>
										<div class="flex items-center gap-1">Member {$sortColumn === 'name' ? ($sortDirection === 'asc' ? '↑' : '↓') : ''}</div>
									</TableHead>
									<TableHead class="hidden xl:table-cell">Discord roles</TableHead>
									<TableHead class="hidden lg:table-cell text-right">Engagement</TableHead>
									<TableHead class="hidden lg:table-cell">Suggested rank</TableHead>
									<TableHead>RSI rank</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{#each $filteredAndSortedData as row}
									<TableRow
										class={
											row.status === 'perfect'
												? 'bg-success/5'
												: row.status === 'role-mismatch'
													? 'bg-warning/5'
													: row.status === 'name-mismatch'
														? 'bg-warning/5'
														: row.status === 'rsi-only' || row.status === 'discord-only'
															? 'bg-danger/5'
															: ''
										}
									>
										{#if $showSelectionColumn}
											<TableCell class="text-center">
												<input
													type="checkbox"
													checked={$selectedRowKeys.has(getRowKey(row))}
													onchange={() => toggleRowSelection(getRowKey(row))}
													class="cursor-pointer"
													title="Select for bulk actions"
												/>
											</TableCell>
										{/if}
										<TableCell class="text-center">
											{#if row.status === 'rsi-only' && row.rsi?.memberId}
												{@const kickLoading = $kickLoadingRowKey === `kick-${row.rsi.memberId}`}
												<Button
													variant="destructive"
													size="sm"
													class="h-7 text-xs"
													disabled={kickLoading || $bulkKickUpdating || $rsiExtensionInstalled !== true}
													onclick={() => row.rsi && kickFromRsi(row)}
												>
													{kickLoading ? '…' : 'Kick'}
												</Button>
											{:else if row.status === 'discord-only' && row.discord?.object_id}
												{@const kickLoading = $kickLoadingRowKey === `ws-kick-${row.discord.object_id}`}
												<Button
													variant="destructive"
													size="sm"
													class="h-7 text-xs"
													disabled={kickLoading}
													onclick={() => kickDiscordOnlyMember(row)}
												>
													{kickLoading ? '…' : 'Kick'}
												</Button>
											{/if}
										</TableCell>
										<TableCell>
											<div class="flex flex-wrap items-center gap-1.5">
												<Badge
													variant="outline"
													class="text-xs {row.status === 'perfect' ? 'text-success' : row.status === 'role-mismatch' ? 'text-warning' : row.status === 'name-mismatch' ? 'text-warning' : (row.status === 'rsi-only' || row.status === 'discord-only') ? 'text-danger' : ''}"
												>
													{#if row.status === 'perfect'}✓ Perfect
													{:else if row.status === 'role-mismatch'}Wrong role
													{:else if row.status === 'name-mismatch'}Similar
													{:else if row.status === 'rsi-only'}RSI only
													{:else}Discord only
													{/if}
												</Badge>
												{#if row.rsi?.orgStatus && row.rsi.orgStatus !== 'main'}
													<Badge variant="secondary" class="text-xs bg-muted text-muted-foreground">Affiliate</Badge>
												{/if}
												{#if row._backendRaw?.hasInactiveRole}
													<Badge variant="secondary" class="text-xs bg-muted text-muted-foreground">Inactive</Badge>
												{/if}
											</div>
											{#if row.status === 'role-mismatch' && row.rsi?.orgStatus && row.rsi.orgStatus !== 'main'}
												<div class="mt-1 text-[11px] text-muted-foreground">Affiliate member: compare may use affiliate rank mapping.</div>
											{/if}
										</TableCell>
										<TableCell
											class={cn(
												'max-lg:sticky max-lg:z-20 max-lg:bg-card max-lg:border-r max-lg:border-border max-lg:shadow-[4px_0_12px_-6px_rgba(0,0,0,0.12)] dark:max-lg:shadow-[4px_0_12px_-6px_rgba(0,0,0,0.35)]',
												$showSelectionColumn ? 'max-lg:left-44' : 'max-lg:left-0',
												'lg:static lg:z-auto lg:border-0 lg:shadow-none',
												row.status === 'perfect'
													? 'max-lg:bg-success/5'
													: row.status === 'role-mismatch'
														? 'max-lg:bg-warning/5'
														: row.status === 'name-mismatch'
															? 'max-lg:bg-warning/5'
															: row.status === 'rsi-only' || row.status === 'discord-only'
																? 'max-lg:bg-danger/5'
																: ''
											)}
										>
											<div class="flex items-start justify-between gap-2 min-w-0">
												<div class="min-w-0 flex-1">
													{#if row.discord}
														<div class="flex items-center gap-2">
															{#if row.discord.avatar_url}
																<img
																	src={row.discord.avatar_url}
																	alt=""
																	class="h-7 w-7 rounded-full shrink-0"
																/>
															{/if}
															<div class="min-w-0">
																<div class="font-medium text-sm truncate">{row.discord.object_name}</div>
																<div class="text-xs text-muted-foreground truncate">@{row.discord.global_name || row.discord.user_name}</div>
															</div>
														</div>
													{:else}
														—
													{/if}
													{#if row.rsi}
														<div class="text-xs text-muted-foreground mt-0.5">RSI: {row.rsi.handle} ({row._backendRaw?.verified ? '✓' : '✗'})</div>
														{#if row.rsi.orgStatus && row.rsi.orgStatus !== 'main'}
															<div class="text-xs text-muted-foreground">Org status: Affiliate</div>
														{/if}
													{/if}
												</div>
												<Button
													type="button"
													variant="outline"
													size="icon"
													class="h-8 w-8 shrink-0 xl:hidden"
													title="Row details"
													onclick={(e) => {
														e.stopPropagation();
														detailRowKey = getRowKey(row);
													}}
												>
													<PanelRight class="h-4 w-4" />
												</Button>
											</div>
										</TableCell>
										<TableCell class="hidden xl:table-cell">
											{#if row.discord && $sortedRoleEntriesForSetDiscordRole?.length > 0 && canBotChangeNickname(row.discord)}
												{@const currentName = (row._backendRaw?.discordConfiguredRoleNames?.[0] ?? '').trim() || null}
												{@const loading = $setDiscordRoleLoadingRowKey === `discord-role-${row.discord.object_id}`}
												<DropdownMenu>
													<DropdownMenuTrigger class="cursor-pointer outline-none rounded focus:ring-2 focus:ring-ring">
														<Badge
															variant="outline"
															class="text-xs {loading ? 'opacity-90' : ''}"
														>
															{currentName ?? 'Set role…'}
														</Badge>
													</DropdownMenuTrigger>
													<DropdownMenuContent align="start">
														{#each $sortedRoleEntriesForSetDiscordRole as [roleId, roleName]}
															<DropdownMenuItem
																disabled={loading}
																onclick={() => setDiscordRole(row, roleId, 'set')}
															>
																{roleName}
															</DropdownMenuItem>
														{/each}
													</DropdownMenuContent>
												</DropdownMenu>
											{:else if row._backendRaw?.discordConfiguredRoleNames?.length}
												<Badge variant="secondary" class="text-xs">
													{row._backendRaw.discordConfiguredRoleNames[0]}
												</Badge>
											{:else}
												<span class="text-muted-foreground text-sm">—</span>
											{/if}
										</TableCell>
										<TableCell class="hidden lg:table-cell text-right tabular-nums text-sm">
											{#if row._backendRaw?.engagementScore != null}
												{row._backendRaw.engagementScore.toFixed(1)}
											{:else}
												—
											{/if}
										</TableCell>
										<TableCell class="hidden lg:table-cell text-sm">
											{row._backendRaw?.suggestedRank ?? '—'}
										</TableCell>
										<TableCell>
											{#if row.rsi}
												{#if row.rsi.memberId && $canSetRankOnRsi}
													{@const loading = $setRankLoadingRowKey === row.rsi.memberId}
													<DropdownMenu>
														<DropdownMenuTrigger class="cursor-pointer outline-none rounded focus:ring-2 focus:ring-ring">
															<Badge
																class={row.status === 'perfect' ? 'bg-success' : 'bg-danger' + (loading ? ' opacity-90' : '')}
															>
																{row.rsi.rank}
															</Badge>
														</DropdownMenuTrigger>
														<DropdownMenuContent align="start">
															{#each $sortedRankEntries as [rankId, rankLabel]}
																<DropdownMenuItem
																	disabled={loading}
																	onclick={() => setRankOnRsi(row, rankId)}
																>
																	{rankLabel} ({rankId})
																</DropdownMenuItem>
															{/each}
														</DropdownMenuContent>
													</DropdownMenu>
												{:else}
													<Badge variant="secondary" class="text-xs">{row.rsi.rank}</Badge>
												{/if}
											{:else}
												—
											{/if}
										</TableCell>
									</TableRow>
								{/each}
							</TableBody>
						</Table>
					</div>
				</div>

			<Sheet.Root
				open={detailRowKey != null}
				onOpenChange={(o) => {
					if (!o) detailRowKey = null;
				}}
			>
				<Sheet.Content side="bottom" class="max-h-[88vh] overflow-y-auto p-4 pt-2 xl:hidden max-w-full w-full sm:max-w-lg sm:mx-auto">
					<Sheet.Header>
						<Sheet.Title>Row details</Sheet.Title>
						<Sheet.Description class="text-xs text-muted-foreground">
							Columns hidden on small screens: Discord role, engagement, and suggested rank. Use the same actions as the table.
						</Sheet.Description>
					</Sheet.Header>
					{#if detailRow}
						{@const row = detailRow}
						<div class="space-y-4 mt-2 text-sm">
							<div class="flex flex-wrap items-center gap-1.5">
								<Badge
									variant="outline"
									class="text-xs {row.status === 'perfect' ? 'text-success' : row.status === 'role-mismatch' ? 'text-warning' : row.status === 'name-mismatch' ? 'text-warning' : (row.status === 'rsi-only' || row.status === 'discord-only') ? 'text-danger' : ''}"
								>
									{#if row.status === 'perfect'}✓ Perfect
									{:else if row.status === 'role-mismatch'}Wrong role
									{:else if row.status === 'name-mismatch'}Similar
									{:else if row.status === 'rsi-only'}RSI only
									{:else}Discord only
									{/if}
								</Badge>
							</div>
							<div>
								<p class="text-xs text-muted-foreground font-medium mb-1">Member</p>
								{#if row.discord}
									<div class="flex items-center gap-2">
										{#if row.discord.avatar_url}
											<img src={row.discord.avatar_url} alt="" class="h-8 w-8 rounded-full" />
										{/if}
										<div>
											<div class="font-medium">{row.discord.object_name}</div>
											<div class="text-xs text-muted-foreground">@{row.discord.global_name || row.discord.user_name}</div>
										</div>
									</div>
								{:else}
									—
								{/if}
								{#if row.rsi}
									<div class="text-xs text-muted-foreground mt-1">RSI: {row.rsi.handle}</div>
								{/if}
							</div>
							<div>
								<p class="text-xs text-muted-foreground font-medium mb-1">Discord role</p>
								{#if row.discord && $sortedRoleEntriesForSetDiscordRole?.length > 0 && canBotChangeNickname(row.discord)}
									{@const currentName = (row._backendRaw?.discordConfiguredRoleNames?.[0] ?? '').trim() || null}
									{@const loading = $setDiscordRoleLoadingRowKey === `discord-role-${row.discord.object_id}`}
									<DropdownMenu>
										<DropdownMenuTrigger class="cursor-pointer outline-none rounded focus:ring-2 focus:ring-ring">
											<Badge variant="outline" class="text-xs {loading ? 'opacity-90' : ''}">
												{currentName ?? 'Set role…'}
											</Badge>
										</DropdownMenuTrigger>
										<DropdownMenuContent align="start">
											{#each $sortedRoleEntriesForSetDiscordRole as [roleId, roleName]}
												<DropdownMenuItem
													disabled={loading}
													onclick={() => setDiscordRole(row, roleId, 'set')}
												>
													{roleName}
												</DropdownMenuItem>
											{/each}
										</DropdownMenuContent>
									</DropdownMenu>
								{:else if row._backendRaw?.discordConfiguredRoleNames?.length}
									<Badge variant="secondary" class="text-xs">
										{row._backendRaw.discordConfiguredRoleNames[0]}
									</Badge>
								{:else}
									<span class="text-muted-foreground">—</span>
								{/if}
							</div>
							<div class="grid grid-cols-2 gap-3">
								<div>
									<p class="text-xs text-muted-foreground">Engagement</p>
									<p class="font-medium tabular-nums">
										{row._backendRaw?.engagementScore != null ? row._backendRaw.engagementScore.toFixed(1) : '—'}
									</p>
								</div>
								<div>
									<p class="text-xs text-muted-foreground">Suggested rank</p>
									<p class="font-medium">{row._backendRaw?.suggestedRank ?? '—'}</p>
								</div>
							</div>
							<div>
								<p class="text-xs text-muted-foreground font-medium mb-1">RSI rank</p>
								{#if row.rsi}
									{#if row.rsi.memberId && $canSetRankOnRsi}
										{@const loading = $setRankLoadingRowKey === row.rsi.memberId}
										<DropdownMenu>
											<DropdownMenuTrigger class="cursor-pointer outline-none rounded focus:ring-2 focus:ring-ring">
												<Badge
													class={row.status === 'perfect' ? 'bg-success' : 'bg-danger' + (loading ? ' opacity-90' : '')}
												>
													{row.rsi.rank}
												</Badge>
											</DropdownMenuTrigger>
											<DropdownMenuContent align="start">
												{#each $sortedRankEntries as [rankId, rankLabel]}
													<DropdownMenuItem
														disabled={loading}
														onclick={() => setRankOnRsi(row, rankId)}
													>
														{rankLabel} ({rankId})
													</DropdownMenuItem>
												{/each}
											</DropdownMenuContent>
										</DropdownMenu>
									{:else}
										<Badge variant="secondary" class="text-xs">{row.rsi.rank}</Badge>
									{/if}
								{:else}
									—
								{/if}
							</div>
						</div>
					{/if}
				</Sheet.Content>
			</Sheet.Root>
		{/if}
		</div>
	</div>
</Page>