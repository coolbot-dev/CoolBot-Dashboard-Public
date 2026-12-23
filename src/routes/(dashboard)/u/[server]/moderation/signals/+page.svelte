<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import { page } from '$app/stores';
  import * as Table from '$lib/components/ui/table';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Switch } from '$lib/components/ui/switch';
  import StatusBadge from '$lib/components/ui/status-badge.svelte';
  import { Callout, Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import MemberWithAvatar from '$lib/components/moderation/MemberWithAvatar.svelte';
  import { moderationRealtime } from '$lib/client/moderationRealtime';
  import {
    formatSignalFeature,
    moderationStore,
    normalizeModerationSignalRow,
    type ModerationSignalRow
  } from '$lib/stores/moderationStore';
  import { filterMemberIdsNeedingBulkProfile, mergeBulkMemberProfileResponse } from '$lib/moderation/memberHydration';
  import { RefreshCw, Search } from 'lucide-svelte';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import ModerationSignalTypeLabel from '$lib/components/moderation/ModerationSignalTypeLabel.svelte';
  import { getModerationSignalTypeInfo } from '$lib/moderation/signalTypeInfo';
  import { describeModerationSignalEvidence } from '$lib/moderation/signalEvidence';

  let { data }: { data: PageData } = $props();

  let loadError = $state<string | null>(null);
  let refreshing = $state(false);
  let initialized = $state(false);
  /** When both off, API requests all statuses */
  let includeActive = $state(true);
  let includeAcknowledged = $state(false);
  let enrichedOnly = $state(false);
  let last48HoursOnly = $state(false);
  let searchQuery = $state('');

  /** From URL ?user= for deep links from member workspace */
  const initialUserFilter = $derived(($page.url.searchParams.get('user') ?? '').trim());

  let memberMap = $state<Record<string, any>>({});
  let channelMap = $state<Record<string, string>>({});

  function channelNameForEvidence(channelId: string | undefined | null): string | undefined {
    if (!channelId) return undefined;
    const n = channelMap[String(channelId)];
    return n && n !== 'Unknown channel' ? n : undefined;
  }

  function signalEvidenceLine(row: ModerationSignalRow): string {
    return describeModerationSignalEvidence(row, channelNameForEvidence);
  }

  const guildState = $derived($moderationStore[data.serverId] ?? { context: null, signals: [] as ModerationSignalRow[] });
  const canModerate = $derived(Boolean(guildState.context?.canModerate));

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
      /* ignore */
    }
  }

  function statusesForApi(): string[] | undefined {
    const s: string[] = [];
    if (includeActive) s.push('active');
    if (includeAcknowledged) s.push('acknowledged');
    if (s.length === 0) return undefined;
    return s;
  }

  function normalizeSignals(rawList: unknown): ModerationSignalRow[] {
    if (!Array.isArray(rawList)) return [];
    const rows: ModerationSignalRow[] = [];
    for (const row of rawList) {
      if (!row || typeof row !== 'object') continue;
      const n = normalizeModerationSignalRow(data.serverId, row as Record<string, unknown>);
      if (n) rows.push(n);
    }
    return rows;
  }

  async function refreshList() {
    loadError = null;
    refreshing = true;
    try {
      const sinceMs = last48HoursOnly ? Date.now() - 48 * 60 * 60 * 1000 : undefined;
      const statuses = statusesForApi();
      const res = await moderationRealtime.listSignals(data.serverId, {
        ...(initialUserFilter ? { userId: initialUserFilter } : {}),
        ...(statuses != null ? { statuses } : {}),
        ...(sinceMs != undefined ? { sinceDetectedAt: sinceMs } : {}),
        enrichedOnly,
        limit: last48HoursOnly ? 500 : 200
      });
      const items = normalizeSignals(res?.items);
      moderationStore.setSignals(data.serverId, items);
      const ids = items.map((i) => i.userId).filter(Boolean) as string[];
      await fetchBulkMembers(ids);
    } catch (e) {
      loadError = e instanceof Error ? e.message : 'Failed to load signals';
    } finally {
      refreshing = false;
      initialized = true;
    }
  }

  function severityVariant(severity: string | null | undefined): 'danger' | 'warning' | 'info' | 'muted' {
    switch (String(severity ?? '').toLowerCase()) {
      case 'critical':
      case 'high':
        return 'danger';
      case 'medium':
        return 'warning';
      case 'low':
        return 'info';
      default:
        return 'muted';
    }
  }

  function setIncludeActive(next: boolean) {
    if (next === includeActive) return;
    includeActive = next;
    void refreshList();
  }

  function setIncludeAcknowledged(next: boolean) {
    if (next === includeAcknowledged) return;
    includeAcknowledged = next;
    void refreshList();
  }

  function setLast48(next: boolean) {
    if (next === last48HoursOnly) return;
    last48HoursOnly = next;
    void refreshList();
  }

  function setEnrichedOnly(next: boolean) {
    if (next === enrichedOnly) return;
    enrichedOnly = next;
    void refreshList();
  }

  async function acknowledgeSignal(signalId: string) {
    if (!canModerate) return;
    try {
      await moderationRealtime.acknowledgeSignal(data.serverId, signalId);
      await refreshList();
    } catch (e) {
      toast.fail(e, 'Ack failed');
    }
  }

  onMount(() => {
    let active = true;
    (async () => {
      try {
        const ctx = await moderationRealtime.getContext(data.serverId);
        if (!active) return;
        const cm = (ctx?.channelMap ?? {}) as Record<string, string>;
        if (Object.keys(cm).length > 0) channelMap = { ...channelMap, ...cm };
        await refreshList();
      } catch (e) {
        if (!active) return;
        loadError = e instanceof Error ? e.message : 'Failed to initialize';
      }
    })();
    return () => {
      active = false;
    };
  });

  let storeMerged = $derived(guildState.signals ?? []);

  /** Prefer live store when it has rows; keeps WS updates visible without full refresh */
  let displayRows = $derived.by(() => {
    const fromStore = storeMerged ?? [];
    if (fromStore.length > 0) return fromStore;
    return [];
  });

  let bootstrapBusy = $state(false);

  async function warmTrustScores() {
    // TODO(ConfirmDialog): replace native prompt/confirm with a dialog.
    const cap = prompt(
      'Score up to how many cached members? (1–5000; uses analytics + moderation history; large values can take time.)',
      '500'
    );
    if (cap == null) return;
    const n = Number.parseInt(String(cap).trim(), 10);
    if (!Number.isFinite(n) || n < 1 || n > 5000) {
      toast.warning('Enter a whole number between 1 and 5000.');
      return;
    }
    if (!confirm(`Compute trust scores for up to ${n} members currently loaded in bot memory? This is safe but may take a minute.`)) {
      return;
    }
    bootstrapBusy = true;
    try {
      const out = await moderationRealtime.bootstrapTrustScores(data.serverId, n);
      toast.success(
        `Scored ${out?.rescored ?? 0} members (cap ${out?.capRequested ?? n}). Reload member views to see updates.`
      );
    } catch (e) {
      toast.fail(e, 'Bootstrap failed.');
    } finally {
      bootstrapBusy = false;
    }
  }

  function formatSignalTs(ms: number | undefined): string {
    if (ms == null || !Number.isFinite(ms) || ms <= 0) return '—';
    return new Date(ms).toLocaleString();
  }

  let filteredRows = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = displayRows;
    if (!q) return base;
    return base.filter((row) => {
      const uid = (row.userId ?? '').toLowerCase();
      const typ = (row.signalType ?? '').toLowerCase();
      const typTitle = getModerationSignalTypeInfo(row.signalType).title.toLowerCase();
      const feat = formatSignalFeature(row).toLowerCase();
      const ai = (row.llmLabel ?? '').toLowerCase();
      const st = (row.status ?? '').toLowerCase();
      const sev = (row.severity ?? '').toLowerCase();
      const ev = signalEvidenceLine(row).toLowerCase();
      return (
        uid.includes(q) ||
        typ.includes(q) ||
        typTitle.includes(q) ||
        feat.includes(q) ||
        ai.includes(q) ||
        st.includes(q) ||
        sev.includes(q) ||
        ev.includes(q)
      );
    });
  });

  let sortedFilteredRows = $derived.by(() => {
    const rows = [...filteredRows];
    rows.sort((a, b) => (b.detectedAt ?? 0) - (a.detectedAt ?? 0));
    return rows;
  });
