<script lang="ts">
  import { EventsTimelinePanel } from '$lib/components/timeline';
  import type { AnalyticsTimelineEvent } from '$lib/components/timeline/model.js';

  let {
    events = [],
    showAvatars = false
  }: {
    events?: AnalyticsTimelineEvent[];
    showAvatars?: boolean;
  } = $props();
</script>

<EventsTimelinePanel {events} {showAvatars} />
