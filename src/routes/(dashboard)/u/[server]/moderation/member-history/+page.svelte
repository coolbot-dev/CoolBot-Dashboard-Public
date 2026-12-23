<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import { goto } from '$app/navigation';
  import * as Table from '$lib/components/ui/table';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import StatusBadge from '$lib/components/ui/status-badge.svelte';
  import { Callout, Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import DiscordEntityPicker, { type DiscordEntityOption } from '$lib/components/ui/DiscordEntityPicker.svelte';
  import MemberWithAvatar from '$lib/components/moderation/MemberWithAvatar.svelte';
  import TrustTierDot from '$lib/components/moderation/TrustTierDot.svelte';
  import { moderationRealtime } from '$lib/client/moderationRealtime';
  import { filterMemberIdsNeedingBulkProfile, mergeBulkMemberProfileResponse } from '$lib/moderation/memberHydration';
  import {
    formatModerationActionDetails,
    humanizeModerationActionType
  } from '$lib/moderation/formatModerationActionDetails';
  import {
    formatSignalFeature,
    formatTrustConfidenceDisplay,
    moderationStore,
    type ModerationSignalRow
  } from '$lib/stores/moderationStore';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import ModerationSignalTypeLabel from '$lib/components/moderation/ModerationSignalTypeLabel.svelte';
  import { moderationTableSignalsFromTrustGet } from '$lib/moderation/trustResponseSignals';

  let { data }: { data: PageData } = $props();

  let selectedUserId = $state('');
  let memberMap = $state<Record<string, any>>({ ...((data as { memberMap?: Record<string, any> }).memberMap ?? {}) });
  let channelMap = $state<Record<string, string>>({ ...((data as { channelMap?: Record<string, string> }).channelMap ?? {}) });
  let messageRows = $state<any[]>([]);
  let actionRows = $state<any[]>([]);
  let trustProfile = $state<any | null>(null);
  let userSignalsPreview = $state<ModerationSignalRow[]>([]);
  let trustPending = $state(false);
  let loadError = $state<string | null>(null);
  let pending = $state(false);
  let ackPendingId = $state<string | null>(null);

  const guildState = $derived($moderationStore[data.serverId] ?? { context: null });
  const canModerate = $derived(Boolean((guildState as { context?: { canModerate?: boolean } }).context?.canModerate));

  const userOptions = $derived<DiscordEntityOption[]>(
    Object.entries(memberMap ?? {}).map(([id, member]: [string, any]) => ({
      id,
      label: String(
        member?.displayName ??
          member?.object_name ??
          member?.global_name ??
          member?.username ??
          member?.user_name ??
          'Unknown user'
      ),
      kind: 'member'
    }))
  );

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

  function channelLabel(channelId?: string | null) {
    if (!channelId) return '—';
    return channelMap[String(channelId)] ?? 'Unknown channel';
  }

  function messageTimestampMs(row: any): number | null {
    const raw = row?.timeCreated ?? row?.time_created ?? row?.createdAt;
    if (raw == null || raw === '') return null;
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
  }

  function formatMessageTime(row: any): string {
    const ms = messageTimestampMs(row);
    if (ms == null) return '—';
    return new Date(ms).toLocaleString();
  }

  function formatSignalDetected(ms: number | undefined): string {
    if (ms == null || !Number.isFinite(ms) || ms <= 0) return '—';
    return new Date(ms).toLocaleString();
  }

  function gotoMemberWorkspace() {
    const id = String(selectedUserId ?? '').trim();
    if (!id) return;
    goto(`/u/${data.serverId}/members/${encodeURIComponent(id)}?tab=moderation`);
  }

  async function loadHistory() {
    const uid = String(selectedUserId ?? '').trim();
    if (!uid) {
      loadError = 'Choose a member to load history.';
      return;
    }
    loadError = null;
    pending = true;
    trustPending = true;
    messageRows = [];
    actionRows = [];
    trustProfile = null;
    userSignalsPreview = [];
    try {
      const [msgRes, actRes, trustRes] = await Promise.all([
        moderationRealtime.searchMessages(data.serverId, { authorUserId: uid, limit: 200 }),
        moderationRealtime.listActions(data.serverId, { targetUserId: uid, limit: 200 }),
        moderationRealtime.getTrust(data.serverId, uid, 200).catch(() => null)
      ]);
      messageRows = Array.isArray(msgRes?.items) ? msgRes.items : [];
      actionRows = Array.isArray(actRes?.items) ? actRes.items : [];
      trustProfile = trustRes?.profile ?? null;
      userSignalsPreview = moderationTableSignalsFromTrustGet(
        trustRes as Record<string, unknown> | null | undefined,
        data.serverId
      );
      const ids = new Set<string>([uid]);
      for (const a of actionRows) {
        if (a?.actorUserId) ids.add(String(a.actorUserId));
      }
      await fetchBulkMembers([...ids]);
    } catch (e) {
      loadError = e instanceof Error ? e.message : 'Failed to load history';
    } finally {
      pending = false;
      trustPending = false;
    }
  }

  async function acknowledgeSignal(signalId: string) {
    if (!canModerate || !signalId) return;
    ackPendingId = signalId;
    try {
      await moderationRealtime.acknowledgeSignal(data.serverId, signalId);
      await loadHistory();
    } catch (e) {
      toast.fail(e, 'Ack failed');
    } finally {
      ackPendingId = null;
    }
  }

  onMount(() => {
    let cancelled = false;
    (async () => {
      try {
        const ctx = await moderationRealtime.getContext(data.serverId);
        if (cancelled) return;
        const mm = (ctx?.memberMap ?? {}) as Record<string, any>;
        const cm = (ctx?.channelMap ?? {}) as Record<string, string>;
        if (Object.keys(mm).length > 0) memberMap = { ...memberMap, ...mm };
        if (Object.keys(cm).length > 0) channelMap = { ...channelMap, ...cm };
      } catch {
        /* ignore */
      }
    })();
    const initial = String((data as { initialUserId?: string }).initialUserId ?? '').trim();
    if (initial) {
      selectedUserId = initial;
      void loadHistory();
    }
    return () => {
      cancelled = true;
    };
  });
</script>

<svelte:head>
  <title>Member history</title>
</svelte:head>

{#snippet sectionHeader(title: string)}
  <div class="border-y border-border bg-muted/30 px-4 py-2 first:border-t-0">
    <h2 class="font-serif text-sm font-semibold">{title}</h2>
  </div>
{/snippet}

<Tooltip.Provider>
  <Page>
    <PageToolbar>
      <div class="w-64 max-w-full">
        <DiscordEntityPicker
          id="memberPick"
          kind="member"
          options={userOptions}
          bind:value={selectedUserId}
          placeholder="Select a member"
          searchPlaceholder="Search members"
          emptyLabel="No members in cache — pick from list after context loads"
        />
      </div>
      <Button type="button" size="sm" disabled={pending} onclick={() => loadHistory()}>
        {pending ? 'Loading…' : 'Load history'}
      </Button>
      {#snippet actions()}
        <Button type="button" variant="secondary" size="sm" disabled={!selectedUserId.trim()} onclick={() => gotoMemberWorkspace()}>
          Unified member view
        </Button>
        <Button type="button" variant="outline" size="sm" onclick={() => goto(`/u/${data.serverId}/moderation/messages`)}>
          Message explorer
        </Button>
      {/snippet}
    </PageToolbar>

    <PageBody width="full" flush>
      {#if loadError}
        <div class="p-4 pb-0"><Callout variant="danger">{loadError}</Callout></div>
      {/if}

      {#if !selectedUserId.trim()}
        <PageState variant="empty" title="Select a member" message="Pick a member above and load their moderation history." />
      {:else if pending && actionRows.length === 0 && messageRows.length === 0}
        <PageState variant="loading" skeleton="table" />
      {:else}
        {@render sectionHeader('Trust & signals')}
        <div class="space-y-3 p-4 text-sm">
          {#if trustPending}
            <p class="text-muted-foreground">Loading trust…</p>
          {:else if trustProfile}
            <div class="flex flex-wrap items-center gap-2">
              <TrustTierDot tier={trustProfile.riskTier} />
              <Badge variant="outline" class="tabular-nums">Score {Number(trustProfile.trustScore ?? 0).toFixed(1)}</Badge>
              <span class="text-muted-foreground">
                Confidence {formatTrustConfidenceDisplay(trustProfile.confidence)}
              </span>
            </div>
          {:else}
            <p class="text-muted-foreground">No trust profile yet.</p>
          {/if}
          <div class="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" href="/u/{data.serverId}/moderation/signals?user={encodeURIComponent(selectedUserId.trim())}">
              All signals (guild queue)
            </Button>
          </div>
        </div>
        {#if userSignalsPreview.length > 0}
          <table class="w-full text-sm">
            <Table.Header class="border-t border-border">
              <Table.Row>
                <Table.Head class="h-9">Feature</Table.Head>
                <Table.Head class="h-9">Signal</Table.Head>
                <Table.Head class="h-9">Severity</Table.Head>
                <Table.Head class="h-9">Status</Table.Head>
                <Table.Head class="h-9 whitespace-nowrap">Detected</Table.Head>
                <Table.Head class="h-9 text-right">Action</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each userSignalsPreview as s}
                <Table.Row>
                  <Table.Cell>
                    <Badge variant="outline" class="text-xs font-normal">{formatSignalFeature(s)}</Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <ModerationSignalTypeLabel signalType={s.signalType} />
                  </Table.Cell>
                  <Table.Cell>{s.severity ?? '—'}</Table.Cell>
                  <Table.Cell>
                    {#if s.status}
                      <StatusBadge status={s.status} />
                    {:else}
                      —
                    {/if}
                  </Table.Cell>
                  <Table.Cell class="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{formatSignalDetected(s.detectedAt)}</Table.Cell>
                  <Table.Cell class="text-right">
                    {#if String(s.status ?? '').toLowerCase() === 'active' && canModerate}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={ackPendingId === String(s.snowflakeID)}
                        onclick={() => acknowledgeSignal(String(s.snowflakeID))}
                      >
                        Ack
                      </Button>
                    {:else}
                      <span class="text-muted-foreground">—</span>
                    {/if}
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </table>
        {:else if !trustPending}
          <p class="border-t border-border px-4 py-3 text-sm text-muted-foreground">
            No active signals to acknowledge for this member.
          </p>
        {/if}

        {@render sectionHeader('Moderation actions')}
        {#if actionRows.length === 0}
          <p class="px-4 py-6 text-center text-sm text-muted-foreground">No actions found for this member.</p>
        {:else}
          <table class="w-full text-sm">
            <Table.Header>
              <Table.Row>
                <Table.Head class="h-9">Type</Table.Head>
                <Table.Head class="h-9">Case</Table.Head>
                <Table.Head class="h-9">Actor</Table.Head>
                <Table.Head class="h-9">Details</Table.Head>
                <Table.Head class="h-9">Result</Table.Head>
                <Table.Head class="h-9">When</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each actionRows as row}
                {@const actionDetails = formatModerationActionDetails(row, channelLabel)}
                <Table.Row>
                  <Table.Cell class="whitespace-nowrap">{humanizeModerationActionType(row.actionType)}</Table.Cell>
                  <Table.Cell>
                    {#if row.caseId}
                      <a class="text-primary underline" href="/u/{data.serverId}/moderation/cases/{row.caseId}">Open</a>
                    {:else}
                      <span class="text-muted-foreground">—</span>
                    {/if}
                  </Table.Cell>
                  <Table.Cell class="max-w-[180px]">
                    <MemberWithAvatar
                      userId={row.actorUserId}
                      member={row.actorUserId ? memberMap[row.actorUserId] : null}
                      whenEmpty="—"
                    />
                  </Table.Cell>
                  <Table.Cell class="max-w-[min(380px,50vw)] text-xs text-muted-foreground">
                    <span class="line-clamp-3" title={actionDetails}>{actionDetails}</span>
                  </Table.Cell>
                  <Table.Cell>
                    <Badge variant={row.discordSuccess ? 'success' : 'danger'}>{row.discordSuccess ? 'OK' : 'Failed'}</Badge>
                  </Table.Cell>
                  <Table.Cell class="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                    {row.executedAt ? new Date(row.executedAt).toLocaleString() : '—'}
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </table>
        {/if}

        {@render sectionHeader('Indexed messages')}
        {#if messageRows.length === 0}
          <p class="px-4 py-6 text-center text-sm text-muted-foreground">No indexed messages for this author.</p>
        {:else}
          <table class="w-full text-sm">
            <Table.Header>
              <Table.Row>
                <Table.Head class="h-9">Preview</Table.Head>
                <Table.Head class="h-9">Channel</Table.Head>
                <Table.Head class="h-9">Status</Table.Head>
                <Table.Head class="h-9">Created</Table.Head>
                <Table.Head class="h-9 text-right">Link</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each messageRows as row}
                <Table.Row>
                  <Table.Cell class="max-w-[min(480px,60vw)]">
                    <div class="truncate text-sm">{row.contentRaw || '(no content)'}</div>
                  </Table.Cell>
                  <Table.Cell class="text-sm">{channelLabel((row as any).channelId ?? (row as any).channelID)}</Table.Cell>
                  <Table.Cell>
                    <StatusBadge status={row.deleted ? 'error' : 'active'} label={row.deleted ? 'Deleted' : 'Active'} />
                  </Table.Cell>
                  <Table.Cell class="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{formatMessageTime(row)}</Table.Cell>
                  <Table.Cell class="text-right">
                    {#if (row as any).jumpUrl}
                      <Button size="sm" variant="outline" href={(row as any).jumpUrl} target="_blank" rel="noreferrer">
                        Discord
                      </Button>
                    {:else}
                      <span class="text-muted-foreground">—</span>
                    {/if}
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </table>
        {/if}
      {/if}
    </PageBody>
  </Page>
</Tooltip.Provider>