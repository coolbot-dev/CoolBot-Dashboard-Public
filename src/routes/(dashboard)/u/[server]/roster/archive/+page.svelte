<script lang="ts">
  import { onMount } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { goto } from '$app/navigation';
  import { rosterStore } from '$lib/stores/rosterStore';
  import { Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { Root as Popover, Trigger as PopoverTrigger, Content as PopoverContent } from '$lib/components/ui/popover';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { ArrowUpDown, ArrowUp, ArrowDown, ChevronDown, X } from 'lucide-svelte';
  import RosterPageHelpButton from '$lib/components/roster/RosterPageHelpButton.svelte';
  import { getRosterFeedbackSummary } from '$lib/client/rosterRealtime';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const basePath = $derived(`/u/${serverId}/roster`);

  const timelineLabels = $derived(
    (data as any).timelineLabels ?? { labels: [], rosterLabels: {} }
  );
  const labelOptions = $derived(
    Array.isArray(timelineLabels.labels) ? timelineLabels.labels : []
  );
  const rosterLabelsMap = $derived(
    timelineLabels.rosterLabels && typeof timelineLabels.rosterLabels === 'object'
      ? timelineLabels.rosterLabels
      : {}
  );

  const rostersData = $derived.by(() => $rosterStore.archivedRosters);
  const rostersLoading = $derived($rosterStore.loading);

  const hasCreateOrManage = $derived(Boolean(data.canCreateRoster || data.canManageRoster));
  let hasTriggeredArchiveLoad = $state(false);
  $effect(() => {
    if (!serverId || !hasCreateOrManage || hasTriggeredArchiveLoad) return;
    const archived = $rosterStore.archivedRosters;
    const loading = $rosterStore.loading;
    if (archived.length === 0 && !loading) {
      hasTriggeredArchiveLoad = true;
      void rosterStore.revalidateRosters(serverId, true, true);
    }
  });

  let feedbackSummaries = $state<Record<string, { count: number; averageRating: number | null }>>({});
  let sortBy = $state<'date' | 'name' | 'organizer'>('date');
  let sortDirection = $state<'asc' | 'desc'>('desc');
  const selectedIds = new SvelteSet<string>();
  const filterLabels = new SvelteSet<string>();
  let labelFilterOpen = $state(false);

  const MAX_COMPARE = 10;

  onMount(() => {
    if (!data.canManageRoster && !data.canCreateRoster) {
      goto(`${basePath}/list`);
    }
  });

  async function loadFeedbackSummaries() {
    try {
      if (rostersData.length === 0) return;
      const rosterIds = rostersData.map((r: any) => r.snowflakeID).filter(Boolean);
      if (rosterIds.length === 0) return;
      const summary = await getRosterFeedbackSummary(rosterIds);
      feedbackSummaries = summary && typeof summary === 'object' ? summary : {};
    } catch (error) {
      console.error('Error loading feedback summaries:', error);
    }
  }

  let hasLoadedFeedback = false;
  $effect(() => {
    if (rostersData.length > 0 && !rostersLoading && !hasLoadedFeedback) {
      hasLoadedFeedback = true;
      loadFeedbackSummaries();
    }
    if (rostersData.length === 0) {
      hasLoadedFeedback = false;
    }
  });

  const filteredRosters = $derived.by(() => {
    if (filterLabels.size === 0) return rostersData;
    return rostersData.filter((r: any) => {
      const labels = rosterLabelsMap[r.snowflakeID];
      if (!Array.isArray(labels)) return false;
      return labels.some((l: string) => filterLabels.has(l));
    });
  });

  let rosters = $derived.by(() => {
    if (filteredRosters.length === 0) return [];
    return [...filteredRosters].sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'date') {
        comparison = (a.startTime || 0) - (b.startTime || 0);
      } else if (sortBy === 'name') {
        comparison = (a.name || '').localeCompare(b.name || '');
      } else if (sortBy === 'organizer') {
        comparison = getOwnerDisplayName(a).localeCompare(getOwnerDisplayName(b));
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  });

  function getMemberCount(roster: any) {
    if (roster?.signedUpCount !== undefined && roster?.signedUpCount !== null) {
      return roster.signedUpCount;
    }
    if (!roster?.roles) return 0;
    return Object.values(roster.roles)
      .filter((r: any) => r.id !== 'none')
      .reduce((sum: number, r: any) => sum + (r.memberIDs?.length || 0), 0);
  }

  function getOwnerDisplayName(roster: any) {
    if (roster?.organizer?.object_name) return roster.organizer.object_name;
    if (roster?.organizer?.user_name) return roster.organizer.user_name;
    if (roster?.owner?.object_name) return roster.owner.object_name;
    if (roster?.owner?.user_name) return roster.owner.user_name;
    return 'Unknown';
  }

  function getOwnerAvatar(roster: any): string | null {
    return roster?.organizer?.avatar_url || roster?.owner?.avatar_url || null;
  }

  function getOwnerInitials(roster: any): string {
    const name = getOwnerDisplayName(roster);
    const words = name.split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[words.length - 1][0]).toUpperCase();
    }
    return name[0]?.toUpperCase() || '?';
  }

  function toggleSort(column: 'date' | 'name' | 'organizer') {
    if (sortBy === column) {
      sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      sortBy = column;
      sortDirection = 'desc';
    }
  }

  function formatDate(timestamp: number | null): string {
    if (!timestamp) return 'No date';
    const date = new Date(timestamp * 1000);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function viewRoster(rosterId: string) {
    goto(`${basePath}/archive/${rosterId}`);
  }

  function getAttendeesCount(roster: any): number {
    if (roster?.attendedCount != null && typeof roster.attendedCount === 'number') {
      return roster.attendedCount;
    }
    if (roster?.voiceTimelines && typeof roster.voiceTimelines === 'object') {
      const seen = new Set<string>();
      Object.values(roster.voiceTimelines).forEach((timeline: any) => {
        if (timeline?.events && typeof timeline.events === 'object') {
          Object.keys(timeline.events).forEach((userId: string) => seen.add(userId));
        }
      });
      return seen.size;
    }
    return 0;
  }

  function toggleSelect(rosterId: string, checked: boolean) {
    if (checked) {
      if (selectedIds.size >= MAX_COMPARE) return;
      selectedIds.add(rosterId);
    } else {
      selectedIds.delete(rosterId);
    }
  }

  function toggleLabelFilter(label: string, checked: boolean) {
    if (checked) filterLabels.add(label);
    else filterLabels.delete(label);
  }

  function clearLabelFilters() {
    filterLabels.clear();
  }

  function labelFilterSummary(): string {
    if (filterLabels.size === 0) return 'All note labels';
    if (filterLabels.size === 1) return Array.from(filterLabels)[0];
    return `${filterLabels.size} note labels`;
  }

  function compareSelected() {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds).slice(0, MAX_COMPARE).join(',');
    goto(`${basePath}/archive/attendance?rosters=${encodeURIComponent(ids)}`);
  }

  function noteLabelsForRoster(rosterId: string): string[] {
    const labels = rosterLabelsMap[rosterId];
    return Array.isArray(labels) ? labels : [];
  }
