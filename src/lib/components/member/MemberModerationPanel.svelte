<script lang="ts">
  import { onMount } from 'svelte';
  import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';
  import * as Table from '$lib/components/ui/table';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import MemberWithAvatar from '$lib/components/moderation/MemberWithAvatar.svelte';
  import TrustSignalsHelpDialog from '$lib/components/moderation/TrustSignalsHelpDialog.svelte';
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
    type ModerationSignalRow
  } from '$lib/stores/moderationStore';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import ModerationSignalTypeLabel from '$lib/components/moderation/ModerationSignalTypeLabel.svelte';
  import { describeModerationSignalEvidence } from '$lib/moderation/signalEvidence';
  import { moderationTableSignalsFromTrustGet } from '$lib/moderation/trustResponseSignals';

  let {
    serverId,
    userId,
    canModerate = false
  }: { serverId: string; userId: string; canModerate?: boolean } = $props();

  let memberMap = $state<Record<string, any>>({});
  let channelMap = $state<Record<string, string>>({});
  let messageRows = $state<any[]>([]);
  let actionRows = $state<any[]>([]);
  let trustProfile = $state<any | null>(null);
  let userSignals = $state<ModerationSignalRow[]>([]);
  let loadError = $state<string | null>(null);
  let pending = $state(false);
  let trustPending = $state(false);
  let ackPendingId = $state<string | null>(null);
  let helpOpen = $state(false);

  function channelLabel(channelId?: string | null) {
    if (!channelId) return '—';
    return channelMap[String(channelId)] ?? 'Unknown channel';
  }

  function signalEvidenceLine(row: ModerationSignalRow): string {
    return describeModerationSignalEvidence(row, (id) => {
      if (!id) return undefined;
      const l = channelLabel(id);
      if (l === '—' || l === 'Unknown channel') return undefined;
      return l;
    });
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

  function formatScoreImpact(value: number | undefined): string {
    if (value == null || !Number.isFinite(value)) return '—';
    return `-${value.toFixed(1)}`;
  }

  function formatTimestamp(ms: number | undefined): string {
    if (ms == null || !Number.isFinite(ms) || ms <= 0) return '—';
    return new Date(ms).toLocaleString();
  }

  function isSignalActiveNow(signal: ModerationSignalRow): boolean {
    const status = String(signal.status ?? '').toLowerCase();
    if (status !== 'active') return false;
    const exp = signal.expiresAt;
    if (exp == null || !Number.isFinite(exp)) return true;
    return exp >= Date.now();
  }

  let positiveRows = $derived.by(() => {
    const pf = trustProfile?.positiveFactors;
    if (!pf || typeof pf !== 'object') return [] as Array<{ key: string; value: number }>;
    return Object.entries(pf as Record<string, unknown>)
      .map(([key, raw]) => ({ key, value: Number(raw) }))
      .filter((row) => Number.isFinite(row.value))
      .sort((a, b) => b.value - a.value);
  });

  let riskRows = $derived.by(() => {
    const rf = trustProfile?.riskFactors;
    if (!rf || typeof rf !== 'object') return [] as Array<{ key: string; value: number }>;
    return Object.entries(rf as Record<string, unknown>)
      .map(([key, raw]) => ({ key, value: Number(raw) }))
      .filter((row) => Number.isFinite(row.value))
      .sort((a, b) => b.value - a.value);
  });

  async function fetchBulkMembers(memberIds: string[]) {
    const unique = [...new Set(memberIds.filter(Boolean))] as string[];
    const missing = filterMemberIdsNeedingBulkProfile(memberMap, unique);
    if (missing.length === 0) return;
    try {
      const response = await fetch('/api/bulk-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId, memberIds: missing })
      });
      if (!response.ok) return;
      const json = await response.json();
      const fetched = (json?.data ?? {}) as Record<string, any>;
      memberMap = mergeBulkMemberProfileResponse(memberMap, fetched, missing);
    } catch {
      /* best-effort */
    }
  }

  async function loadHistory() {
    const uid = String(userId ?? '').trim();
    if (!uid) {
      loadError = 'Missing member.';
      return;
    }
    loadError = null;
    pending = true;
    messageRows = [];
    actionRows = [];
    try {
      const [msgRes, actRes] = await Promise.all([
        moderationRealtime.searchMessages(serverId, { authorUserId: uid, limit: 200 }),
        moderationRealtime.listActions(serverId, { targetUserId: uid, limit: 200 })
      ]);
      messageRows = Array.isArray(msgRes?.items) ? msgRes.items : [];
      actionRows = Array.isArray(actRes?.items) ? actRes.items : [];
      const ids = new Set<string>([uid]);
      for (const a of actionRows) {
        if (a?.actorUserId) ids.add(String(a.actorUserId));
      }
      await fetchBulkMembers([...ids]);
    } catch (e) {
      loadError = e instanceof Error ? e.message : 'Failed to load history';
    } finally {
      pending = false;
    }
  }

  async function loadTrustAndSignals() {
    const uid = String(userId ?? '').trim();
    if (!uid) return;
    trustPending = true;
    try {
      const trustRes = await moderationRealtime.getTrust(serverId, uid, 200);
      trustProfile = trustRes?.profile ?? null;
      userSignals = moderationTableSignalsFromTrustGet(
        trustRes as Record<string, unknown> | null | undefined,
        serverId
      );
    } catch {
      trustProfile = null;
      userSignals = [];
    } finally {
      trustPending = false;
    }
  }

  async function acknowledge(signalId: string) {
    if (!canModerate || !signalId) return;
    ackPendingId = signalId;
    try {
      await moderationRealtime.acknowledgeSignal(serverId, signalId);
      await loadTrustAndSignals();
    } catch {
      /* toast optional */
    } finally {
      ackPendingId = null;
    }
  }

  let loadedKey = $state<string | null>(null);
  $effect(() => {
    const s = serverId;
    const u = String(userId ?? '').trim();
    if (!u) return;
    const key = `${s}:${u}`;
    if (loadedKey === key) return;
    loadedKey = key;
    void loadHistory();
    void loadTrustAndSignals();
  });

  onMount(() => {
    let cancelled = false;
    (async () => {
      try {
        const ctx = await moderationRealtime.getContext(serverId);
        if (cancelled) return;
        const mm = (ctx?.memberMap ?? {}) as Record<string, any>;
        const cm = (ctx?.channelMap ?? {}) as Record<string, string>;
        if (Object.keys(mm).length > 0) memberMap = { ...memberMap, ...mm };
        if (Object.keys(cm).length > 0) channelMap = { ...channelMap, ...cm };
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  });
</script>

<Tooltip.Provider>
<div class="space-y-4">
  <Card>
    <CardHeader class="pb-2">
      <div class="flex items-center justify-between gap-2">
        <CardTitle class="text-base">Trust &amp; signals</CardTitle>
        <Button type="button" size="sm" variant="outline" onclick={() => (helpOpen = true)}>How scoring works</Button>
      </div>
    </CardHeader>
    <CardContent class="space-y-3 text-sm">
      {#if trustPending}
        <p class="text-muted-foreground">Loading trust…</p>
      {:else if trustProfile}
        <div class="flex flex-wrap items-center gap-2">
          <TrustTierDot tier={trustProfile.riskTier} />
          <Badge variant="outline">Score {Number(trustProfile.trustScore ?? 0).toFixed(1)}</Badge>
          <span class="text-muted-foreground">Confidence {formatTrustConfidenceDisplay(trustProfile.confidence)}</span>
        </div>
      {:else}
        <p class="text-muted-foreground">No trust profile yet.</p>
      {/if}
      <div class="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" href="/u/{serverId}/moderation/signals?user={encodeURIComponent(userId)}">
          All signals for member
        </Button>
        <Button size="sm" variant="outline" href="/u/{serverId}/moderation/messages">Message explorer</Button>
      </div>
      {#if !trustPending && trustProfile && userSignals.length === 0}
        <p class="text-muted-foreground">
          No <strong>active</strong> anomaly signals (or none returned for this member). Score can still reflect
          engagement, tenure, moderation history, and factors from expired or acknowledged rows.
        </p>
      {/if}
      {#if userSignals.length > 0}
        <div class="overflow-x-auto rounded-md border">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Feature</Table.Head>
                <Table.Head>Signal</Table.Head>
                <Table.Head>Evidence</Table.Head>
                <Table.Head>Severity</Table.Head>
                <Table.Head>Status</Table.Head>
                <Table.Head>Impact</Table.Head>
                <Table.Head class="whitespace-nowrap">Detected</Table.Head>
                <Table.Head>Active</Table.Head>
                <Table.Head class="whitespace-nowrap">Expires</Table.Head>
                <Table.Head>AI</Table.Head>
                <Table.Head class="text-right">Action</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each userSignals as s}
                <Table.Row>
                  <Table.Cell>
                    <Badge variant="outline" class="text-xs font-normal">{formatSignalFeature(s)}</Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <ModerationSignalTypeLabel signalType={s.signalType} />
                  </Table.Cell>
                  <Table.Cell
                    class="max-w-[min(28rem,55vw)] text-xs leading-snug text-muted-foreground"
                    title={signalEvidenceLine(s)}
                  >
                    {signalEvidenceLine(s)}
                  </Table.Cell>
                  <Table.Cell>{s.severity ?? '—'}</Table.Cell>
                  <Table.Cell>{s.status ?? '—'}</Table.Cell>
                  <Table.Cell class="font-mono text-xs">{formatScoreImpact(s.scoreImpact)}</Table.Cell>
                  <Table.Cell class="whitespace-nowrap text-xs text-muted-foreground">{formatTimestamp(s.detectedAt)}</Table.Cell>
                  <Table.Cell class="text-xs">{isSignalActiveNow(s) ? 'Yes' : 'No'}</Table.Cell>
                  <Table.Cell class="whitespace-nowrap text-xs text-muted-foreground">{formatTimestamp(s.expiresAt)}</Table.Cell>
                  <Table.Cell class="max-w-[220px] truncate text-xs text-muted-foreground">
                    {s.llmLabel ? `${s.llmLabel}` : '—'}
                  </Table.Cell>
                  <Table.Cell class="text-right">
                    {#if (s.status ?? '').toLowerCase() === 'active' && canModerate}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={ackPendingId === String(s.snowflakeID)}
                        onclick={() => acknowledge(String(s.snowflakeID))}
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
          </Table.Root>
        </div>
      {/if}
      {#if trustProfile}
        <div class="grid gap-3 pt-1 lg:grid-cols-2">
          <div class="rounded-md border p-3">
            <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Positive factors</p>
            {#if positiveRows.length === 0}
              <p class="text-xs text-muted-foreground">No factor rows yet.</p>
            {:else}
              <ul class="space-y-1">
                {#each positiveRows as r}
                  <li class="flex items-center justify-between gap-2 text-xs">
                    <span class="truncate font-mono">{r.key}</span>
                    <span class="font-mono text-success">+{r.value.toFixed(1)}</span>
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
          <div class="rounded-md border p-3">
            <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Risk factors (active penalties)</p>
            {#if riskRows.length === 0}
              <p class="text-xs text-muted-foreground">No active risk penalties.</p>
            {:else}
              <ul class="space-y-1">
                {#each riskRows as r}
                  <li class="flex items-center justify-between gap-2 text-xs">
                    <span class="truncate font-mono">{r.key}</span>
                    <span class="font-mono text-destructive">-{r.value.toFixed(1)}</span>
                  </li>
                {/each}
              </ul>
              <p class="mt-2 text-xs leading-relaxed text-muted-foreground">
                Totals sum <code class="text-[10px]">scoreImpact</code> for every active, unexpired row of that type — many
                rows stack (for example many <span class="font-mono">repetition_wave</span>). The table lists
                <strong>active</strong> rows (same set the scorer uses, up to 500). Open the
                <a class="text-primary underline" href="/u/{serverId}/moderation/signals?user={encodeURIComponent(userId)}"
                  >full queue</a
                >
                for the complete list.
              </p>
            {/if}
          </div>
        </div>
      {/if}
    </CardContent>
  </Card>

  <Card>
    <CardHeader class="pb-2">
      <CardTitle class="text-base">Moderation actions</CardTitle>
    </CardHeader>
    <CardContent class="p-0">
      <Table.Root>
        <Table.Header>
          <Table.Row>
            <Table.Head>Type</Table.Head>
            <Table.Head>Case</Table.Head>
            <Table.Head>Actor</Table.Head>
            <Table.Head>Details</Table.Head>
            <Table.Head>Result</Table.Head>
            <Table.Head>When</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#if pending}
            <Table.Row>
              <Table.Cell colspan={6} class="py-6 text-center text-sm text-muted-foreground">Loading…</Table.Cell>
            </Table.Row>
          {:else if actionRows.length === 0}
            <Table.Row>
              <Table.Cell colspan={6} class="py-6 text-center text-sm text-muted-foreground">
                No actions found for this member.
              </Table.Cell>
            </Table.Row>
          {:else}
            {#each actionRows as row}
              {@const actionDetails = formatModerationActionDetails(row, channelLabel)}
              <Table.Row>
                <Table.Cell class="whitespace-nowrap">{humanizeModerationActionType(row.actionType)}</Table.Cell>
                <Table.Cell>
                  {#if row.caseId}
                    <a class="text-primary underline" href="/u/{serverId}/moderation/cases/{row.caseId}">Open</a>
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
                  {#if row.discordSuccess}
                    <Badge variant="secondary">OK</Badge>
                  {:else}
                    <Badge variant="destructive">Failed</Badge>
                  {/if}
                </Table.Cell>
                <Table.Cell class="whitespace-nowrap text-xs text-muted-foreground">
                  {row.executedAt ? new Date(row.executedAt).toLocaleString() : '—'}
                </Table.Cell>
              </Table.Row>
            {/each}
          {/if}
        </Table.Body>
      </Table.Root>
    </CardContent>
  </Card>

  <Card>
    <CardHeader class="pb-2">
      <CardTitle class="text-base">Indexed messages</CardTitle>
    </CardHeader>
    <CardContent class="p-0">
      <Table.Root>
        <Table.Header>
          <Table.Row>
            <Table.Head>Preview</Table.Head>
            <Table.Head>Channel</Table.Head>
            <Table.Head>Status</Table.Head>
            <Table.Head>Created</Table.Head>
            <Table.Head class="text-right">Link</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#if pending}
            <Table.Row>
              <Table.Cell colspan={5} class="py-6 text-center text-sm text-muted-foreground">Loading…</Table.Cell>
            </Table.Row>
          {:else if messageRows.length === 0}
            <Table.Row>
              <Table.Cell colspan={5} class="py-6 text-center text-sm text-muted-foreground">
                No indexed messages for this author.
              </Table.Cell>
            </Table.Row>
          {:else}
            {#each messageRows as row}
              <Table.Row>
                <Table.Cell class="max-w-[min(480px,60vw)]">
                  <div class="truncate text-sm">{row.contentRaw || '(no content)'}</div>
                </Table.Cell>
                <Table.Cell class="text-sm">{channelLabel((row as any).channelId ?? (row as any).channelID)}</Table.Cell>
                <Table.Cell>
                  {#if row.deleted}
                    <Badge variant="destructive">Deleted</Badge>
                  {:else}
                    <Badge variant="outline">Active</Badge>
                  {/if}
                </Table.Cell>
                <Table.Cell class="whitespace-nowrap text-xs text-muted-foreground">{formatMessageTime(row)}</Table.Cell>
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
          {/if}
        </Table.Body>
      </Table.Root>
    </CardContent>
  </Card>

  {#if loadError}
    <p class="text-sm text-destructive">{loadError}</p>
  {/if}
</div>
</Tooltip.Provider>

<TrustSignalsHelpDialog bind:open={helpOpen} />
