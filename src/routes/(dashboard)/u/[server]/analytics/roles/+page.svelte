<script lang="ts">
  import Chart from '$lib/components/charts/Chart.svelte';
  import { Page, PageToolbar, PageBody, PageState, Panel, Callout } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Shield, Info } from 'lucide-svelte';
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

  // Prepare role stats chart
  let roleStatsData = $derived(() => {
    if (!data.guildAnalytics?.roleStats || Object.keys(data.guildAnalytics.roleStats).length === 0) {
      return null;
    }

    const roles = Object.values(data.guildAnalytics.roleStats)
      .sort((a, b) => (b.messageCount + b.reactionCount) - (a.messageCount + a.reactionCount))
      .slice(0, 10);

    return {
      labels: roles.map(r => r.roleName || `Role ${r.roleId.slice(-6)}`),
      datasets: [
        {
          label: 'Messages',
          data: roles.map(r => r.messageCount),
          backgroundColor: '#10b98180',
          borderColor: '#10b981',
          borderWidth: 1
        },
        {
          label: 'Reactions',
          data: roles.map(r => r.reactionCount),
          backgroundColor: '#f59e0b80',
          borderColor: '#f59e0b',
          borderWidth: 1
        }
      ]
    };
  });

  // Prepare role history chart
  let roleHistoryData = $derived(() => {
    if (!data.guildAnalytics?.roleStatsHistory || data.guildAnalytics.roleStatsHistory.length === 0) {
      return null;
    }

    const history = data.guildAnalytics.roleStatsHistory;
    const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));

    return {
      labels: sorted.map(h => h.date),
      datasets: [
        {
          label: 'Total Role Activity',
          data: sorted.map(h => (h.metrics?.totalRoleActivity as number) || 0),
          borderColor: '#3b82f6',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          borderWidth: 2,
          fill: true,
          tension: 0.4
        },
        {
          label: 'Role Count',
          data: sorted.map(h => (h.metrics?.roleCount as number) || 0),
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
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
  <title>Role Analytics - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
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

    {#if data.guildAnalytics?.roleStats && Object.keys(data.guildAnalytics.roleStats).length > 0}
      <!-- Role Stats Table -->
      <section class="space-y-3">
        <h2 class="font-serif text-base font-semibold">Role Activity Statistics</h2>
        <div class="divide-y divide-border border-y border-border">
          {#each Object.values(data.guildAnalytics.roleStats)
            .sort((a, b) => (b.messageCount + b.reactionCount) - (a.messageCount + a.reactionCount))
            .slice(0, 20) as role (role.roleId)}
            <div class="flex items-center gap-4 py-3">
              <Shield class="h-5 w-5 text-muted-foreground" />
              <div class="min-w-0 flex-1">
                <div class="truncate font-medium text-foreground">{role.roleName || `Role ${role.roleId?.slice(-6)}`}</div>
                <div class="mt-1 text-xs tabular-nums text-muted-foreground">
                  {role.uniqueMembers} members
                </div>
              </div>
              <div class="flex gap-6 text-sm tabular-nums">
                <div class="text-center">
                  <div class="font-medium text-foreground">{formatNumber(role.messageCount)}</div>
                  <div class="text-xs text-muted-foreground">messages</div>
                </div>
                <div class="text-center">
                  <div class="font-medium text-foreground">{formatNumber(role.reactionCount)}</div>
                  <div class="text-xs text-muted-foreground">reactions</div>
                </div>
                <div class="text-center">
                  <div class="font-medium text-foreground">{role.engagementRate.toFixed(1)}</div>
                  <div class="text-xs text-muted-foreground">engagement</div>
                </div>
              </div>
            </div>
          {/each}
        </div>
      </section>

      <div class="grid gap-6 xl:grid-cols-2">
        <!-- Role Activity Chart -->
        {#if roleStatsData()}
          <Panel boxed={false} title="Top Roles Activity">
            <div class="h-64">
              <Chart
                type="bar"
                data={roleStatsData()}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: true, position: 'top' }
                  },
                  scales: {
                    x: {
                      ticks: {
                        maxRotation: 45,
                        minRotation: 45
                      }
                    },
                    y: { beginAtZero: true }
                  }
                }}
                height="256px"
                className="role-stats-chart"
              />
            </div>
          </Panel>
        {/if}

        <!-- Role History Chart -->
        {#if roleHistoryData()}
          <Panel boxed={false} title="Role Activity History">
            <div class="h-64">
              <Chart
                type="line"
                data={roleHistoryData()}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: true, position: 'top' }
                  },
                  scales: {
                    y: { beginAtZero: true, title: { display: true, text: 'Total Activity' } },
                    y1: { beginAtZero: true, position: 'right', title: { display: true, text: 'Role Count' } }
                  }
                }}
                height="256px"
                className="role-history-chart"
              />
            </div>
          </Panel>
        {/if}
      </div>
    {:else}
      <PageState
        variant="empty"
        title="No role data"
        message="No role analytics data is available for this server yet."
      />
    {/if}
  </PageBody>
</Page>

<Dialog.Root bind:open={showInfoModal}>
  <Dialog.Content class="max-w-xl w-[85vw] sm:w-[90vw]">
    <Dialog.Header>
      <Dialog.Title>Role Analytics Metrics</Dialog.Title>
      <Dialog.Description>
        Understanding activity and engagement by role
      </Dialog.Description>
    </Dialog.Header>
    
    <div class="space-y-4 py-4">
      <div>
        <h3 class="font-semibold mb-2">Role Activity Statistics</h3>
        <ul class="list-disc list-inside text-sm text-muted-foreground space-y-1">
          <li><strong>Message Count:</strong> Total messages sent by members with this role.</li>
          <li><strong>Reaction Count:</strong> Total reactions added by members with this role.</li>
          <li><strong>Unique Members:</strong> Number of distinct members who have this role and are active.</li>
          <li><strong>Engagement Rate:</strong> Average activity per member (messages + reactions / unique members). Higher values indicate more engaged role members.</li>
        </ul>
      </div>
      
      <div>
        <h3 class="font-semibold mb-2">Understanding Role Engagement</h3>
        <p class="text-sm text-muted-foreground">
          These metrics help identify which roles are most active in your community. High engagement rates suggest roles that are well-integrated and contributing to community activity. 
          This can help you understand which roles drive engagement and which might need more attention or incentives.
        </p>
      </div>
    </div>
    
    <Dialog.Footer>
      <Button onclick={() => showInfoModal = false}>Got it</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<style>
  :global(.role-stats-chart),
  :global(.role-history-chart) {
    height: 100%;
    width: 100%;
  }
</style>

