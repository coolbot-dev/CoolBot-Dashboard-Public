<script lang="ts">
  import Chart from '$lib/components/charts/Chart.svelte';
  import { Page, PageToolbar, PageBody, PageState, Panel, Callout } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Users, Info } from 'lucide-svelte';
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

  const STAGE_LABELS = {
    NEW: 'New (0-7 days)',
    ACTIVE: 'Active (7-30 days)',
    ESTABLISHED: 'Established (30-90 days)',
    VETERAN: 'Veteran (90+ days)'
  };

  const STAGE_COLORS = {
    NEW: '#3b82f6',
    ACTIVE: '#10b981',
    ESTABLISHED: '#f59e0b',
    VETERAN: '#8b5cf6'
  };

  // Prepare lifecycle distribution chart
  let lifecycleDistributionData = $derived(() => {
    if (!data.guildAnalytics?.lifecycleStages || Object.keys(data.guildAnalytics.lifecycleStages).length === 0) {
      return null;
    }

    // Order stages chronologically: NEW, ACTIVE, ESTABLISHED, VETERAN
    const stageOrder = ['NEW', 'ACTIVE', 'ESTABLISHED', 'VETERAN'];
    const stages = stageOrder
      .map(key => data.guildAnalytics.lifecycleStages[key])
      .filter(Boolean);
    const labels = stages.map(s => STAGE_LABELS[s.stage] || s.stage);
    const colors = stages.map(s => STAGE_COLORS[s.stage] || '#6b7280');

    return {
      labels: labels,
      datasets: [
        {
          label: 'Members',
          data: stages.map(s => s.memberCount),
          backgroundColor: colors.map(c => c + '80'),
          borderColor: colors,
          borderWidth: 2
        }
      ]
    };
  });

  // Prepare lifecycle history chart
  let lifecycleHistoryData = $derived(() => {
    if (!data.guildAnalytics?.lifecycleHistory || data.guildAnalytics.lifecycleHistory.length === 0) {
      return null;
    }

    const history = data.guildAnalytics.lifecycleHistory;
    const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
    const stages = ['NEW', 'ACTIVE', 'ESTABLISHED', 'VETERAN'];

    return {
      labels: sorted.map(h => h.date),
      datasets: stages.map(stage => ({
        label: STAGE_LABELS[stage] || stage,
        data: sorted.map(h => (h.metrics?.[`${stage}_memberCount`] as number) || 0),
        borderColor: STAGE_COLORS[stage] || '#6b7280',
        backgroundColor: (STAGE_COLORS[stage] || '#6b7280') + '40',
        borderWidth: 2,
        fill: true,
        tension: 0.4
      }))
    };
  });
</script>

<svelte:head>
  <title>Member Lifecycle - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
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

    {#if data.guildAnalytics?.lifecycleStages && Object.keys(data.guildAnalytics.lifecycleStages).length > 0}
      <!-- Lifecycle Stage Breakdown -->
      <section class="space-y-3">
        <h2 class="font-serif text-base font-semibold">Member Lifecycle Stages</h2>
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {#each ['NEW', 'ACTIVE', 'ESTABLISHED', 'VETERAN'].map(stageKey => data.guildAnalytics.lifecycleStages[stageKey]).filter(Boolean) as stage (stage.stage)}
            <div class="flex flex-col gap-3 rounded-lg border border-border bg-card p-4" style="border-left: 4px solid {STAGE_COLORS[stage.stage] || '#6b7280'}">
              <div class="flex items-center gap-2">
                <Users class="h-5 w-5" style="color: {STAGE_COLORS[stage.stage] || '#6b7280'}" />
                <div class="font-medium text-foreground">{STAGE_LABELS[stage.stage] || stage.stage}</div>
              </div>
              <div class="font-serif text-3xl tabular-nums text-foreground">{formatNumber(stage.memberCount)}</div>
              <div class="space-y-1 text-sm">
                <div class="flex justify-between">
                  <span class="text-muted-foreground">Avg Engagement:</span>
                  <span class="font-medium tabular-nums">{stage.avgEngagementScore.toFixed(1)}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-muted-foreground">Avg Messages/Day:</span>
                  <span class="font-medium tabular-nums">{stage.avgMessagesPerDay.toFixed(1)}</span>
                </div>
                <div class="flex justify-between">
                  <span class="text-muted-foreground">Retention:</span>
                  <span class="font-medium tabular-nums">{stage.retentionRate.toFixed(1)}%</span>
                </div>
              </div>
            </div>
          {/each}
        </div>
      </section>

      <div class="grid gap-6 xl:grid-cols-2">
        <!-- Lifecycle Distribution Chart -->
        {#if lifecycleDistributionData()}
          <Panel boxed={false} title="Lifecycle Distribution">
            <div class="h-64">
              <Chart
                type="doughnut"
                data={lifecycleDistributionData()}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: true, position: 'right' }
                  }
                }}
                height="256px"
                className="lifecycle-distribution-chart"
              />
            </div>
          </Panel>
        {/if}

        <!-- Lifecycle History Chart -->
        {#if lifecycleHistoryData()}
          <Panel boxed={false} title="Lifecycle History">
            <div class="h-64">
              <Chart
                type="line"
                data={lifecycleHistoryData()}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: true, position: 'top' }
                  },
                  scales: {
                    y: { beginAtZero: true, stacked: true, title: { display: true, text: 'Member Count' } },
                    x: { stacked: true }
                  }
                }}
                height="256px"
                className="lifecycle-history-chart"
              />
            </div>
          </Panel>
        {/if}
      </div>

      <!-- Retention Rates by Stage -->
      <Panel boxed={false} title="Retention Rates">
        <div class="space-y-3">
          {#each ['NEW', 'ACTIVE', 'ESTABLISHED', 'VETERAN']
            .map(stageKey => data.guildAnalytics.lifecycleStages[stageKey])
            .filter(Boolean) as stage (stage.stage)}
            <div class="space-y-2">
              <div class="flex justify-between text-sm">
                <span class="font-medium">{STAGE_LABELS[stage.stage] || stage.stage}</span>
                <span class="font-semibold tabular-nums">{stage.retentionRate.toFixed(1)}%</span>
              </div>
              <div class="h-2 w-full rounded-full bg-muted">
                <div
                  class="h-2 rounded-full transition-all"
                  style="width: {stage.retentionRate}%; background-color: {STAGE_COLORS[stage.stage] || '#6b7280'}"
                ></div>
              </div>
            </div>
          {/each}
        </div>
      </Panel>
    {:else}
      <PageState
        variant="empty"
        title="No lifecycle data"
        message="No member lifecycle data is available for this server yet."
      />
    {/if}
  </PageBody>
