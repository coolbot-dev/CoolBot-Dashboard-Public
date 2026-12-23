<script lang="ts">
  import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Download, Save } from 'lucide-svelte';
  import TimelineSurface from './TimelineSurface.svelte';
  import {
    buildTimelineDomain,
    buildVoiceTimelineModel,
    clamp,
    formatLastEventTimestamp,
    normalizeTimestamp,
    VOICE_ZOOM_PRESETS,
    type TimelineLane,
    type TimelinePointItem,
    type TimelineViewport,
    type VoiceTimelineEvent
  } from './model.js';

  export interface RosterTimelineNoteMarker {
    atMs: number;
    label: string;
    body?: string;
  }

  const NOTE_LANE_ID = '__roster_notes__';

  let {
    events = [],
    channelName = 'General Voice',
    showStats = true,
    maxHeight = 'auto',
    lastEventTime = null,
    deleted = false,
    uploaded = false,
    apiExport = null,
    showSave = true,
    backLink = null,
    actionsExtra,
    userColorMap = {},
    userRoleOrderMap = {},
    serverId = null,
    timelineId = null,
    showAvatars = true,
    timelineNotes = []
  }: {
    events?: VoiceTimelineEvent[];
    channelName?: string;
    showStats?: boolean;
    maxHeight?: string;
    lastEventTime?: Date | string | number | null;
    deleted?: boolean;
    uploaded?: boolean;
    apiExport?: any;
    showSave?: boolean;
    backLink?: string | null;
    actionsExtra?: any;
    userColorMap?: Record<string, string>;
    userRoleOrderMap?: Record<string, number>;
    serverId?: string | null;
    timelineId?: string | null;
    showAvatars?: boolean;
    timelineNotes?: RosterTimelineNoteMarker[];
  } = $props();

  const baseModel = $derived(
    buildVoiceTimelineModel(events, {
      deleted,
      lastEventTime,
      userColorMap,
      userRoleOrderMap
    })
  );

  const notePoints = $derived.by((): TimelinePointItem[] => {
    return timelineNotes
      .filter((n) => Number.isFinite(n.atMs) && n.atMs > 0 && n.label?.trim())
      .map((n, index) => ({
        id: `roster-note-${index}-${n.atMs}`,
        laneId: NOTE_LANE_ID,
        timestampMs: n.atMs,
        color: 'hsl(var(--destructive))',
        tooltip: {
          title: n.label,
          lines: n.body?.trim() ? [n.body] : []
        }
      }));
  });

  const model = $derived.by(() => {
    const base = baseModel;
    if (notePoints.length === 0) {
      return { ...base, points: [] as TimelinePointItem[] };
    }
    const noteLane: TimelineLane = {
      id: NOTE_LANE_ID,
      label: 'Notes',
      avatar: '',
      isActive: false
    };
    const lanes = [noteLane, ...base.lanes];
    const allTimestamps = [
      ...base.ranges.map((r) => r.startMs),
      ...base.ranges.map((r) => r.endMs),
      ...notePoints.map((p) => p.timestampMs)
    ];
    let domain = base.domain;
    if (allTimestamps.length > 0) {
      const minMs = Math.min(...allTimestamps);
      const maxMs = deleted ? Math.max(...allTimestamps) : Math.max(...allTimestamps, Date.now());
      const pad = 5 * 60 * 1000;
      domain = buildTimelineDomain(minMs - pad, maxMs + pad);
    }
    return { ...base, domain, lanes, points: notePoints };
  });

  let currentViewport = $state<TimelineViewport>({
    startMs: 0,
    endMs: 0,
    durationMs: 1,
    contentWidth: 0,
    containerWidth: 0,
    pixelsPerMs: 1,
    scrollLeft: 0
  });

  let showSaveModal = $state(false);
  let startLocal = $state('');
  let endLocal = $state('');

  const minMaxComputed = $derived.by(() => {
    const allTimestamps = events
      .map((event) => normalizeTimestamp(event.timestamp))
      .filter((timestamp): timestamp is number => timestamp != null);
    if (allTimestamps.length === 0) {
      const nowMs = Date.now();
      return { minMs: nowMs - 12 * 60 * 60 * 1000, maxMs: nowMs };
    }
    return {
      minMs: Math.min(...allTimestamps),
      maxMs: Math.max(...allTimestamps, Date.now())
    };
  });

  const minLocal = $derived(toLocalInputValue(new Date(minMaxComputed.minMs)));
  const maxLocal = $derived(toLocalInputValue(new Date(minMaxComputed.maxMs)));

  function pad(value: number): string {
    return value < 10 ? `0${value}` : `${value}`;
  }

  function toFileTag(date: Date): string {
    return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  }

  function toLocalInputValue(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function parseLocalInputValue(value: string): Date {
    const [datePart, timePart] = value.split('T');
    const [year, month, day] = datePart.split('-').map(Number);
    const [hours, minutes] = timePart.split(':').map(Number);
    return new Date(year, month - 1, day, hours, minutes, 0, 0);
  }

  function updateViewport(viewport: TimelineViewport) {
    currentViewport = viewport;
  }

  $effect(() => {
    if (currentViewport.startMs === 0 && currentViewport.endMs === 0) {
      currentViewport = {
        startMs: model.domain.startMs,
        endMs: model.domain.endMs,
        durationMs: model.domain.durationMs,
        contentWidth: 0,
        containerWidth: 0,
        pixelsPerMs: 1,
        scrollLeft: 0
      };
    }
  });

  function openSaveModal() {
    startLocal = toLocalInputValue(new Date(currentViewport.startMs));
    endLocal = toLocalInputValue(new Date(currentViewport.endMs));
    showSaveModal = true;
  }

  function closeSaveModal() {
    showSaveModal = false;
  }

  function withBoundaryJoins<T extends { type: 'join' | 'leave' | string; username: string; avatar?: string; timestamp: any; channel?: string }>(
    input: T[],
    makeJoin: (item: T) => T
  ): T[] {
    const sorted = [...input].sort((first, second) => new Date(first.timestamp).getTime() - new Date(second.timestamp).getTime());
    const seenUsers = new Set<string>();
    const synthetic: T[] = [];
    for (const event of sorted) {
      if (seenUsers.has(event.username)) continue;
      seenUsers.add(event.username);
      if (event.type === 'leave') synthetic.push(makeJoin(event));
    }
    return [...sorted, ...synthetic].sort((first, second) => new Date(first.timestamp).getTime() - new Date(second.timestamp).getTime());
  }

  function downloadEventsFiltered() {
    let start = parseLocalInputValue(startLocal);
    let end = parseLocalInputValue(endLocal);
    start = new Date(clamp(start.getTime(), minMaxComputed.minMs, minMaxComputed.maxMs));
    end = new Date(clamp(end.getTime(), minMaxComputed.minMs, minMaxComputed.maxMs));
    if (end < start) end = start;
    const startMs = start.getTime();
    const endMs = end.getTime();

    const filteredEvents = events.filter((event) => {
      const timestampMs = normalizeTimestamp(event.timestamp);
      return timestampMs != null && timestampMs >= startMs && timestampMs <= endMs;
    });

    let payload: any;
    if (apiExport?.events && typeof apiExport.events === 'object' && !Array.isArray(apiExport.events)) {
      const userLatestNames: Record<string, { username: string; avatar: string }> = {};
      Object.entries(apiExport.events).forEach(([userId, userEvents]) => {
        if (!Array.isArray(userEvents)) return;
        let latestTimestampMs = -Infinity;
        let latestEvent: any = null;
        userEvents.forEach((event: any) => {
          const timestampMs = normalizeTimestamp(event.timestamp ?? event.time ?? event.date);
          if (timestampMs != null && timestampMs > latestTimestampMs) {
            latestTimestampMs = timestampMs;
            latestEvent = event;
          }
        });
        if (latestEvent) {
          userLatestNames[userId] = {
            username: latestEvent.username,
            avatar: latestEvent.avatar
          };
        }
      });

      const flattened = Object.entries(apiExport.events).flatMap(([userId, userEvents]) => {
        if (!Array.isArray(userEvents)) return [];
        const latest = userLatestNames[userId];
        return latest
          ? userEvents.map((event: any) => ({
              ...event,
              username: latest.username,
              avatar: latest.avatar
            }))
          : [];
      });

      const filteredApiEvents = flattened
        .filter((event) => {
          const timestampMs = normalizeTimestamp(event.timestamp ?? event.time ?? event.date);
          return timestampMs != null && timestampMs >= startMs && timestampMs <= endMs;
        })
        .map((event) => ({
          ...event,
          timestamp: new Date(normalizeTimestamp(event.timestamp ?? event.time ?? event.date) ?? startMs).toISOString()
        }));

      payload = {
        ...apiExport,
        events: withBoundaryJoins(filteredApiEvents, (event) => ({
          type: 'join',
          username: event.username,
          avatar: event.avatar,
          timestamp: new Date(startMs).toISOString()
        } as any))
      };
    } else if (Array.isArray(apiExport?.events)) {
      const filteredApiEvents = apiExport.events
        .filter((event: any) => {
          const timestampMs = normalizeTimestamp(event.timestamp ?? event.time ?? event.date);
          return timestampMs != null && timestampMs >= startMs && timestampMs <= endMs;
        })
        .map((event: any) => ({
          ...event,
          timestamp: new Date(normalizeTimestamp(event.timestamp ?? event.time ?? event.date) ?? startMs).toISOString()
        }));

      payload = {
        ...apiExport,
        events: withBoundaryJoins(filteredApiEvents, (event) => ({
          type: 'join',
          username: event.username,
          avatar: event.avatar,
          timestamp: new Date(startMs).toISOString()
        } as any))
      };
    } else {
      const adjusted = withBoundaryJoins(
        filteredEvents.map((event) => ({ ...event, timestamp: new Date(normalizeTimestamp(event.timestamp) ?? startMs) } as any)),
        (event) => ({
          type: 'join',
          username: event.username,
          avatar: event.avatar,
          timestamp: new Date(startMs),
          channel: event.channel ?? channelName
        } as any)
      );

      payload = {
        name: channelName,
        exportedAt: new Date().toISOString(),
        version: 1,
        events: adjusted.map((event) => ({
          type: event.type,
          username: event.username,
          avatar: event.avatar,
          timestamp: (event.timestamp instanceof Date ? event.timestamp : new Date(event.timestamp)).toISOString(),
          channel: event.channel ?? channelName
        }))
      };
    }

    const dataBlob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    const baseName = (apiExport?.name || channelName || 'timeline').toString().replace(/\s+/g, '-').toLowerCase();
    link.download = `timeline-${baseName}-${toFileTag(start)}_to_${toFileTag(end)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    closeSaveModal();
  }
</script>

<div class="mx-auto grid max-w-[1400px] gap-6 px-0 pb-4">
  <Card>
    <CardHeader class="pb-4">
      <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div class="flex flex-wrap items-center gap-3">
          <CardTitle class="text-2xl text-foreground">
            Voice Channel Timeline: {channelName}
          </CardTitle>
          {#if uploaded}
            <Badge class="bg-blue-500 hover:bg-blue-600">Uploaded</Badge>
          {:else if deleted}
            <Badge variant="destructive">Deleted</Badge>
          {/if}
        </div>
        <div class="flex flex-wrap items-center gap-2">
          {#if showSave}
            <Button onclick={openSaveModal} variant="outline">
              <Save class="mr-2 h-4 w-4" />
              Save Events
            </Button>
          {/if}
          {@render actionsExtra?.()}
        </div>
      </div>
    </CardHeader>
  </Card>

  <Card>
    <CardContent class="p-4 sm:p-5">
      <TimelineSurface
        domain={model.domain}
        lanes={model.lanes}
        ranges={model.ranges}
        points={model.points ?? []}
        presets={VOICE_ZOOM_PRESETS}
        railLabel="Members"
        rowHeight={60}
        maxHeight={maxHeight}
        hideEmptyLanes={true}
        {showAvatars}
        emptyTitle="No voice sessions"
        emptyDescription="This timeline does not have any join/leave sessions to render yet."
        emptyWindowTitle="No members in this window"
        emptyWindowDescription="Drag the timeline or zoom back out to reveal more voice sessions."
        onViewportChange={updateViewport}
        ariaLabel="Voice timeline"
      />
    </CardContent>
  </Card>

  {#if showSave}
    <Dialog.Root bind:open={showSaveModal}>
      <Dialog.Content>
        <Dialog.Header>
          <Dialog.Title>Save Events</Dialog.Title>
          <Dialog.Description>Select a time range to export voice timeline events.</Dialog.Description>
        </Dialog.Header>
        <div class="grid gap-4">
          <div class="grid gap-2">
            <Label for="voice-timeline-start">From</Label>
            <Input
              id="voice-timeline-start"
              type="datetime-local"
              bind:value={startLocal}
              min={minLocal}
              max={maxLocal}
            />
          </div>
          <div class="grid gap-2">
            <Label for="voice-timeline-end">To</Label>
            <Input
              id="voice-timeline-end"
              type="datetime-local"
              bind:value={endLocal}
              min={minLocal}
              max={maxLocal}
            />
          </div>
        </div>
        <Dialog.Footer>
          <Button variant="outline" onclick={closeSaveModal}>Cancel</Button>
          <Button onclick={downloadEventsFiltered}>
            <Download class="mr-2 h-4 w-4" />
            Download
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  {/if}

  {#if showStats}
    <div class="grid grid-cols-1 gap-4 md:grid-cols-5">
      <Card>
        <CardContent class="pt-6">
          <div class="text-center">
            <div class="mb-2 text-3xl font-bold text-primary">{model.joinCount}</div>
            <div class="text-sm uppercase tracking-wider text-muted-foreground">Total Joins</div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="pt-6">
          <div class="text-center">
            <div class="mb-2 text-3xl font-bold text-primary">{model.leaveCount}</div>
            <div class="text-sm uppercase tracking-wider text-muted-foreground">Total Leaves</div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="pt-6">
          <div class="text-center">
            <div class="mb-2 text-3xl font-bold text-primary">{model.activeCount}</div>
            <div class="text-sm uppercase tracking-wider text-muted-foreground">Currently Active</div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="pt-6">
          <div class="text-center">
            <div class="mb-2 text-2xl font-bold text-primary">{formatLastEventTimestamp(model.lastEventMs)}</div>
            <div class="text-sm uppercase tracking-wider text-muted-foreground">Last Event</div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="pt-6">
          <div class="text-center">
            <div class="mb-2 text-3xl font-bold text-primary">{model.uniqueCount}</div>
            <div class="text-sm uppercase tracking-wider text-muted-foreground">Unique Members</div>
          </div>
        </CardContent>
      </Card>
    </div>
  {/if}
</div>
