<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import { page } from '$app/stores';
  import '$lib/moderation/moderationStatusRows.css';
  import { moderationReportTableRowClass, toTitleCaseLabel } from '$lib/moderation/displayLabels';
  import { Callout, Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import * as Table from '$lib/components/ui/table';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { Popover, PopoverContent, PopoverTrigger } from '$lib/components/ui/popover';
  import { ScrollArea } from '$lib/components/ui/scroll-area';
  import { goto } from '$app/navigation';
  import { moderationStore, type ModerationReportRow } from '$lib/stores/moderationStore';
  import { moderationRealtime } from '$lib/client/moderationRealtime';
  import { ChevronDown, RefreshCw } from 'lucide-svelte';
  import MemberWithAvatar from '$lib/components/moderation/MemberWithAvatar.svelte';
  import { filterMemberIdsNeedingBulkProfile, mergeBulkMemberProfileResponse } from '$lib/moderation/memberHydration';

  let { data }: { data: PageData } = $props();

  const STATUS_OPTIONS = [
    { value: 'new', label: toTitleCaseLabel('new') },
    { value: 'in_review', label: toTitleCaseLabel('in_review') },
    { value: 'resolved', label: toTitleCaseLabel('resolved') },
    { value: 'dismissed', label: toTitleCaseLabel('dismissed') }
  ] as const;
  const STATUS_VALUES = STATUS_OPTIONS.map((o) => o.value);
  const LINK_OPTIONS = [
    { value: 'all', label: 'All reports' },
    { value: 'unlinked', label: 'Not on a case' },
    { value: 'linked', label: 'On a case' }
  ] as const;

  let loadError = $state<string | null>(null);
  let search = $state('');
  let selectedStatuses = $state<Set<string>>(new Set(STATUS_VALUES));
  let selectedCategories = $state<Set<string>>(new Set());
  let linkFilter = $state<'all' | 'unlinked' | 'linked'>('all');
  let sortCreated = $state<'desc' | 'asc'>('desc');
  let actionPending = $state<Record<string, boolean>>({});
  let loading = $state(true);
  let categoriesInitialized = $state(false);

  const guildState = $derived(
    $moderationStore[data.serverId] ?? { reports: [] as ModerationReportRow[] }
  );
  /** Server load sends an empty map; we hydrate from WS context + /api/bulk-members. */
  let memberMap = $state<Record<string, any>>({ ...((data as { memberMap?: Record<string, any> }).memberMap ?? {}) });

  async function fetchBulkMembers(memberIds: string[]) {
    const unique = [...new Set(memberIds.filter(Boolean))] as string[];
    const missing = filterMemberIdsNeedingBulkProfile(memberMap, unique);
    if (missing.length === 0) return;
    try {
      const response = await fetch('/api/bulk-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId: data.serverId, memberIds: missing })
      });
      if (!response.ok) return;
      const json = await response.json();
      const fetched = (json?.data ?? {}) as Record<string, any>;
      memberMap = mergeBulkMemberProfileResponse(memberMap, fetched, missing);
    } catch {
      /* best-effort */
    }
  }

  const uniqueCategories = $derived.by(() => {
    const rows = guildState.reports ?? [];
    const s = new Set<string>();
    for (const row of rows) {
      const c = String((row as any)?.category ?? 'other').trim() || 'other';
      s.add(c);
    }
    return [...s].sort((a, b) => a.localeCompare(b));
  });

  /** When no ?cats= in URL, treat category filter as “all” once categories are known. */
  $effect(() => {
    if (!uniqueCategories.length) return;
    if (!$page.url.searchParams.get('cats') && selectedCategories.size === 0) {
      selectedCategories = new Set(uniqueCategories);
    }
  });

  $effect(() => {
    const sp = $page.url.searchParams;
    search = sp.get('q') ?? '';
    const st = sp.get('status');
    if (st && st.trim()) {
      const parts = st.split(',').map((x) => x.trim()).filter(Boolean);
      selectedStatuses = new Set(parts.filter((p) => STATUS_VALUES.includes(p as any)));
      if (selectedStatuses.size === 0) selectedStatuses = new Set(STATUS_VALUES);
    } else {
      selectedStatuses = new Set(STATUS_VALUES);
    }
    const cats = sp.get('cats');
    if (cats && cats.trim()) {
      const parts = cats.split(',').map((x) => x.trim()).filter(Boolean);
      selectedCategories = new Set(parts);
    } else {
      selectedCategories = new Set();
    }
    const link = sp.get('link');
    linkFilter = link === 'unlinked' || link === 'linked' ? link : 'all';
    const sort = sp.get('sort');
    sortCreated = sort === 'asc' ? 'asc' : 'desc';
  });

  $effect(() => {
    const cats = uniqueCategories;
    if (!categoriesInitialized && cats.length > 0) {
      selectedCategories = new Set(cats);
      categoriesInitialized = true;
    }
  });

  function statusSummary(): string {
    if (selectedStatuses.size === 0 || selectedStatuses.size === STATUS_VALUES.length) return 'All statuses';
    if (selectedStatuses.size === 1) return STATUS_OPTIONS.find((o) => selectedStatuses.has(o.value))?.label ?? 'Status';
    return `${selectedStatuses.size} statuses`;
  }

  function categorySummary(): string {
    const all = uniqueCategories;
    if (all.length === 0) return 'No categories';
    if (selectedCategories.size === 0 || selectedCategories.size === all.length) return 'All categories';
    if (selectedCategories.size === 1) return [...selectedCategories][0];
    return `${selectedCategories.size} categories`;
  }

  function toggleStatus(value: string) {
    const next = new Set(selectedStatuses);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    if (next.size === 0) return;
    selectedStatuses = next;
  }

  function selectAllStatuses() {
    selectedStatuses = new Set(STATUS_VALUES);
  }

  function clearAllStatuses() {
    selectedStatuses = new Set(['new']);
  }

  function toggleCategory(value: string) {
    const next = new Set(selectedCategories);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    if (next.size === 0) return;
    selectedCategories = next;
  }

  function selectAllCategories() {
    selectedCategories = new Set(uniqueCategories);
  }

  function clearAllCategories() {
    if (uniqueCategories.length > 0) selectedCategories = new Set([uniqueCategories[0]]);
  }

  function applyQuery() {
    const q = new URLSearchParams();
    if (search.trim()) q.set('q', search.trim());
    if (selectedStatuses.size > 0 && selectedStatuses.size < STATUS_VALUES.length) {
      q.set('status', [...selectedStatuses].join(','));
    }
    if (
      uniqueCategories.length > 0 &&
      selectedCategories.size > 0 &&
      selectedCategories.size < uniqueCategories.length
    ) {
      q.set('cats', [...selectedCategories].join(','));
    }
    if (linkFilter !== 'all') q.set('link', linkFilter);
    if (sortCreated !== 'desc') q.set('sort', sortCreated);
    goto(`/u/${data.serverId}/moderation/reports${q.toString() ? `?${q}` : ''}`);
  }

  async function reload() {
    loadError = null;
    loading = true;
    try {
      const [context, reportsData] = await Promise.all([
        moderationRealtime.getContext(data.serverId),
        moderationRealtime.listReports(data.serverId, 200)
      ]);
      const items = Array.isArray(reportsData?.items) ? reportsData.items : [];
      moderationStore.setReports(data.serverId, items);
      moderationStore.setContext(data.serverId, context);

      const nextFromContext = (context?.memberMap ?? {}) as Record<string, any>;
      if (Object.keys(nextFromContext).length > 0) {
        memberMap = { ...memberMap, ...nextFromContext };
      }

      const ids: string[] = [];
      for (const row of items) {
        if (row?.reporterUserId) ids.push(String(row.reporterUserId));
        if (row?.reportedUserId) ids.push(String(row.reportedUserId));
      }
      await fetchBulkMembers(ids);
    } catch (error) {
      loadError = error instanceof Error ? error.message : 'Failed to load reports';
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void reload();
  });

  function memberLabel(userId?: string | null, fallbackDiscordName?: string | null) {
    if (!userId) return fallbackDiscordName?.trim() || 'Unknown user';
    const member = memberMap?.[userId];
    if (!member) return fallbackDiscordName?.trim() || 'Unknown user';
    const resolved = String(
      member.displayName ?? member.object_name ?? member.global_name ?? member.username ?? member.user_name ?? ''
    ).trim();
    if (resolved) return resolved;
    return fallbackDiscordName?.trim() || 'Unknown user';
  }

  function reportTargetSearchFragment(row: ModerationReportRow) {
    const uid = row.reportedUserId;
    const fb = (row.reportedDisplayName ?? '').trim();
    if (!uid && !fb) return 'no target';
    return memberLabel(uid ?? undefined, row.reportedDisplayName);
  }

  const filteredItems = $derived.by((): ModerationReportRow[] => {
    let rows: ModerationReportRow[] = [...(guildState.reports ?? [])];
    const q = search.trim().toLowerCase();
    if (q) {
      rows = rows.filter((row: any) => {
        const hay = [
          row.snowflakeID,
          row.description,
          row.category,
          row.caseId,
          memberLabel(row.reporterUserId, row.reporterDisplayName),
          reportTargetSearchFragment(row)
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
    }
    if (selectedStatuses.size > 0 && selectedStatuses.size < STATUS_VALUES.length) {
      rows = rows.filter((row: any) => selectedStatuses.has(String(row?.status ?? '')));
    }
    if (uniqueCategories.length > 0 && selectedCategories.size > 0 && selectedCategories.size < uniqueCategories.length) {
      rows = rows.filter((row: any) => selectedCategories.has(String(row?.category ?? 'other').trim() || 'other'));
    }
    if (linkFilter === 'unlinked') {
      rows = rows.filter((row: any) => !row?.caseId || String(row.caseId).trim() === '');
    } else if (linkFilter === 'linked') {
      rows = rows.filter((row: any) => Boolean(row?.caseId && String(row.caseId).trim()));
    }
    rows.sort((a: any, b: any) => {
      const ta = Number(a?.createdAt ?? 0);
      const tb = Number(b?.createdAt ?? 0);
      return sortCreated === 'desc' ? tb - ta : ta - tb;
    });
    return rows;
  });

  async function quickTriage(reportId: string, status: 'in_review' | 'dismissed') {
    actionPending[reportId] = true;
    actionPending = { ...actionPending };
    try {
      const res = await moderationRealtime.updateReport(data.serverId, reportId, {
        status,
        triageReason: status === 'in_review' ? 'Marked in review from list' : 'Dismissed from list'
      });
      if (res?.item) moderationStore.upsertReport(data.serverId, res.item);
      toast.success(status === 'dismissed' ? 'Report dismissed' : 'Report marked in review');
    } catch (error) {
      toast.fail(error, 'Failed to update report');
    } finally {
      actionPending[reportId] = false;
      actionPending = { ...actionPending };
    }
  }

  function reportStatusVariant(status: string | undefined | null) {
    const s = String(status ?? '').toLowerCase();
    if (s === 'new') return 'info' as const;
    if (s === 'in_review') return 'warning' as const;
    if (s === 'resolved') return 'success' as const;
    return 'muted' as const;
  }

  const selectClass = 'h-8 rounded-md border border-input bg-background px-2 text-sm';
  const triggerClass =
    'inline-flex h-8 w-[180px] items-center justify-between rounded-md border border-input bg-transparent px-2 text-sm hover:bg-accent hover:text-accent-foreground';
  const pageError = $derived(loadError ?? (data as { loadError?: string | null }).loadError ?? null);
  const hasReports = $derived((guildState.reports ?? []).length > 0);
</script>

<Page>
  <PageToolbar>
    <Input
      id="rep-search"
      class="h-8 w-64"
      aria-label="Search reports"
      bind:value={search}
      placeholder="ID, people, description, category…"
    />

    <Popover>
      <PopoverTrigger class={triggerClass} aria-label="Status filter">
        {statusSummary()}
        <ChevronDown class="h-4 w-4 opacity-50" />
      </PopoverTrigger>
      <PopoverContent class="w-[240px] p-0" align="start">
        <div class="flex items-center justify-between border-b px-3 py-2">
          <span class="text-sm font-medium">Statuses</span>
          <div class="flex gap-1">
            <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllStatuses}>All</Button>
            <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={clearAllStatuses}>Reset</Button>
          </div>
        </div>
        <ScrollArea class="max-h-[220px] rounded-b-md border-t border-border/50">
          <div class="space-y-1 p-2">
            {#each STATUS_OPTIONS as option (option.value)}
              <label class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent">
                <Checkbox
                  checked={selectedStatuses.has(option.value)}
                  onCheckedChange={() => toggleStatus(option.value)}
                />
                <span>{option.label}</span>
              </label>
            {/each}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>

    <Popover>
      <PopoverTrigger class={triggerClass} aria-label="Category filter">
        {categorySummary()}
        <ChevronDown class="h-4 w-4 opacity-50" />
      </PopoverTrigger>
      <PopoverContent class="w-[260px] p-0" align="start">
        <div class="flex items-center justify-between border-b px-3 py-2">
          <span class="text-sm font-medium">Categories</span>
          <div class="flex gap-1">
            <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllCategories}>All</Button>
            <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={clearAllCategories}>One</Button>
          </div>
        </div>
        {#if uniqueCategories.length === 0}
          <div class="px-3 py-4 text-sm text-muted-foreground">No categories yet</div>
        {:else}
          <ScrollArea class="max-h-[220px] rounded-b-md border-t border-border/50">
            <div class="space-y-1 p-2">
              {#each uniqueCategories as cat (cat)}
                <label class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent">
                  <Checkbox checked={selectedCategories.has(cat)} onCheckedChange={() => toggleCategory(cat)} />
                  <span>{cat}</span>
                </label>
              {/each}
            </div>
          </ScrollArea>
        {/if}
      </PopoverContent>
    </Popover>

    <select id="linkf" class={selectClass} aria-label="Case link" bind:value={linkFilter}>
      {#each LINK_OPTIONS as opt (opt.value)}
        <option value={opt.value}>{opt.label}</option>
      {/each}
    </select>

    <select id="sortc" class={selectClass} aria-label="Sort" bind:value={sortCreated}>
      <option value="desc">Newest first</option>
      <option value="asc">Oldest first</option>
    </select>

    <Button variant="outline" size="sm" onclick={applyQuery}>Apply</Button>

    {#snippet actions()}
      <Button variant="outline" size="sm" onclick={() => reload()} disabled={loading}>
        <RefreshCw class="mr-2 h-4 w-4" />
        Refresh
      </Button>
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if loading && !hasReports}
      <PageState variant="loading" skeleton="table" />
    {:else if pageError && !hasReports}
      <PageState variant="error" title="Reports unavailable" message={pageError} onRetry={reload} />
    {:else}
      {#if pageError}
        <div class="p-4">
          <Callout variant="danger">{pageError}</Callout>
        </div>
      {/if}
      {#if filteredItems.length === 0}
        <PageState variant="empty" title="No reports match your filters" />
      {:else}
        <table class="w-full text-sm">
          <thead class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
            <tr class="text-left text-xs font-medium text-muted-foreground">
              <th class="h-9 px-4">Report</th>
              <th class="h-9 px-4">Status</th>
              <th class="h-9 px-4">Category</th>
              <th class="h-9 px-4">Reporter</th>
              <th class="h-9 px-4">Target</th>
              <th class="h-9 px-4">Case</th>
              <th class="h-9 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            {#each filteredItems as row (row.snowflakeID)}
              <tr class="{moderationReportTableRowClass(row.status)}">
                <td class="px-4 py-2 font-mono text-[0.8125rem] text-muted-foreground" title={row.snowflakeID}>
                  {row.snowflakeID ? `…${String(row.snowflakeID).slice(-8)}` : '—'}
                </td>
                <td class="px-4 py-2">
                  <Badge variant={reportStatusVariant(row.status)}>{toTitleCaseLabel(row.status)}</Badge>
                </td>
                <td class="px-4 py-2">{toTitleCaseLabel(row.category ?? 'other')}</td>
                <td class="max-w-[220px] px-4 py-2">
                  <MemberWithAvatar
                    userId={row.reporterUserId}
                    member={row.reporterUserId ? memberMap[row.reporterUserId] : null}
                    fallbackDisplay={row.reporterDisplayName}
                  />
                </td>
                <td class="max-w-[220px] px-4 py-2">
                  <MemberWithAvatar
                    userId={row.reportedUserId}
                    member={row.reportedUserId ? memberMap[row.reportedUserId] : null}
                    fallbackDisplay={row.reportedDisplayName}
                    whenEmpty="No target"
                  />
                </td>
                <td class="px-4 py-2 text-xs text-muted-foreground">
                  {#if row.caseId}
                    <a class="text-primary underline" href="/u/{data.serverId}/moderation/cases/{row.caseId}">Open</a>
                  {:else}
                    —
                  {/if}
                </td>
                <td class="whitespace-nowrap px-4 py-2 text-right">
                  {#if row.status === 'new'}
                    <Button
                      size="sm"
                      variant="outline"
                      onclick={() => goto(`/u/${data.serverId}/moderation/reports/${row.snowflakeID}`)}
                    >
                      Review
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      class="ml-2"
                      disabled={Boolean(actionPending[row.snowflakeID])}
                      onclick={() => quickTriage(row.snowflakeID, 'dismissed')}
                    >
                      Dismiss
                    </Button>
                  {/if}
                  <Button
                    size="sm"
                    variant="outline"
                    class="ml-2"
                    onclick={() => goto(`/u/${data.serverId}/moderation/reports/${row.snowflakeID}`)}
                  >
                    View
                  </Button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    {/if}
  </PageBody>
</Page>

