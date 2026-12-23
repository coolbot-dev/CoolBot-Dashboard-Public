<script lang="ts">
  import VoiceTimeline from '$lib/VoiceTimeline.svelte';
  import type { VoiceTimelineEvent } from '$lib/components/timeline/model.js';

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
    timelineNotes?: import('$lib/components/timeline/VoiceTimelinePanel.svelte').RosterTimelineNoteMarker[];
  } = $props();
</script>

<VoiceTimeline
  {events}
  {channelName}
  {showStats}
  {maxHeight}
  {lastEventTime}
  {deleted}
  {uploaded}
  {apiExport}
  {showSave}
  {backLink}
  {actionsExtra}
  {userColorMap}
  {userRoleOrderMap}
  {serverId}
  {timelineId}
  {showAvatars}
  {timelineNotes}
/>