</Page>

<Dialog.Root bind:open={showInfoModal}>
  <Dialog.Content class="max-w-xl w-[85vw] sm:w-[90vw]">
    <Dialog.Header>
      <Dialog.Title>Member Lifecycle Metrics</Dialog.Title>
      <Dialog.Description>
        Understanding member journey and retention across lifecycle stages
      </Dialog.Description>
    </Dialog.Header>
    
    <div class="space-y-4 py-4">
      <div>
        <h3 class="font-semibold mb-2">How Join Dates Are Tracked</h3>
        <p class="text-sm text-muted-foreground mb-2">
          Member join dates are determined using the following priority:
        </p>
        <ol class="list-decimal list-inside text-sm text-muted-foreground space-y-1">
          <li><strong>Join Events:</strong> If a join event was recorded when the member joined (stored in analytics), that timestamp is used.</li>
          <li><strong>Discord API:</strong> If no join event exists, the system queries Discord's API using <code>Member.getTimeJoined()</code> to get the actual join date. This join event is then automatically backfilled for future use.</li>
          <li><strong>Fallback:</strong> If the member cannot be found or has no join date available, the system assumes they joined 60 days ago (placing them in the "Established" stage).</li>
        </ol>
        <p class="text-sm text-muted-foreground mt-2">
          This ensures accurate lifecycle stage categorization even for members who joined before analytics tracking began.
        </p>
      </div>
      
      <div>
        <h3 class="font-semibold mb-2">Lifecycle Stages</h3>
        <p class="text-sm text-muted-foreground mb-2">
          Members are categorized into stages based on how many days have passed since they joined:
        </p>
        <ul class="list-disc list-inside text-sm text-muted-foreground space-y-1">
          <li><strong>New (0-7 days):</strong> Recently joined members. Focus on onboarding and first impressions.</li>
          <li><strong>Active (7-30 days):</strong> Members who have been around for a week to a month. Building engagement habits.</li>
          <li><strong>Established (30-90 days):</strong> Members who have been active for 1-3 months. Core community members.</li>
          <li><strong>Veteran (90+ days):</strong> Long-term members. Community leaders and regular contributors.</li>
        </ul>
      </div>
      
      <div>
        <h3 class="font-semibold mb-2">Key Metrics</h3>
        <ul class="list-disc list-inside text-sm text-muted-foreground space-y-1">
          <li><strong>Member Count:</strong> Number of members currently in this stage.</li>
          <li><strong>Average Engagement Score:</strong> Average engagement points for members in this stage. Higher scores indicate more active members.</li>
          <li><strong>Average Messages Per Day:</strong> Average daily message activity for members in this stage.</li>
          <li><strong>Retention Rate:</strong> Percentage of members in this stage who have an engagement score greater than 0 (indicating they are still active). Calculated as: (active members / total members in stage) × 100.</li>
        </ul>
      </div>
      
      <div>
        <h3 class="font-semibold mb-2">Using Lifecycle Data</h3>
        <p class="text-sm text-muted-foreground">
          These metrics help you understand member progression and identify where members might be dropping off. 
          Low retention in early stages suggests onboarding issues, while high engagement in veteran stages indicates a healthy, long-term community.
        </p>
      </div>
    </div>
    
    <Dialog.Footer>
      <Button onclick={() => showInfoModal = false}>Got it</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<style>
  :global(.lifecycle-distribution-chart),
  :global(.lifecycle-history-chart) {
    height: 100%;
    width: 100%;
  }
</style>

