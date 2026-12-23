<script lang="ts">
  import Chart from '$lib/components/charts/Chart.svelte';
  import { Page, PageToolbar, PageBody, PageState, Panel, Stat, Callout } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Clock, Info } from 'lucide-svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  
  let showInfoModal = $state(false);

  function formatNumber(num: number): string {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  }

  // Prepare volatility history chart
  let volatilityHistoryData = $derived(() => {
    if (!data.guildAnalytics?.activityVolatilityHistory || data.guildAnalytics.activityVolatilityHistory.length === 0) {
      return null;
    }

    const history = data.guildAnalytics.activityVolatilityHistory;
    const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));

    return {
      labels: sorted.map(h => h.date),
      datasets: [
        {
          label: 'Stability Score',
          data: sorted.map(h => (h.metrics?.stabilityScore as number) || 0),
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          borderWidth: 2,
          fill: true,
          tension: 0.4
        },
        {
          label: 'Volatility',
          data: sorted.map(h => (h.metrics?.volatility as number) || 0),
          borderColor: '#ef4444',
          backgroundColor: 'rgba(239, 68, 68, 0.1)',
          borderWidth: 2,
          fill: true,
          tension: 0.4,
          yAxisID: 'y1'
        }
      ]
    };
  });

  // Prepare peak activity windows chart
  let peakActivityData = $derived(() => {
    if (!data.guildAnalytics?.peakActivityWindows || data.guildAnalytics.peakActivityWindows.length === 0) {
      return null;
    }

    const windows = data.guildAnalytics.peakActivityWindows;

    return {
      labels: windows.map(w => w.windowLabel),
      datasets: [
        {
          label: 'Activity',
          data: windows.map(w => w.totalActivity),
          backgroundColor: '#3b82f680',
          borderColor: '#3b82f6',
          borderWidth: 1
        }
      ]
    };
  });
</script>

<svelte:head>
  <title>Activity Patterns - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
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
      <!-- Activity Volatility -->
      {#if data.guildAnalytics.activityVolatility}
        <div class="grid grid-cols-1 gap-px overflow-hidden border-y border-border bg-border md:grid-cols-2">
          <Stat
            label="Stability score (0-100)"
            value={data.guildAnalytics.activityVolatility.stabilityScore.toFixed(1)}
            delta="Higher = more consistent activity"
          />
          <Stat
            label="Volatility"
            value={`${data.guildAnalytics.activityVolatility.volatility.toFixed(1)}%`}
            delta="Coefficient of variation"
          />
        </div>
      {/if}

      <!-- Peak Activity Windows -->
      {#if data.guildAnalytics.peakActivityWindows && data.guildAnalytics.peakActivityWindows.length > 0}
        <section class="space-y-3">
          <h2 class="font-serif text-base font-semibold">Peak Activity Windows</h2>
          <div class="divide-y divide-border border-y border-border">
            {#each data.guildAnalytics.peakActivityWindows as window, index (window.windowLabel)}
              <div class="flex items-center gap-4 py-3">
                <div class="min-w-[2rem] text-center font-bold tabular-nums text-primary">#{index + 1}</div>
                <Clock class="h-5 w-5 text-muted-foreground" />
                <div class="flex-1">
                  <div class="font-medium text-foreground">{window.windowLabel}</div>
                  <div class="text-xs tabular-nums text-muted-foreground">
                    {window.startHour}:00 - {window.endHour}:00
                  </div>
                </div>
                <Badge variant="outline" class="text-lg tabular-nums">
                  {formatNumber(window.totalActivity)} activity
                </Badge>
              </div>
            {/each}
          </div>
        </section>
      {/if}

      <div class="grid gap-6 xl:grid-cols-2">
        <!-- Historical Charts -->
        {#if volatilityHistoryData()}
          <Panel boxed={false} title="Activity Volatility History">
            <div class="h-64">
              <Chart
                type="line"
                data={volatilityHistoryData()}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: true, position: 'top' }
                  },
                  scales: {
                    y: { beginAtZero: true, max: 100, title: { display: true, text: 'Stability Score' } },
                    y1: { beginAtZero: true, position: 'right', title: { display: true, text: 'Volatility %' } }
                  }
                }}
                height="256px"
                className="volatility-history-chart"
              />
            </div>
          </Panel>
        {/if}

        {#if peakActivityData()}
          <Panel boxed={false} title="Peak Activity Windows Comparison">
            <div class="h-64">
              <Chart
                type="bar"
                data={peakActivityData()}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: false }
                  },
                  scales: {
                    y: { beginAtZero: true, title: { display: true, text: 'Activity' } }
                  }
                }}
                height="256px"
                className="peak-activity-chart"
              />
            </div>
          </Panel>
        {/if}
      </div>
    {:else}
      <PageState
        variant="empty"
        title="No pattern data"
        message="No activity pattern data is available for this server yet."
      />
    {/if}
  </PageBody>
</Page>

<Dialog.Root bind:open={showInfoModal}>
  <Dialog.Content class="max-w-xl w-[85vw] sm:w-[90vw]">
    <Dialog.Header>
      <Dialog.Title>Activity Pattern Metrics</Dialog.Title>
      <Dialog.Description>
        Understanding activity consistency and peak times
      </Dialog.Description>
    </Dialog.Header>
    
    <div class="space-y-4 py-4">
      <div>
        <h3 class="font-semibold mb-2">Activity Volatility</h3>
        <p class="text-sm text-muted-foreground mb-2">
          <strong>Note:</strong> These metrics only track message and reaction activity (not voice channel activity).
        </p>
        <ul class="list-disc list-inside text-sm text-muted-foreground space-y-1">
          <li><strong>Stability Score (0-100):</strong> Measures how consistent daily activity is. Calculated from daily totals of messages (basic, regular, and rich) plus reactions over the last 30 days. Higher scores indicate more predictable, stable activity patterns. A score of 100 means perfectly consistent activity.</li>
          <li><strong>Volatility:</strong> Coefficient of variation (standard deviation / mean × 100) showing how much daily activity fluctuates. Lower volatility means more consistent activity. High volatility suggests irregular engagement patterns.</li>
        </ul>
        <p class="text-sm text-muted-foreground mt-2">
          These metrics help identify if your community has consistent engagement or if activity varies significantly day-to-day.
        </p>
      </div>
      
      <div>
        <h3 class="font-semibold mb-2">Peak Activity Windows</h3>
        <p class="text-sm text-muted-foreground mb-2">
          <strong>Note:</strong> Only tracks message and reaction activity (not voice channel activity).
        </p>
        <p class="text-sm text-muted-foreground">
          Identifies the top 5 non-overlapping 4-hour time windows when your community is most active based on hourly activity buckets. Windows are: 00:00-04:00, 04:00-08:00, 08:00-12:00, 12:00-16:00, 16:00-20:00, and 20:00-24:00. This helps you:
        </p>
        <ul class="list-disc list-inside text-sm text-muted-foreground mt-2 space-y-1">
          <li>Schedule important announcements during peak hours</li>
          <li>Understand when your community is most engaged</li>
          <li>Identify optimal times for events or activities</li>
        </ul>
      </div>
    </div>
    
    <Dialog.Footer>
      <Button onclick={() => showInfoModal = false}>Got it</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<style>
  :global(.volatility-history-chart),
  :global(.peak-activity-chart) {
    height: 100%;
    width: 100%;
  }
</style>

