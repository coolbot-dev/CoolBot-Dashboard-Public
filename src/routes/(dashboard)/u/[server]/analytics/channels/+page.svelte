<script lang="ts">
  import Chart from '$lib/components/charts/Chart.svelte';
  import { Page, PageToolbar, PageBody, PageState, Panel, Callout } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
  import { TrendingUp, TrendingDown, Minus, Hash, Info, Clock } from 'lucide-svelte';
  import ResponsiveBrowseSection from '$lib/components/dashboard/ResponsiveBrowseSection.svelte';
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

  function getTrendIcon(trend: string) {
    switch (trend) {
      case 'INCREASING':
        return TrendingUp;
      case 'DECREASING':
        return TrendingDown;
      default:
        return Minus;
    }
  }

  const TREND_COLOR: Record<string, string> = {
    INCREASING: 'text-success',
    DECREASING: 'text-danger'
  };
  const TREND_BADGE: Record<string, 'success' | 'danger' | 'muted'> = {
    INCREASING: 'success',
    DECREASING: 'danger'
  };

  function getTrendColor(trend: string): string {
    return TREND_COLOR[trend] ?? 'text-muted-foreground';
  }

  function getTrendBadge(trend: string): 'success' | 'danger' | 'muted' {
    return TREND_BADGE[trend] ?? 'muted';
  }

  // Prepare channel activity history chart data
  let channelHistoryData = $derived(() => {
    if (!data.guildAnalytics?.topChannels) return null;

    // Show all channels
    const channels = data.guildAnalytics.topChannels || [];
    
    return {
      labels: channels.map(c => getChannelName(c.channelId)),
      datasets: [
        {
          label: 'Messages',
          data: channels.map(c => c.messageCount),
          backgroundColor: '#10b98180',
          borderColor: '#10b981',
          borderWidth: 1
        },
        {
          label: 'Reactions',
          data: channels.map(c => c.reactionCount),
          backgroundColor: '#f59e0b80',
          borderColor: '#f59e0b',
          borderWidth: 1
        }
      ]
    };
  });

  // Get all channels with data (combine topChannels and responseTimes)
  let allChannels = $derived(() => {
    const channelMap = new Map<string, any>();
    
    // Add top channels data
    if (data.guildAnalytics?.topChannels) {
      data.guildAnalytics.topChannels.forEach((channel: any) => {
        channelMap.set(channel.channelId, {
          ...channel,
          responseTime: null
        });
      });
    }
    
    // Add response times
    if (data.guildAnalytics?.responseTimes?.channelResponseTimes) {
      Object.entries(data.guildAnalytics.responseTimes.channelResponseTimes).forEach(([channelId, time]: [string, any]) => {
        if (!channelMap.has(channelId)) {
          channelMap.set(channelId, {
            channelId,
            messageCount: 0,
            reactionCount: 0,
            uniqueParticipants: 0,
            lastActivityDate: null,
            responseTime: time
          });
        } else {
          channelMap.get(channelId).responseTime = time;
        }
      });
    }
    
    return Array.from(channelMap.values()).sort((a, b) => {
      // Sort by total activity (messages + reactions) descending
      const aTotal = a.messageCount + a.reactionCount;
      const bTotal = b.messageCount + b.reactionCount;
      return bTotal - aTotal;
    });
  });
</script>

