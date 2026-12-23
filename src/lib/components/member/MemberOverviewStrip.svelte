<script lang="ts">
  import { moderationRealtime } from '$lib/client/moderationRealtime';
  import type { MemberActivitySnapshot, MemberLifecycleSnapshot } from '$lib/components/member/memberWorkspaceTypes';
  import type { MemberWorkspaceTabAvailability } from '$lib/server/memberWorkspaceLoad';
  import TrustTierDot from '$lib/components/moderation/TrustTierDot.svelte';
  import TrustSignalsHelpDialog from '$lib/components/moderation/TrustSignalsHelpDialog.svelte';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { formatTrustConfidenceDisplay } from '$lib/stores/moderationStore';
  import { activeSignalCountFromTrustGet } from '$lib/moderation/trustResponseSignals';

  let {
    serverId,
    userId,
    moderationView,
    tabAvailability,
    activityData,
    lifecycleData,
    lifecycleLoadError
  }: {
    serverId: string;
    userId: string;
    moderationView: boolean;
    tabAvailability: MemberWorkspaceTabAvailability;
    activityData: MemberActivitySnapshot | null;
    lifecycleData: MemberLifecycleSnapshot | null;
    lifecycleLoadError: string | null;
  } = $props();

  let trustProfile = $state<Record<string, unknown> | null>(null);
  let trustSignalsRowCount = $state<number | null>(null);
  let trustOverviewError = $state<string | null>(null);
  let trustPending = $state(false);
  let trustFetchedAtMs = $state<number | null>(null);
  let helpOpen = $state(false);

  function formatTs(ts: string | number | undefined): string {
    if (ts == null || ts === '') return '';
    try {
      return new Date(ts).toLocaleString();
    } catch {
      return '';
    }
  }

  async function loadTrustOverview() {
    if (!moderationView) return;
    trustPending = true;
    trustOverviewError = null;
    try {
      const res = await moderationRealtime.getTrust(serverId, userId, 200);
      trustProfile = (res?.profile as Record<string, unknown>) ?? null;
      trustSignalsRowCount = activeSignalCountFromTrustGet(
        res as Record<string, unknown> | null | undefined,
        serverId
      );
      trustFetchedAtMs = Date.now();
    } catch {
      trustProfile = null;
      trustSignalsRowCount = null;
      trustOverviewError = 'Could not load trust summary.';
      trustFetchedAtMs = Date.now();
    } finally {
      trustPending = false;
    }
  }

  $effect(() => {
    serverId;
    userId;
    moderationView;
    void loadTrustOverview();
  });

  function lifecycleSnippet(): string {
    if (!tabAvailability.lifecycle) {
      return 'Lifecycle is not enabled for your access on this server.';
    }
    const m = lifecycleData?.member as Record<string, unknown> | null | undefined;
    if (m && typeof m === 'object') {
      const stage = m.stage ?? m.stageId ?? m.stage_id;
      if (stage != null && String(stage).trim()) {
        return `Current stage: ${String(stage)}`;
      }
      return 'In lifecycle — open the Lifecycle tab for full detail.';
    }
    if (lifecycleLoadError === 'Member not found in lifecycle.') {
      return 'Not in lifecycle flow.';
    }
    if (lifecycleLoadError) {
      return lifecycleLoadError;
    }
    return 'Lifecycle is available — open the Lifecycle tab to load detail.';
  }

  function activitySnippet(): string {
    if (!tabAvailability.activity) {
      return 'Analytics is not enabled for your access on this server.';
    }
    const ua = activityData?.userAnalytics as Record<string, unknown> | undefined;
    if (!ua || typeof ua !== 'object') {
      return 'Open the Activity tab for full analytics.';
    }
    const parts: string[] = [];
    if (ua.engagementScore != null && Number.isFinite(Number(ua.engagementScore))) {
      parts.push(`Engagement ${Number(ua.engagementScore).toFixed(1)}`);
    }
    if (ua.avgMessagesPerDay != null && Number.isFinite(Number(ua.avgMessagesPerDay))) {
      parts.push(`~${Number(ua.avgMessagesPerDay).toFixed(1)} messages/day`);
    }
    const lu = ua.lastUpdated;
    if (lu != null && lu !== '') {
      const s = formatTs(lu as string | number);
      if (s) parts.push(`Data ${s}`);
    }
    return parts.length > 0 ? parts.join(' · ') : 'Open the Activity tab for charts and events.';
  }
</script>

<div class="rounded-lg border border-border">
  <div class="flex flex-col gap-4 p-4 sm:flex-row sm:flex-wrap">
    <div class="min-w-[200px] flex-1 space-y-1">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Trust</p>
      {#if !moderationView}
        <p class="text-sm text-muted-foreground">Moderation view is off — trust summary hidden.</p>
      {:else if trustPending && !trustProfile}
        <p class="text-sm text-muted-foreground">Loading trust…</p>
      {:else if trustOverviewError}
        <p class="text-sm text-destructive">{trustOverviewError}</p>
      {:else if trustProfile}
        <div class="flex flex-wrap items-center gap-2">
          <TrustTierDot tier={trustProfile.riskTier} />
          <Badge variant="outline"
            >Score {Number(trustProfile.trustScore ?? 0).toFixed(1)}</Badge
          >
          <span class="text-xs text-muted-foreground">{formatTrustConfidenceDisplay(trustProfile.confidence)} confidence</span>
        </div>
        {#if trustSignalsRowCount != null}
          <p class="text-xs text-muted-foreground">
            Recorded risk signals: {trustSignalsRowCount}. Open the <span class="font-medium text-foreground">Moderation</span> tab for
            the live table and queue link.
          </p>
        {/if}
      {:else}
        <p class="text-sm text-muted-foreground">No trust profile yet.</p>
      {/if}
      {#if moderationView && trustFetchedAtMs != null}
        <p class="text-xs text-muted-foreground">
          Trust snapshot: {new Date(trustFetchedAtMs).toLocaleString()}
        </p>
        <Button class="h-8 w-fit px-3" size="sm" variant="outline" type="button" onclick={() => loadTrustOverview()}
          >Refresh trust</Button
        >
        <Button class="h-8 w-fit px-3" size="sm" variant="outline" type="button" onclick={() => (helpOpen = true)}
          >Scoring help</Button
        >
      {/if}
    </div>
    <div class="min-w-[200px] flex-1 space-y-1">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Lifecycle</p>
      <p class="text-sm">{lifecycleSnippet()}</p>
    </div>
    <div class="min-w-[200px] flex-1 space-y-1">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Activity</p>
      <p class="text-sm">{activitySnippet()}</p>
    </div>
  </div>
</div>

<TrustSignalsHelpDialog bind:open={helpOpen} />
