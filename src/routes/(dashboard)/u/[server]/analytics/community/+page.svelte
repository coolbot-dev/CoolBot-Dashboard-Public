<script lang="ts">
  import Chart from '$lib/components/charts/Chart.svelte';
  import { Page, PageToolbar, PageBody, PageState, Panel, Stat, Callout } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Info } from 'lucide-svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  
  let showInfoModal = $state(false);
  
  // Channel names are fetched server-side
  const channelNames = $derived(data.channelNames || {});
  
  function getChannelName(channelId: string | undefined): string {
    if (!channelId) return 'Unknown Channel';
    return channelNames[channelId] || `Channel ${channelId.slice(-6)}`;
  }

  function formatNumber(num: number): string {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  }

  function formatDuration(seconds: number): string {
    if (seconds < 60) {
      return `${seconds.toFixed(1)}s`;
    } else if (seconds < 3600) {
      return `${Math.floor(seconds / 60)}m ${(seconds % 60).toFixed(0)}s`;
    } else {
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      return `${hours}h ${minutes}m`;
    }
  }


  // Prepare response time history chart
  let responseTimeHistoryData = $derived(() => {
    if (!data.guildAnalytics?.responseTimeHistory || data.guildAnalytics.responseTimeHistory.length === 0) {
      return null;
    }

    const history = data.guildAnalytics.responseTimeHistory;
    const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));

    return {
      labels: sorted.map(h => h.date),
      datasets: [
        {
          label: 'Avg Response Time (seconds)',
          data: sorted.map(h => (h.metrics?.guildAvgResponseTime as number) || 0),
          borderColor: '#f59e0b',
          backgroundColor: 'rgba(245, 158, 11, 0.1)',
          borderWidth: 2,
          fill: true,
          tension: 0.4
        }
      ]
    };
  });

  // Prepare content diversity history chart
  let contentHistoryData = $derived(() => {
    if (!data.guildAnalytics?.contentDiversityHistory || data.guildAnalytics.contentDiversityHistory.length === 0) {
      return null;
    }

    const history = data.guildAnalytics.contentDiversityHistory;
    const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));

    return {
      labels: sorted.map(h => h.date),
      datasets: [
        {
          label: 'Rich Message Rate',
          data: sorted.map(h => ((h.metrics?.richMessageRate as number) || 0) * 100),
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4
        },
        {
          label: 'Link Sharing Rate',
          data: sorted.map(h => ((h.metrics?.linkSharingRate as number) || 0) * 100),
          borderColor: '#3b82f6',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4
        },
        {
          label: 'Media Sharing Rate',
          data: sorted.map(h => ((h.metrics?.mediaSharingRate as number) || 0) * 100),
          borderColor: '#ec4899',
          backgroundColor: 'rgba(236, 72, 153, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4
        },
        {
          label: 'Emoji Usage Rate',
          data: sorted.map(h => ((h.metrics?.emojiUsageRate as number) || 0) * 100),
          borderColor: '#f59e0b',
          backgroundColor: 'rgba(245, 158, 11, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4
        },
        {
          label: 'Reaction Rate',
          data: sorted.map(h => (h.metrics?.reactionRate as number) || 0),
          borderColor: '#8b5cf6',
          backgroundColor: 'rgba(139, 92, 246, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4,
          yAxisID: 'y1'
        }
      ]
    };
  });
</script>