<svelte:head>
  <title>Channel Analytics - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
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
      <!-- Channel Activity Table -->
      {#if allChannels().length > 0}
        <section class="space-y-2">
          <h2 class="font-serif text-base font-semibold">Channel Activity</h2>
          <ResponsiveBrowseSection>
            {#snippet cards()}
              <div class="space-y-3">
                {#each allChannels() as channel (channel.channelId)}
                  <div class="rounded-md border border-border p-3">
                    <div class="mb-3 flex items-center gap-2 font-medium">
                      <Hash class="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span class="min-w-0 break-words">{getChannelName(channel.channelId)}</span>
                    </div>
                    <dl class="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                      <div>
                        <dt class="text-muted-foreground">Messages</dt>
                        <dd class="font-medium tabular-nums">{formatNumber(channel.messageCount)}</dd>
                      </div>
                      <div>
                        <dt class="text-muted-foreground">Reactions</dt>
                        <dd class="font-medium tabular-nums">{formatNumber(channel.reactionCount)}</dd>
                      </div>
                      <div>
                        <dt class="text-muted-foreground">Participants</dt>
                        <dd class="font-medium tabular-nums">{channel.uniqueParticipants || 0}</dd>
                      </div>
                      <div>
                        <dt class="text-muted-foreground">Avg gap</dt>
                        <dd class="font-medium tabular-nums">
                          {#if channel.responseTime !== null && channel.responseTime !== undefined}
                            {formatDuration(channel.responseTime)}
                          {:else}
                            <span class="text-muted-foreground">—</span>
                          {/if}
                        </dd>
                      </div>
                      <div class="col-span-2">
                        <dt class="text-muted-foreground">Last activity</dt>
                        <dd class="font-medium tabular-nums">
                          {#if channel.lastActivityDate}
                            {new Date(channel.lastActivityDate).toLocaleDateString()}
                          {:else}
                            <span class="text-muted-foreground">—</span>
                          {/if}
                        </dd>
                      </div>
                    </dl>
                  </div>
                {/each}
              </div>
            {/snippet}
            {#snippet table()}
              <div class="overflow-x-auto border-y border-border">
                <Table>
                  <TableHeader class="sticky top-0 z-10 bg-background">
                    <TableRow>
                      <TableHead>Channel</TableHead>
                      <TableHead class="text-right">Messages</TableHead>
                      <TableHead class="text-right">Reactions</TableHead>
                      <TableHead class="text-right">Participants</TableHead>
                      <TableHead class="text-right">Avg Time Between Messages</TableHead>
                      <TableHead>Last Activity</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {#each allChannels() as channel (channel.channelId)}
                      <TableRow>
                        <TableCell>
                          <div class="flex items-center gap-2">
                            <Hash class="h-4 w-4 text-muted-foreground" />
                            <span class="font-medium">{getChannelName(channel.channelId)}</span>
                          </div>
                        </TableCell>
                        <TableCell class="text-right tabular-nums">{formatNumber(channel.messageCount)}</TableCell>
                        <TableCell class="text-right tabular-nums">{formatNumber(channel.reactionCount)}</TableCell>
                        <TableCell class="text-right tabular-nums">{channel.uniqueParticipants || 0}</TableCell>
                        <TableCell class="text-right tabular-nums">
                          {#if channel.responseTime !== null && channel.responseTime !== undefined}
                            {formatDuration(channel.responseTime)}
                          {:else}
                            <span class="text-muted-foreground">—</span>
                          {/if}
                        </TableCell>
                        <TableCell class="tabular-nums">
                          {#if channel.lastActivityDate}
                            {new Date(channel.lastActivityDate).toLocaleDateString()}
                          {:else}
                            <span class="text-muted-foreground">—</span>
                          {/if}
                        </TableCell>
                      </TableRow>
                    {/each}
                  </TableBody>
                </Table>
              </div>
            {/snippet}
          </ResponsiveBrowseSection>
        </section>
      {/if}

      <!-- Channel Health Trends Table -->
      {#if data.guildAnalytics.channelHealthTrends && data.guildAnalytics.channelHealthTrends.length > 0}
        <section class="space-y-2">
          <h2 class="font-serif text-base font-semibold">Channel Health Trends</h2>
          <p class="text-xs text-muted-foreground">Current 7 days vs previous 7 days</p>
          <ResponsiveBrowseSection>
            {#snippet cards()}
              <div class="space-y-3">
                {#each data.guildAnalytics.channelHealthTrends as trend (trend.channelId)}
                  {@const TrendIcon = getTrendIcon(trend.trend)}
                  <div class="rounded-md border border-border p-3">
                    <div class="mb-3 flex items-start gap-2">
                      <TrendIcon class={`mt-0.5 h-5 w-5 shrink-0 ${getTrendColor(trend.trend)}`} />
                      <span class="min-w-0 break-words font-medium">{getChannelName(trend.channelId)}</span>
                    </div>
                    <div class="mb-3 flex flex-wrap items-center gap-2">
                      <Badge variant={getTrendBadge(trend.trend)}>
                        {trend.trend}
                      </Badge>
                      <span class="font-semibold tabular-nums {getTrendColor(trend.trend)}">
                        {trend.velocityPercent >= 0 ? '+' : ''}{trend.velocityPercent.toFixed(1)}%
                      </span>
                    </div>
                    <dl class="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <dt class="text-muted-foreground">Current (7d)</dt>
                        <dd class="font-medium tabular-nums">{formatNumber(trend.currentActivity)}</dd>
                      </div>
                      <div>
                        <dt class="text-muted-foreground">Previous (7d)</dt>
                        <dd class="font-medium tabular-nums">{formatNumber(trend.previousActivity)}</dd>
                      </div>
                    </dl>
                  </div>
                {/each}
              </div>
            {/snippet}
            {#snippet table()}
              <div class="overflow-x-auto border-y border-border">
                <Table>
                  <TableHeader class="sticky top-0 z-10 bg-background">
                    <TableRow>
                      <TableHead>Channel</TableHead>
                      <TableHead class="text-right">Current (7d)</TableHead>
                      <TableHead class="text-right">Previous (7d)</TableHead>
                      <TableHead>Trend</TableHead>
                      <TableHead class="text-right">Change</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {#each data.guildAnalytics.channelHealthTrends as trend (trend.channelId)}
                      {@const TrendIcon = getTrendIcon(trend.trend)}
                      <TableRow>
                        <TableCell>
                          <div class="flex items-center gap-2">
                            <TrendIcon class={`h-4 w-4 ${getTrendColor(trend.trend)}`} />
                            <span class="font-medium">{getChannelName(trend.channelId)}</span>
                          </div>
                        </TableCell>
                        <TableCell class="text-right tabular-nums">{formatNumber(trend.currentActivity)}</TableCell>
                        <TableCell class="text-right tabular-nums">{formatNumber(trend.previousActivity)}</TableCell>
                        <TableCell>
                          <Badge variant={getTrendBadge(trend.trend)}>
                            {trend.trend}
                          </Badge>
                        </TableCell>
                        <TableCell class="text-right">
                          <span class="font-medium tabular-nums {getTrendColor(trend.trend)}">
                            {trend.velocityPercent >= 0 ? '+' : ''}{trend.velocityPercent.toFixed(1)}%
                          </span>
                        </TableCell>
                      </TableRow>
                    {/each}
                  </TableBody>
                </Table>
              </div>
            {/snippet}
          </ResponsiveBrowseSection>
        </section>
      {/if}

      <!-- Channel Activity Chart -->
      {#if channelHistoryData()}
        <Panel boxed={false} title="Channel Activity Comparison">
          <div class="h-96">
            <Chart
              type="bar"
              data={channelHistoryData()}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: {
                    display: true,
                    position: 'top'
                  }
                },
                scales: {
                  x: {
                    ticks: {
                      maxRotation: 45,
                      minRotation: 45
                    }
                  },
                  y: {
                    beginAtZero: true
                  }
                }
              }}
              height="384px"
              className="channel-activity-chart"
            />
          </div>
        </Panel>
      {/if}
    {:else}
      <PageState
        variant="empty"
        title="No channel data"
        message="No channel analytics data is available for this server yet."
      />
    {/if}
  </PageBody>
</Page>

<Dialog.Root bind:open={showInfoModal}>
  <Dialog.Content class="max-w-xl w-[85vw] sm:w-[90vw]">
    <Dialog.Header>
      <Dialog.Title>Channel Analytics Metrics</Dialog.Title>
      <Dialog.Description>
        Understanding channel activity and health trends
      </Dialog.Description>
    </Dialog.Header>
    
    <div class="space-y-4 py-4">
      <div>
        <h3 class="font-semibold mb-2">Channel Activity</h3>
        <p class="text-sm text-muted-foreground">
          Shows all channels in your server with activity data, including message count, reaction count, unique participants, 
          average time between messages, and last activity date. This helps identify where your community is most engaged.
        </p>
        <ul class="list-disc list-inside text-sm text-muted-foreground mt-2 space-y-1">
          <li><strong>Messages:</strong> Total number of messages sent in the channel</li>
          <li><strong>Reactions:</strong> Total number of reactions added in the channel</li>
          <li><strong>Participants:</strong> Number of distinct users who have participated in the channel</li>
          <li><strong>Avg Time Between Messages:</strong> Average time (in seconds) between consecutive messages in the channel</li>
          <li><strong>Last Activity:</strong> Date of the most recent activity in the channel</li>
        </ul>
      </div>
      
      <div>
        <h3 class="font-semibold mb-2">Channel Health Trends</h3>
        <p class="text-sm text-muted-foreground">
          Compares activity in the current 7-day period with the previous 7-day period to identify trends:
        </p>
        <ul class="list-disc list-inside text-sm text-muted-foreground mt-2 space-y-1">
          <li><strong>Current:</strong> Total activity (messages + reactions) in the last 7 days</li>
          <li><strong>Previous:</strong> Total activity (messages + reactions) in the 7 days before that (days 8-14 ago)</li>
          <li><strong>INCREASING:</strong> Current activity is more than 10% higher than previous period</li>
          <li><strong>DECREASING:</strong> Current activity is more than 10% lower than previous period</li>
          <li><strong>STABLE:</strong> Current activity is within 10% of previous period</li>
        </ul>
        <p class="text-sm text-muted-foreground mt-2">
          <strong>Change</strong> shows the percentage change in activity. For example, if Current is 113 and Previous is 0, 
          that means the channel had no activity 8-14 days ago but has 113 interactions in the last 7 days (100%+ increase).
        </p>
      </div>
      
      <div>
        <h3 class="font-semibold mb-2">Average Time Between Messages</h3>
        <p class="text-sm text-muted-foreground">
          Average time (in seconds) between consecutive messages in channels, calculated from message events over the last 30 days.
        </p>
        <ul class="list-disc list-inside text-sm text-muted-foreground mt-2 space-y-1">
          <li><strong>How it's calculated:</strong> For each channel, all message timestamps are collected and sorted chronologically. The time difference between each consecutive pair of messages is calculated, excluding gaps greater than 24 hours.</li>
          <li>Lower response times indicate more dynamic, active conversations.</li>
        </ul>
      </div>
    </div>
    
    <Dialog.Footer>
      <Button onclick={() => showInfoModal = false}>Got it</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<style>
  :global(.channel-activity-chart) {
    height: 100%;
    width: 100%;
  }
</style>