</script>

<svelte:head>
  <title>Risk signals</title>
</svelte:head>

<Tooltip.Provider>
  <Page>
    <PageToolbar>
      <div class="relative w-72 max-w-full">
        <Search class="pointer-events-none absolute top-2 left-2 h-4 w-4 text-muted-foreground" />
        <Input
          class="h-8 pl-8"
          placeholder="Search member, feature, type, evidence, status…"
          bind:value={searchQuery}
          aria-label="Filter signals"
        />
      </div>

      <div class="flex items-center gap-1" title="Turn both off to load all statuses (server limit applies)">
        <Button
          type="button"
          size="sm"
          variant={includeActive ? 'default' : 'outline'}
          onclick={() => setIncludeActive(!includeActive)}
        >
          Active
        </Button>
        <Button
          type="button"
          size="sm"
          variant={includeAcknowledged ? 'default' : 'outline'}
          onclick={() => setIncludeAcknowledged(!includeAcknowledged)}
        >
          Acknowledged
        </Button>
      </div>

      <div class="flex items-center gap-2">
        <Switch id="sig-48h" checked={last48HoursOnly} onCheckedChange={(v) => setLast48(v)} />
        <Label for="sig-48h" class="cursor-pointer text-sm font-normal">Last 48 hours</Label>
      </div>
      <div class="flex items-center gap-2">
        <Switch id="sig-enriched" checked={enrichedOnly} onCheckedChange={(v) => setEnrichedOnly(v)} />
        <Label for="sig-enriched" class="cursor-pointer text-sm font-normal">Enriched only</Label>
      </div>

      {#if initialUserFilter}
        <Badge variant="info" class="w-fit">Filtered: one member</Badge>
      {/if}

      {#snippet actions()}
        {#if canModerate}
          <Button type="button" variant="secondary" size="sm" disabled={bootstrapBusy} onclick={() => warmTrustScores()}>
            Warm trust scores
          </Button>
        {/if}
        <Button type="button" variant="outline" size="sm" disabled={refreshing} onclick={() => refreshList()}>
          <RefreshCw class={`mr-1 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      {/snippet}
    </PageToolbar>

    <PageBody width="full" flush>
      {#if loadError && sortedFilteredRows.length === 0}
        <PageState variant="error" title="Could not load signals" message={loadError} onRetry={() => refreshList()} />
      {:else if !initialized && sortedFilteredRows.length === 0}
        <PageState variant="loading" skeleton="table" />
      {:else if sortedFilteredRows.length === 0}
        <PageState
          variant="empty"
          title={displayRows.length === 0 ? 'No signals match the current filters' : 'No rows match your search'}
        />
      {:else}
        {#if loadError}
          <div class="p-4 pb-0"><Callout variant="danger">{loadError}</Callout></div>
        {/if}
        <table class="w-full text-sm">
          <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
            <Table.Row>
              <Table.Head class="h-9">Member</Table.Head>
              <Table.Head class="h-9">Feature</Table.Head>
              <Table.Head class="h-9">Signal</Table.Head>
              <Table.Head class="h-9">Evidence</Table.Head>
              <Table.Head class="h-9">Severity</Table.Head>
              <Table.Head class="h-9">Status</Table.Head>
              <Table.Head class="h-9 whitespace-nowrap">Detected</Table.Head>
              <Table.Head class="h-9 whitespace-nowrap">Expires</Table.Head>
              <Table.Head class="h-9">AI label</Table.Head>
              <Table.Head class="h-9 text-right">Action</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each sortedFilteredRows as row}
              {@const uid = row.userId ?? ''}
              <Table.Row>
                <Table.Cell class="max-w-[200px]">
                  {#if uid}
                    <MemberWithAvatar userId={uid} member={memberMap[uid]} whenEmpty={uid} />
                    <a class="block text-xs text-primary underline" href="/u/{data.serverId}/members/{uid}?tab=moderation"
                      >Workspace</a
                    >
                  {:else}
                    <span class="text-muted-foreground">—</span>
                  {/if}
                </Table.Cell>
                <Table.Cell>
                  <Badge variant="outline" class="text-xs font-normal">{formatSignalFeature(row)}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <ModerationSignalTypeLabel signalType={row.signalType} />
                </Table.Cell>
                <Table.Cell
                  class="max-w-[min(28rem,50vw)] text-xs leading-snug text-muted-foreground"
                  title={signalEvidenceLine(row)}
                >
                  {signalEvidenceLine(row)}
                </Table.Cell>
                <Table.Cell>
                  {#if row.severity}
                    <Badge variant={severityVariant(row.severity)}>{row.severity}</Badge>
                  {:else}
                    <span class="text-muted-foreground">—</span>
                  {/if}
                </Table.Cell>
                <Table.Cell>
                  {#if row.status}
                    <StatusBadge status={row.status} />
                  {:else}
                    <span class="text-muted-foreground">—</span>
                  {/if}
                </Table.Cell>
                <Table.Cell class="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{formatSignalTs(row.detectedAt)}</Table.Cell>
                <Table.Cell class="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{formatSignalTs(row.expiresAt)}</Table.Cell>
                <Table.Cell class="max-w-[220px] truncate text-xs text-muted-foreground">
                  {row.llmLabel ?? '—'}
                  {#if row.llmConfidence != null}
                    <span class="ml-1 tabular-nums">({(row.llmConfidence * 100).toFixed(0)}%)</span>
                  {/if}
                </Table.Cell>
                <Table.Cell class="text-right">
                  {#if String(row.status ?? '').toLowerCase() === 'active' && canModerate}
                    <Button size="sm" variant="outline" onclick={() => acknowledgeSignal(row.snowflakeID)}> Ack </Button>
                  {:else}
                    <span class="text-muted-foreground">—</span>
                  {/if}
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </table>
      {/if}
    </PageBody>
  </Page>
</Tooltip.Provider>