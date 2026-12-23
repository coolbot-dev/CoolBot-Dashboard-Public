<script lang="ts">
  import { goto } from '$app/navigation';
  import { Page, PageToolbar, PageBody, PageState, StatStrip, Stat } from '$lib/components/page';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Button } from '$lib/components/ui/button';
  import { Search, Gamepad2 } from 'lucide-svelte';
  import VoiceTimelineNew from '$lib/VoiceTimelineNew.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // Search form state
  let searchForm = $state({
    activityName: data.activityName || '',
    startTime: data.startTime || '',
    endTime: data.endTime || ''
  });

  // Convert activity sessions to voice timeline events
  const timelineEvents = $derived(() => {
    if (!data.activityData?.users) return [];
    
    const events: Array<{
      type: 'join' | 'leave';
      username: string;
      avatar: string;
      timestamp: Date;
      channel: string;
      userId?: string;
    }> = [];
    
    data.activityData.users.forEach((user: any) => {
      const username = user.member?.user_name || 'Unknown User';
      const avatar = user.member?.avatar_url || '';
      const userId = user.userId;
      
      user.matchingSessions?.forEach((session: any) => {
        events.push({
          type: 'join',
          username,
          avatar,
          timestamp: new Date(session.startTime),
          channel: data.activityData.activityName || 'Activity',
          userId
        });
        
        if (session.endTime) {
          events.push({
            type: 'leave',
            username,
            avatar,
            timestamp: new Date(session.endTime),
            channel: data.activityData.activityName || 'Activity',
            userId
          });
        }
      });
    });
    
    return events;
  });

  function formatLocalDateTime(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  function getDefaultStartTime(): string {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    return formatLocalDateTime(sevenDaysAgo);
  }

  function getDefaultEndTime(): string {
    return formatLocalDateTime(new Date());
  }

  function formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    
    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${secs}s`;
    }
    return `${secs}s`;
  }

  function formatNumber(num: number): string {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  }

  function handleSearch() {
    const params = new URLSearchParams();
    if (searchForm.activityName) {
      params.set('activity', searchForm.activityName);
    }
    if (searchForm.startTime) {
      params.set('startTime', new Date(searchForm.startTime).toISOString());
    }
    if (searchForm.endTime) {
      params.set('endTime', new Date(searchForm.endTime).toISOString());
    }
    
    const queryString = params.toString();
    const url = queryString ? `?${queryString}` : '';
    goto(`/u/${data.serverId}/analytics/activities${url}`);
  }

  // Set default values
  $effect(() => {
    if (!searchForm.startTime) {
      searchForm.startTime = getDefaultStartTime();
    }
    if (!searchForm.endTime) {
      searchForm.endTime = getDefaultEndTime();
    }
  });
</script>

<svelte:head>
  <title>Activities - Analytics - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Page>
  <PageToolbar>
    <form
      class="flex flex-wrap items-center gap-2"
      onsubmit={(e) => {
        e.preventDefault();
        handleSearch();
      }}
    >
      <Label for="activityName" class="sr-only">Activity name</Label>
      <Input
        type="text"
        id="activityName"
        class="h-8 w-56"
        bind:value={searchForm.activityName}
        placeholder="Activity name, e.g. Minecraft"
        required
      />
      <Label for="startTime" class="sr-only">Start time</Label>
      <Input type="datetime-local" id="startTime" class="h-8 w-auto" bind:value={searchForm.startTime} />
      <span class="text-xs text-muted-foreground">to</span>
      <Label for="endTime" class="sr-only">End time</Label>
      <Input type="datetime-local" id="endTime" class="h-8 w-auto" bind:value={searchForm.endTime} />
      <Button type="submit" size="sm">
        <Search class="mr-2 h-4 w-4" />
        Search
      </Button>
    </form>
  </PageToolbar>

  <PageBody width="wide">
    {#if data.activityError}
      <PageState variant="error" title="Activity search failed" message={data.activityError} />
    {:else if data.activityData}
      {#if data.activityData.users && data.activityData.users.length > 0 && timelineEvents().length > 0}
        <StatStrip>
          <Stat label="Total users" value={data.activityData.total} />
          <Stat
            label="Total sessions"
            value={data.activityData.users.reduce((total: number, user: any) => total + user.sessionCount, 0)}
          />
          <Stat
            label="Total duration"
            value={formatDuration(
              data.activityData.users.reduce(
                (total: number, user: any) =>
                  total +
                  user.matchingSessions.reduce(
                    (userTotal: number, session: any) => userTotal + session.durationSeconds,
                    0
                  ),
                0
              )
            )}
          />
        </StatStrip>

          <VoiceTimelineNew
            events={timelineEvents()}
            channelName={data.activityData.activityName || 'Activity'}
            showStats={false}
            showSave={false}
            deleted={false}
          />
      {:else}
        <PageState variant="empty" title={`No sessions for "${data.activityData.activityName}"`} message="No activity data found. Try searching for a different activity." />
      {/if}
    {:else if data.activityName}
      <PageState variant="empty" title="No results found" message="No activity data found. Try searching for a different activity." />
    {:else}
      <PageState variant="empty" title="Search for an activity" message="Enter an activity name above to visualize user activity sessions over time.">
        <Gamepad2 class="h-10 w-10 text-muted-foreground" />
      </PageState>
    {/if}
  </PageBody>
</Page>

