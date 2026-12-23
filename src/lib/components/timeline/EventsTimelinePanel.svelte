<script lang="ts">
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import TimelineSurface from './TimelineSurface.svelte';
  import { buildEventTimelineModel, EVENT_ZOOM_PRESETS, type AnalyticsTimelineEvent } from './model.js';

  let {
    events = [],
    showAvatars = false
  }: {
    events?: AnalyticsTimelineEvent[];
    showAvatars?: boolean;
  } = $props();

  const model = $derived(buildEventTimelineModel(events, { lookbackHours: 48 }));
</script>

<div class="grid gap-4">
  <Card class="border-border/80 bg-card/70">
    <CardHeader class="pb-3">
      <CardTitle class="text-base">Events Timeline (Last 48 Hours)</CardTitle>
      <CardDescription>Interactive timeline of recent user activity events.</CardDescription>
    </CardHeader>
    <CardContent class="p-4 sm:p-5">
      <TimelineSurface
        domain={model.domain}
        lanes={model.lanes}
        points={model.points}
        presets={EVENT_ZOOM_PRESETS}
        railLabel="Activity"
        rowHeight={52}
        {showAvatars}
        emptyTitle="No recent activity"
        emptyDescription="No user events were found in the last 48 hours."
        ariaLabel="Recent activity timeline"
      />
    </CardContent>
  </Card>
</div>