</script>

<Page>
  <PageToolbar>
    {#if labelOptions.length > 0}
        <Popover bind:open={labelFilterOpen}>
          <PopoverTrigger
            type="button"
            class="inline-flex h-auto min-h-9 max-w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium shadow-sm hover:bg-accent hover:text-accent-foreground"
          >
            <span class="truncate">
              Filter by note label: {labelFilterSummary()}
            </span>
            <ChevronDown class="h-4 w-4 shrink-0 opacity-60" />
          </PopoverTrigger>
          <PopoverContent class="w-72 p-2" align="start">
            <div class="flex items-center justify-between gap-2 px-1 pb-2">
              <span class="text-sm font-medium">Note labels</span>
              {#if filterLabels.size > 0}
                <Button variant="ghost" size="sm" class="h-7 px-2" onclick={clearLabelFilters}>
                  <X class="mr-1 h-3.5 w-3.5" />
                  Clear
                </Button>
              {/if}
            </div>
            <div class="max-h-64 space-y-1 overflow-y-auto">
              {#each labelOptions as label (label)}
                <button
                  type="button"
                  class="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
                  onclick={() => toggleLabelFilter(label, !filterLabels.has(label))}
                >
                  <Checkbox checked={filterLabels.has(label)} disabled />
                  <span class="min-w-0 flex-1 truncate">{label}</span>
                </button>
              {/each}
            </div>
          </PopoverContent>
        </Popover>
      {/if}
    {#snippet actions()}
      {#if selectedIds.size > 0}
        <span class="text-sm tabular-nums">
          {selectedIds.size} roster{selectedIds.size === 1 ? '' : 's'} selected (max {MAX_COMPARE})
        </span>
        <Button size="sm" onclick={compareSelected} disabled={selectedIds.size === 0}>
          Compare attendance
        </Button>
      {/if}
      <RosterPageHelpButton />
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if rostersLoading}
      <PageState variant="loading" skeleton="table" />
    {:else if rosters.length === 0}
      <PageState
        variant="empty"
        title={filterLabels.size > 0 ? 'No archived rosters match the selected labels' : 'No archived rosters found'}
      />
    {:else}
      <div data-guide="archive" data-roster-tour="archiveTable">
        <!-- Native table: Table root wraps in an overflow container which would break the sticky header. -->
        <table class="w-full caption-bottom text-sm">
          <TableHeader class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
          <TableRow>
            <TableHead class="w-10"></TableHead>
            <TableHead>
              <Button variant="ghost" size="sm" class="h-8 -ml-3" onclick={() => toggleSort('name')}>
                Name
                {#if sortBy === 'name'}
                  {#if sortDirection === 'asc'}
                    <ArrowUp class="h-3 w-3 ml-1" />
                  {:else}
                    <ArrowDown class="h-3 w-3 ml-1" />
                  {/if}
                {:else}
                  <ArrowUpDown class="h-3 w-3 ml-1 opacity-50" />
                {/if}
              </Button>
            </TableHead>
            <TableHead>
              <Button variant="ghost" size="sm" class="h-8 -ml-3" onclick={() => toggleSort('date')}>
                Date
                {#if sortBy === 'date'}
                  {#if sortDirection === 'asc'}
                    <ArrowUp class="h-3 w-3 ml-1" />
                  {:else}
                    <ArrowDown class="h-3 w-3 ml-1" />
                  {/if}
                {:else}
                  <ArrowUpDown class="h-3 w-3 ml-1 opacity-50" />
                {/if}
              </Button>
            </TableHead>
            <TableHead>
              <Button variant="ghost" size="sm" class="h-8 -ml-3" onclick={() => toggleSort('organizer')}>
                Organizer
                {#if sortBy === 'organizer'}
                  {#if sortDirection === 'asc'}
                    <ArrowUp class="h-3 w-3 ml-1" />
                  {:else}
                    <ArrowDown class="h-3 w-3 ml-1" />
                  {/if}
                {:else}
                  <ArrowUpDown class="h-3 w-3 ml-1 opacity-50" />
                {/if}
              </Button>
            </TableHead>
            <TableHead>Signed Up</TableHead>
            <TableHead>Attended</TableHead>
            <TableHead>Avg Rating</TableHead>
          </TableRow>
        </TableHeader>
          <TableBody>
            {#each rosters as roster (roster.snowflakeID)}
              {@const noteLabels = noteLabelsForRoster(roster.snowflakeID)}
              <TableRow class="hover:bg-muted/50">
                <TableCell>
                  <Checkbox
                    checked={selectedIds.has(roster.snowflakeID)}
                    disabled={!selectedIds.has(roster.snowflakeID) && selectedIds.size >= MAX_COMPARE}
                    onCheckedChange={(v) => toggleSelect(roster.snowflakeID, v === true)}
                    onclick={(e) => e.stopPropagation()}
                  />
                </TableCell>
                <TableCell
                  class="cursor-pointer"
                  onclick={() => viewRoster(roster.snowflakeID)}
                >
                  <div>
                    <div class="font-medium flex flex-wrap items-center gap-2">
                      {roster.name}
                      {#each noteLabels as nl (nl)}
                        <Badge
                          variant={nl.toLowerCase() === 'griefed' ? 'danger' : 'muted'}
                          class="text-[10px]"
                        >
                          {nl}
                        </Badge>
                      {/each}
                    </div>
                    {#if roster.description}
                      <div class="text-sm text-muted-foreground mt-1 line-clamp-1">
                        {roster.description.substring(0, 100)}{roster.description.length > 100 ? '...' : ''}
                      </div>
                    {/if}
                  </div>
                </TableCell>
                <TableCell class="cursor-pointer" onclick={() => viewRoster(roster.snowflakeID)}>
                  <span class="tabular-nums">{formatDate(roster.startTime)}</span>
                </TableCell>
                <TableCell class="cursor-pointer" onclick={() => viewRoster(roster.snowflakeID)}>
                  <div class="flex items-center gap-2">
                    <Avatar class="h-6 w-6">
                      {#if getOwnerAvatar(roster)}
                        <AvatarImage src={getOwnerAvatar(roster)} alt={getOwnerDisplayName(roster)} />
                      {/if}
                      <AvatarFallback class="text-xs">{getOwnerInitials(roster)}</AvatarFallback>
                    </Avatar>
                    <span>{getOwnerDisplayName(roster)}</span>
                  </div>
                </TableCell>
                <TableCell class="cursor-pointer" onclick={() => viewRoster(roster.snowflakeID)}>
                  <span class="tabular-nums">{getMemberCount(roster)}</span>
                </TableCell>
                <TableCell class="cursor-pointer" onclick={() => viewRoster(roster.snowflakeID)}>
                  {#if getAttendeesCount(roster) > 0}
                    <span class="font-medium tabular-nums">{getAttendeesCount(roster)}</span>
                  {:else}
                    <span class="text-muted-foreground">—</span>
                  {/if}
                </TableCell>
                <TableCell class="cursor-pointer" onclick={() => viewRoster(roster.snowflakeID)}>
                  {#if feedbackSummaries[roster.snowflakeID]?.averageRating !== null && feedbackSummaries[roster.snowflakeID]?.averageRating !== undefined}
                    <span class="flex items-center gap-1 tabular-nums" title="{feedbackSummaries[roster.snowflakeID].count} rating(s)">
                      Rating: {feedbackSummaries[roster.snowflakeID].averageRating?.toFixed(1) ?? 'N/A'}
                    </span>
                  {:else}
                    <span class="text-muted-foreground">—</span>
                  {/if}
                </TableCell>
              </TableRow>
            {/each}
          </TableBody>
        </table>
      </div>
    {/if}
  </PageBody>
</Page>