<svelte:head>
  <title>Community Health - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Page>
  <PageToolbar>
    {#snippet actions()}
      <Button variant="outline" size="sm" onclick={() => (showInfoModal = true)}>
        <Info class="mr-2 h-4 w-4" />
        About These Metrics
      </Button>
    {/snippet}
  </PageToolbar>

  <PageBody width="wide">
    {#if data.analyticsError}
      <Callout variant="danger">
        <span class="font-medium">Analytics error:</span>
        {data.analyticsError}
      </Callout>
    {/if}

    {#if data.guildAnalytics}
      <!-- Average Time Between Messages -->
      {#if data.guildAnalytics.responseTimes}
        <section class="space-y-3">
          <h2 class="font-serif text-base font-semibold">Average Time Between Messages</h2>
          <div class="grid max-w-sm overflow-hidden rounded-lg border border-border">
            <Stat
              label="Guild average response time"
              value={formatDuration(data.guildAnalytics.responseTimes.guildAvgResponseTime)}
            />
          </div>

          {#if data.guildAnalytics.responseTimes.channelResponseTimes && Object.keys(data.guildAnalytics.responseTimes.channelResponseTimes).length > 0}
            <Panel boxed={false} title="By channel" bodyClass="max-h-[300px] divide-y divide-border overflow-y-auto">
              {#each Object.entries(data.guildAnalytics.responseTimes.channelResponseTimes).slice(0, 10) as [channelId, time] (channelId)}
                <div class="flex items-center justify-between gap-2 px-4 py-2">
                  <span class="text-sm font-medium">{getChannelName(channelId)}</span>
                  <Badge variant="outline" class="tabular-nums">{formatDuration(time)}</Badge>
                </div>
              {/each}
            </Panel>
          {/if}
        </section>
      {/if}

      <!-- Content Diversity -->
      {#if data.guildAnalytics.contentDiversity}
        <section class="space-y-3">
          <h2 class="font-serif text-base font-semibold">Content Diversity</h2>
          <div class="flex flex-wrap gap-px overflow-hidden border-y border-border bg-border">
            <div class="min-w-[11rem] flex-1 [&>*]:h-full"><Stat label="Rich messages" value={`${(data.guildAnalytics.contentDiversity.richMessageRate * 100).toFixed(1)}%`} /></div>
            <div class="min-w-[11rem] flex-1 [&>*]:h-full"><Stat label="Regular messages" value={`${(data.guildAnalytics.contentDiversity.messageRate * 100).toFixed(1)}%`} /></div>
            <div class="min-w-[11rem] flex-1 [&>*]:h-full"><Stat label="Basic messages" value={`${(data.guildAnalytics.contentDiversity.basicMessageRate * 100).toFixed(1)}%`} /></div>
            {#if data.guildAnalytics.contentDiversity.linkSharingRate > 0}
              <div class="min-w-[11rem] flex-1 [&>*]:h-full"><Stat label="Link sharing" value={`${(data.guildAnalytics.contentDiversity.linkSharingRate * 100).toFixed(1)}%`} /></div>
            {/if}
            {#if data.guildAnalytics.contentDiversity.mediaSharingRate > 0}
              <div class="min-w-[11rem] flex-1 [&>*]:h-full"><Stat label="Media sharing" value={`${(data.guildAnalytics.contentDiversity.mediaSharingRate * 100).toFixed(1)}%`} /></div>
            {/if}
            {#if data.guildAnalytics.contentDiversity.emojiUsageRate > 0}
              <div class="min-w-[11rem] flex-1 [&>*]:h-full"><Stat label="Emoji usage" value={`${(data.guildAnalytics.contentDiversity.emojiUsageRate * 100).toFixed(1)}%`} /></div>
            {/if}
            {#if data.guildAnalytics.contentDiversity.avgEmojisPerMessage > 0}
              <div class="min-w-[11rem] flex-1 [&>*]:h-full"><Stat label="Avg emojis/message" value={data.guildAnalytics.contentDiversity.avgEmojisPerMessage.toFixed(2)} /></div>
            {/if}
            {#if data.guildAnalytics.contentDiversity.reactionRate > 0}
              <div class="min-w-[11rem] flex-1 [&>*]:h-full"><Stat label="Reactions/message" value={data.guildAnalytics.contentDiversity.reactionRate.toFixed(2)} /></div>
            {/if}
          </div>

          {#if data.guildAnalytics.contentDiversity.topEmojis && Object.keys(data.guildAnalytics.contentDiversity.topEmojis).length > 0}
            <Panel boxed={false} title="Top emojis">
              <div class="flex flex-wrap gap-2">
                {#each Object.entries(data.guildAnalytics.contentDiversity.topEmojis).slice(0, 20) as [emoji, count] (emoji)}
                  <Badge variant="outline" class="text-lg tabular-nums">
                    {emoji} {formatNumber(count)}
                  </Badge>
                {/each}
              </div>
            </Panel>
          {/if}
        </section>
      {/if}

      <!-- Historical Charts -->
      {#if responseTimeHistoryData()}
        <Panel boxed={false} title="Response Time History">
          <div class="h-64">
            <Chart
              type="line"
              data={responseTimeHistoryData()}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { display: true, position: 'top' }
                },
                scales: {
                  y: { beginAtZero: true, title: { display: true, text: 'Seconds' } }
                }
              }}
              height="256px"
              className="response-time-history-chart"
            />
          </div>
        </Panel>
      {/if}

      {#if contentHistoryData()}
        <Panel boxed={false} title="Content Diversity History">
          <div class="h-64">
            <Chart
              type="line"
              data={contentHistoryData()}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { display: true, position: 'top' }
                },
                scales: {
                  y: {
                    beginAtZero: true,
                    max: 100,
                    title: { display: true, text: 'Percentage (%)' },
                    ticks: { callback: (value: any) => value + '%' }
                  },
                  y1: {
                    beginAtZero: true,
                    position: 'right',
                    title: { display: true, text: 'Rate' },
                    ticks: { callback: (value: any) => value.toFixed(2) }
                  }
                }
              }}
              height="256px"
              className="content-history-chart"
            />
          </div>
        </Panel>
      {/if}
    {:else}
      <PageState
        variant="empty"
        title="No community data"
        message="No community health data is available for this server yet."
      />
    {/if}
  </PageBody>
</Page>

<Dialog.Root bind:open={showInfoModal}>
  <Dialog.Content class="max-w-xl w-[85vw] sm:w-[90vw]">
    <Dialog.Header>
      <Dialog.Title>Community Health Metrics</Dialog.Title>
      <Dialog.Description>
        Understanding community engagement and interaction patterns
      </Dialog.Description>
    </Dialog.Header>
    
    <div class="space-y-4 py-4">
      <div>
        <h3 class="font-semibold mb-2">Average Time Between Messages</h3>
        <p class="text-sm text-muted-foreground">
          Average time (in seconds) between consecutive messages in channels, calculated from message events over the last 30 days.
        </p>
        <ul class="list-disc list-inside text-sm text-muted-foreground mt-2 space-y-1">
          <li><strong>How it's calculated:</strong> For each channel, all message timestamps are collected and sorted chronologically. The time difference between each consecutive pair of messages is calculated, excluding gaps greater than 24 hours.</li>
          <li><strong>Guild Average:</strong> The overall average response time across all channels.</li>
          <li><strong>By Channel:</strong> Individual channel averages help identify which channels have the most active, engaged conversations. Lower response times indicate more dynamic discussions.</li>
        </ul>
      </div>
      
      <div>
        <h3 class="font-semibold mb-2">Content Diversity</h3>
        <ul class="list-disc list-inside text-sm text-muted-foreground space-y-1">
          <li><strong>Rich Message Rate:</strong> Percentage of messages with embeds, attachments, or links. Indicates content quality and engagement level.</li>
          <li><strong>Regular Message Rate:</strong> Percentage of messages that are regular messages (not basic or rich).</li>
          <li><strong>Basic Message Rate:</strong> Percentage of messages that are basic (short) messages.</li>
          <li><strong>Link Sharing Rate:</strong> Percentage of messages containing links. Shows how much external content is shared.</li>
          <li><strong>Media Sharing Rate:</strong> Percentage of messages with images or attachments. Indicates visual content engagement.</li>
          <li><strong>Emoji Usage Rate:</strong> Percentage of messages that contain emojis.</li>
          <li><strong>Average Emojis Per Message:</strong> Average number of emojis per message across all messages.</li>
          <li><strong>Reaction Rate:</strong> Average number of reactions per message. Higher values indicate more engagement.</li>
          <li><strong>Top Emojis:</strong> Most frequently used emojis, showing communication style and sentiment.</li>
        </ul>
      </div>
    </div>
    
    <Dialog.Footer>
      <Button onclick={() => showInfoModal = false}>Got it</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<style>
  :global(.response-time-history-chart),
  :global(.content-history-chart) {
    height: 100%;
    width: 100%;
  }
</style>

