<script lang="ts">
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { invalidateAll } from '$app/navigation';
  import { ArrowLeft } from 'lucide-svelte';
  import { Callout, Page, PageBody, PageToolbar, Panel } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import type { PageData } from './$types';
  import VoiceTimelineNew from '$lib/VoiceTimelineNew.svelte';
  import RosterTimelineNoteForm from '$lib/components/roster/RosterTimelineNoteForm.svelte';
  import type { RosterTimelineNoteMarker } from '$lib/components/timeline/VoiceTimelinePanel.svelte';
  import { get } from 'svelte/store';
  import { rosterStore } from '$lib/stores/rosterStore';
  import {
    getChannelTimelineEvents,
    getUserColorMap,
    getUserRoleOrderMap,
    sortTimelineEventsByRole
  } from '$lib/roster/rosterVoiceTimelineView';

  let { data }: { data: PageData } = $props();

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const rosterId = $derived(data.rosterId);
  const timeline = $derived((data as any).timeline ?? { items: [], access: null, notesAccess: null });
  const rosterMeta = $derived((data as any).rosterMeta ?? timeline?.roster ?? null);
  const items = $derived(Array.isArray(timeline?.items) ? timeline.items : []);
  const notesAccess = $derived(timeline?.notesAccess ?? null);

  const manualNotes = $derived(
    items.filter(
      (item: any) =>
        item?.entryType === 'note' || item?.entryType === 'tag'
    )
  );

  const noteMarkers = $derived.by((): RosterTimelineNoteMarker[] =>
    manualNotes.map((item: any) => ({
      atMs: Number(item.eventAt),
      label: String(item.label ?? 'Note'),
      body: item.body ? String(item.body) : undefined
    }))
  );

  function rosterIdentity(roster: any): string | null {
    const id = roster?.snowflakeID ?? roster?.id ?? roster?.object_id;
    if (id == null) return null;
    const normalized = String(id).trim();
    return normalized.length > 0 ? normalized : null;
  }

  const rosterFromStore = $derived.by(() => {
    const id = rosterId;
    if (!id) return null;
    const state = $rosterStore;
    const all = [
      ...(state.linkedRosters || []),
      ...(state.draftRosters || []),
      ...(state.templateRosters || []),
      ...(state.archivedRosters || [])
    ];
    return all.find((r: any) => rosterIdentity(r) === String(id)) ?? null;
  });

  const isArchivedRoster = $derived.by(() => {
    const id = rosterId;
    if (!id) return false;
    if (rosterMeta?.archived === true) return true;
    if (rosterFromStore?.archived) return true;
    return $rosterStore.archivedRosters.some((r: any) => rosterIdentity(r) === String(id));
  });

  const rosterBackHref = $derived(
    isArchivedRoster
      ? `/u/${serverId}/roster/archive/${rosterId}`
      : `/u/${serverId}/roster/${rosterId}`
  );

  let liveRoster = $state<any>(null);
  let fetchedTimelinesByChannel = $state<Record<string, any>>({});

  function rosterStartMs(roster: any): number | null {
    const raw = roster?.startTime;
    if (raw == null || raw === '') return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n < 1_000_000_000_000 ? n * 1000 : n;
  }

  $effect(() => {
    const fromStore = rosterFromStore;
    if (!fromStore) return;
    const nextId = rosterIdentity(fromStore);
    const currentId = liveRoster ? rosterIdentity(liveRoster) : null;
    if (nextId && nextId === currentId) return;
    liveRoster = fromStore;
  });

  async function loadRosterForVoice() {
    if (!rosterId || !serverId) return;
    const archivedHint = isArchivedRoster;
    const r = await rosterStore.getRosterOrArchived(rosterId, serverId, {
      archived: archivedHint ? true : undefined
    });
    if (r) liveRoster = r;
  }

  onMount(() => {
    void loadRosterForVoice();
  });

  function getVcGroupName(roster: any, vcGroupId: string): string {
    const direct = roster?.vcGroups?.[vcGroupId];
    if (direct?.name) return direct.name;
    for (const v of Object.values(roster?.vcGroups || {})) {
      const g = v as any;
      if (g?.id === vcGroupId && g?.name) return g.name;
    }
    return 'Voice channel';
  }

  const voiceRoster = $derived(liveRoster);

  const voiceChannelPairs = $derived.by(() => {
    const r = voiceRoster;
    const map = r?.voiceChannels;
    if (!map || typeof map !== 'object') return [];
    return Object.entries(map as Record<string, unknown>)
      .map(([vcGroupId, channelId]) => ({
        vcGroupId,
        channelId: channelId != null && String(channelId).trim() !== '' ? String(channelId).trim() : ''
      }))
      .filter((x) => x.channelId.length > 0);
  });

  const embeddedVoiceTimelines = $derived(
    voiceRoster?.voiceTimelines && typeof voiceRoster.voiceTimelines === 'object'
      ? (voiceRoster.voiceTimelines as Record<string, any>)
      : {}
  );

  const voiceTimelineRows = $derived.by(() => {
    const r = voiceRoster;
    const rows: { channelId: string; label: string; timeline: any | null }[] = [];
    const seen = new Set<string>();

    for (const { vcGroupId, channelId } of voiceChannelPairs) {
      seen.add(channelId);
      const embedded = embeddedVoiceTimelines[channelId];
      const fetched = fetchedTimelinesByChannel[channelId];
      rows.push({
        channelId,
        label: r ? getVcGroupName(r, vcGroupId) : 'Voice channel',
        timeline: embedded ?? fetched ?? null
      });
    }

    for (const [channelId, t] of Object.entries(embeddedVoiceTimelines)) {
      if (seen.has(channelId)) continue;
      rows.push({
        channelId,
        label: (t as any)?.name || 'Voice channel',
        timeline: t
      });
    }

    return rows;
  });

  const hasVoiceSection = $derived(
    voiceChannelPairs.length > 0 || Object.keys(embeddedVoiceTimelines).length > 0
  );

  async function pullLiveTimelinesForVoiceChannels() {
    const gid = serverId;
    const pairs = voiceChannelPairs;
    if (!browser || !gid || pairs.length === 0) return;

    const embeddedNow =
      liveRoster?.voiceTimelines && typeof liveRoster.voiceTimelines === 'object'
        ? (liveRoster.voiceTimelines as Record<string, any>)
        : {};

    const next: Record<string, any> = { ...fetchedTimelinesByChannel };
    for (const { channelId } of pairs) {
      if (embeddedNow[channelId]) continue;
      try {
        const res = await fetch(
          `/api/timelines/${encodeURIComponent(channelId)}?guild=${encodeURIComponent(gid)}`
        );
        if (!res.ok) continue;
        const body = await res.json();
        if (body?.error) continue;
        if (body?.timeline) next[channelId] = body.timeline;
      } catch {
        /* ignore */
      }
    }
    fetchedTimelinesByChannel = next;
  }

  $effect(() => {
    if (!browser || isArchivedRoster) return;
    const pairs = voiceChannelPairs;
    const gid = serverId;
    if (!gid || pairs.length === 0) return;

    let cancelled = false;
    const run = () => {
      if (!cancelled) void pullLiveTimelinesForVoiceChannels();
    };
    run();
    const intervalMs =
      voiceRoster?.started === true && voiceRoster?.ended !== true ? 12_000 : 45_000;
    const id = window.setInterval(run, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  });

  function formatEventTime(value: any): string {
    const timestamp = Number(value);
    if (!Number.isFinite(timestamp) || timestamp <= 0) return 'Unknown time';
    return new Date(timestamp).toLocaleString();
  }

  function entryTone(entryType: string): 'muted' | 'info' {
    if (entryType === 'note' || entryType === 'tag') return 'info';
    return 'muted';
  }

  function timelineForDisplay(row: { channelId: string; label: string; timeline: any | null }) {
    const t = row.timeline;
    if (!t) return null;
    return {
      ...t,
      snowflakeID: t.snowflakeID ?? row.channelId,
      name: t.name ?? row.label
    };
  }
</script>

<svelte:head>
  <title>Timeline</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Button variant="ghost" size="icon" class="h-8 w-8" href={rosterBackHref} title="Back" aria-label="Back">
      <ArrowLeft class="h-4 w-4" />
    </Button>
    <span class="text-sm text-muted-foreground tabular-nums">{items.length} {items.length === 1 ? 'entry' : 'entries'}</span>
  </PageToolbar>

  <PageBody>
    {#if (data as any).loadError}
      <Callout variant="danger">{(data as any).loadError}</Callout>
    {/if}

    {#if hasVoiceSection && voiceRoster}
      <Panel title="Voice activity" bodyClass="space-y-6 p-4">
        {#each voiceTimelineRows as row (row.channelId)}
          {@const tl = timelineForDisplay(row)}
          {#if tl}
            {@const channelEvents = getChannelTimelineEvents(tl)}
            {@const sortedEvents = sortTimelineEventsByRole(channelEvents, voiceRoster)}
            {@const userColorMap = getUserColorMap(voiceRoster, row.channelId)}
            {@const userRoleOrderMap = getUserRoleOrderMap(voiceRoster)}
            {#if sortedEvents.length > 0 || noteMarkers.length > 0}
              <VoiceTimelineNew
                events={sortedEvents}
                channelName={row.label || tl.name || 'Voice channel'}
                showStats={true}
                showSave={false}
                deleted={isArchivedRoster}
                {userColorMap}
                {userRoleOrderMap}
                timelineNotes={noteMarkers}
              />
            {:else}
              <p class="text-sm text-muted-foreground">
                No join/leave events yet for {row.label || tl.name || 'this channel'}.
              </p>
            {/if}
          {:else}
            <p class="text-sm text-muted-foreground">Waiting for voice tracking for {row.label}…</p>
          {/if}
        {/each}
      </Panel>
    {/if}

    <div class="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_0.8fr]">
      <Panel title="Activity history" bodyClass="space-y-3 p-4">
        {#if items.length === 0}
          <p class="text-sm text-muted-foreground">No entries yet.</p>
        {:else}
          {#each items as item}
            <div class="rounded-md border border-border p-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="font-medium">{item.label ?? 'Event'}</div>
                <Badge variant={entryTone(item.entryType)}>{String(item.entryType ?? 'event').toUpperCase()}</Badge>
              </div>
              {#if item.body}
                <p class="mt-1 text-sm text-muted-foreground">{item.body}</p>
              {/if}
              {#if item.entryType==='voice_coordination'&&item.metadata?.href?.startsWith(`/u/${serverId}/roster/`)}<a class="mt-2 inline-block text-sm underline underline-offset-4" href={item.metadata.href}>Open Comms</a>{/if}
              <div class="mt-2 text-xs text-muted-foreground tabular-nums">
                {formatEventTime(item.eventAt)}
                {#if item.authorId}
                  · <span class="font-mono text-[0.8125rem]">{item.authorId}</span>
                {/if}
              </div>
            </div>
          {/each}
        {/if}
      </Panel>

      <Panel title="Add timeline note">
        <p class="mb-3 text-xs text-muted-foreground">Use a label like Griefed; set when it happened on the roster timeline.</p>
        {#if rosterId}
          <RosterTimelineNoteForm
            {rosterId}
            rosterStartMs={rosterStartMs(voiceRoster)}
            gated={Boolean(notesAccess?.gatingEnabled) && !Boolean(notesAccess?.allowed)}
            onCreated={invalidateAll}
          />
        {/if}
      </Panel>
    </div>
  </PageBody>
</Page>
