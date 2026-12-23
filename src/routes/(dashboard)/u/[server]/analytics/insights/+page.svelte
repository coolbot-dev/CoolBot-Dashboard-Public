<script lang="ts">
  import { Page, PageToolbar, PageBody, PageState, Stat } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { AlertTriangle, TrendingUp, TrendingDown, Minus, Lightbulb, Users, AlertCircle, FileText, Download } from 'lucide-svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  
  let loading = $state(false);
  let refreshing = $state(false);
  let reports = $state<any[]>([]);
  let loadingReports = $state(false);
  let generatingReport = $state(false);
  let reportType = $state<'WEEKLY' | 'MONTHLY'>('WEEKLY');
  let membersMap = $state<Record<string, any>>({});
  let loadingMembers = $state(false);

  function formatNumber(num: number): string {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  }

  function formatPercent(value: number): string {
    const sign = value >= 0 ? '+' : '';
    return `${sign}${value.toFixed(1)}%`;
  }

  type Tone = 'success' | 'warning' | 'danger' | 'muted';

  const PRIORITY_BADGE: Record<string, Tone> = {
    HIGH: 'danger',
    MEDIUM: 'warning',
    LOW: 'muted'
  };

  const SEVERITY_BADGE: Record<string, Tone> = {
    HIGH: 'danger',
    MEDIUM: 'warning'
  };

  const SEVERITY_TEXT: Record<string, string> = {
    HIGH: 'text-danger',
    MEDIUM: 'text-warning'
  };

  const TREND_TEXT: Record<string, string> = {
    INCREASING: 'text-success',
    DECREASING: 'text-danger'
  };

  function getPriorityBadge(priority: string): Tone {
    return PRIORITY_BADGE[priority] ?? 'muted';
  }

  function getSeverityBadge(severity: string): Tone {
    return SEVERITY_BADGE[severity] ?? 'muted';
  }

  function getSeverityText(severity: string): string {
    return SEVERITY_TEXT[severity] ?? 'text-muted-foreground';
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

  function getTrendColor(trend: string): string {
    return TREND_TEXT[trend] ?? 'text-muted-foreground';
  }

  function getAnomalyIcon(type: string) {
    if (type.includes('SPIKE') || type.includes('JOIN')) {
      return AlertTriangle;
    }
    return AlertCircle;
  }

  async function refreshInsights() {
    refreshing = true;
    try {
      const response = await fetch('/api/v2/analytics/insights', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ serverId: data.serverId })
      });

      if (response.ok) {
        const result = await response.json();
        data.insights = result?.data || result;
      }
    } catch (err) {
      console.error('Failed to refresh insights:', err);
    } finally {
      refreshing = false;
    }
  }

  async function loadReports() {
    loadingReports = true;
    try {
      const response = await fetch('/api/v2/analytics/insights/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ serverId: data.serverId })
      });

      if (response.ok) {
        const result = await response.json();
        reports = result?.data || [];
      }
    } catch (err) {
      console.error('Failed to load reports:', err);
    } finally {
      loadingReports = false;
    }
  }

  async function generateReport() {
    generatingReport = true;
    try {
      const response = await fetch('/api/v2/analytics/insights/generate-report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ serverId: data.serverId, type: reportType })
      });

      if (response.ok) {
        const result = await response.json();
        const newReport = result?.data;
        if (newReport) {
          reports = [newReport, ...reports];
        }
      }
    } catch (err) {
      console.error('Failed to generate report:', err);
    } finally {
      generatingReport = false;
    }
  }

  function exportReport(report: any) {
    const dataStr = JSON.stringify(report.insightsData, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `insights-report-${report.reportType.toLowerCase()}-${report.periodStart}-${report.periodEnd}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function loadMembers(memberIds: string[]) {
    if (!memberIds.length || !data.serverId || loadingMembers) return;
    
    // Filter out IDs that are already loaded
    const idsToLoad = memberIds.filter(id => !membersMap[id]);
    if (!idsToLoad.length) return;
    
    loadingMembers = true;
    try {
      const batchSize = 50;
      const batches: string[][] = [];
      
      for (let i = 0; i < idsToLoad.length; i += batchSize) {
        batches.push(idsToLoad.slice(i, i + batchSize));
      }

      for (const batch of batches) {
        const response = await fetch('/api/bulk-members', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            serverId: data.serverId,
            memberIds: batch,
          }),
        });

        if (response.ok) {
          const result = await response.json();
          if (result.success && result.data) {
            membersMap = { ...membersMap, ...result.data };
          }
        }
      }
    } catch (e) {
      console.error('Error loading member profiles:', e);
    } finally {
      loadingMembers = false;
    }
  }

  function getMemberName(userId: string): string {
    const member = membersMap[userId];
    return member?.user_name || `User ${userId?.slice(-6)}`;
  }

  function getMemberAvatar(userId: string): string | null {
    const member = membersMap[userId];
    return member?.avatar_url || null;
  }

  // Load member data when at-risk members are available
  $effect(() => {
    const health = data.insights?.memberHealth;
    if (health?.atRiskMembers && health.atRiskMembers.length > 0) {
      const memberIds = health.atRiskMembers.map((m: any) => m.userId).filter(Boolean);
      if (memberIds.length > 0) {
        loadMembers(memberIds);
      }
    }
  });

  // Load reports on mount
  $effect(() => {
    if (data.serverId) {
      loadReports();
    }
  });
</script>

<svelte:head>
  <title>Insights - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Page>
  <PageToolbar>
    {#snippet actions()}
      <Button variant="outline" size="sm" onclick={refreshInsights} disabled={refreshing}>
        {refreshing ? 'Refreshing...' : 'Refresh'}
      </Button>
    {/snippet}
  </PageToolbar>

  <PageBody width="wide">
    {#if data.insightsError}
      <PageState variant="error" title="Insights error" message={data.insightsError} />
    {:else if !data.insights}
      <PageState
        variant="empty"
        title="No insights available"
        message="Insights will be generated once you have sufficient analytics data."
      />
    {:else}
      <!-- Week-over-Week Comparison -->
      {#if data.insights.weekOverWeek}
        {@const wow = data.insights.weekOverWeek}
        <section class="space-y-3">
          <h2 class="font-serif text-base font-semibold">Week-over-Week Comparison</h2>
          <div class="grid grid-cols-1 gap-px overflow-hidden border-y border-border bg-border md:grid-cols-3">
            <!-- Messages -->
            {#if wow.messages}
              {@const msg = wow.messages}
              {@const MsgIcon = getTrendIcon(msg.trend)}
              <div class="bg-card p-4">
                <div class="mb-2 flex items-center justify-between">
                  <span class="text-xs text-muted-foreground">Messages</span>
                  <MsgIcon class={`h-4 w-4 ${getTrendColor(msg.trend)}`} />
                </div>
                <div class="font-serif text-2xl tabular-nums">{formatNumber(msg.current)}</div>
                <div class="mt-1 text-xs tabular-nums text-muted-foreground">
                  Previous: {formatNumber(msg.previous)} ({formatPercent(msg.change)})
                </div>
              </div>
            {/if}

            <!-- Reactions -->
            {#if wow.reactions}
              {@const react = wow.reactions}
              {@const ReactIcon = getTrendIcon(react.trend)}
              <div class="bg-card p-4">
                <div class="mb-2 flex items-center justify-between">
                  <span class="text-xs text-muted-foreground">Reactions</span>
                  <ReactIcon class={`h-4 w-4 ${getTrendColor(react.trend)}`} />
                </div>
                <div class="font-serif text-2xl tabular-nums">{formatNumber(react.current)}</div>
                <div class="mt-1 text-xs tabular-nums text-muted-foreground">
                  Previous: {formatNumber(react.previous)} ({formatPercent(react.change)})
                </div>
              </div>
            {/if}

            <!-- Voice -->
            {#if wow.voice}
              {@const voice = wow.voice}
              {@const VoiceIcon = getTrendIcon(voice.trend)}
              <div class="bg-card p-4">
                <div class="mb-2 flex items-center justify-between">
                  <span class="text-xs text-muted-foreground">Voice (minutes)</span>
                  <VoiceIcon class={`h-4 w-4 ${getTrendColor(voice.trend)}`} />
                </div>
                <div class="font-serif text-2xl tabular-nums">{formatNumber(voice.current)}</div>
                <div class="mt-1 text-xs tabular-nums text-muted-foreground">
                  Previous: {formatNumber(voice.previous)} ({formatPercent(voice.change)})
                </div>
              </div>
            {/if}
          </div>

          {#if wow.overallTrend}
            {@const OverallIcon = getTrendIcon(wow.overallTrend)}
            <div class="flex items-center gap-2 text-sm">
              <OverallIcon class={`h-5 w-5 ${getTrendColor(wow.overallTrend)}`} />
              <span class="font-medium">
                Overall trend: <span class={getTrendColor(wow.overallTrend)}>{wow.overallTrend}</span>
                {#if wow.overallChange !== undefined}
                  <span class={`tabular-nums ${getTrendColor(wow.overallTrend)}`}> ({formatPercent(wow.overallChange)})</span>
                {/if}
              </span>
            </div>
          {/if}
        </section>
      {/if}

      <!-- Actionable Recommendations -->
      {#if data.insights.recommendations && data.insights.recommendations.length > 0}
        <section class="space-y-3">
          <h2 class="flex items-center gap-2 font-serif text-base font-semibold">
            <Lightbulb class="h-4 w-4 text-primary" />
            Actionable Recommendations
          </h2>
          <div class="divide-y divide-border border-y border-border">
            {#each data.insights.recommendations as rec}
              <div class="py-3">
                <div class="mb-1 flex items-center gap-2">
                  <Badge variant={getPriorityBadge(rec.priority)}>{rec.priority}</Badge>
                  <span class="font-medium">{rec.title}</span>
                </div>
                <p class="text-sm text-muted-foreground">{rec.message}</p>
              </div>
            {/each}
          </div>
        </section>
      {/if}

      <!-- Anomalies -->
      {#if data.insights.anomalies && data.insights.anomalies.length > 0}
        <section class="space-y-3">
          <h2 class="flex items-center gap-2 font-serif text-base font-semibold">
            <AlertTriangle class="h-4 w-4 text-danger" />
            Detected Anomalies
          </h2>
          <div class="divide-y divide-border border-y border-border">
            {#each data.insights.anomalies as anomaly}
              {@const AnomalyIcon = getAnomalyIcon(anomaly.type)}
              <div class="flex items-start gap-3 py-3">
                <AnomalyIcon class={`mt-0.5 h-5 w-5 ${getSeverityText(anomaly.severity)}`} />
                <div class="flex-1">
                  <div class="mb-1 flex items-center gap-2">
                    <Badge variant={getSeverityBadge(anomaly.severity)}>
                      {anomaly.severity}
                    </Badge>
                    <span class="text-sm font-medium">{anomaly.type.replace(/_/g, ' ')}</span>
                  </div>
                  <p class="text-sm text-muted-foreground">{anomaly.message}</p>
                  {#if anomaly.date}
                    <p class="mt-1 text-xs tabular-nums text-muted-foreground">Date: {anomaly.date}</p>
                  {/if}
                  {#if anomaly.timestamp}
                    <p class="mt-1 text-xs tabular-nums text-muted-foreground">Time: {new Date(anomaly.timestamp).toLocaleString()}</p>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        </section>
      {/if}

      <!-- Member Health -->
      {#if data.insights.memberHealth}
        {@const health = data.insights.memberHealth}
        <section class="space-y-3">
          <h2 class="flex items-center gap-2 font-serif text-base font-semibold">
            <Users class="h-4 w-4 text-primary" />
            Member Health
          </h2>
          <div class="grid grid-cols-1 gap-px overflow-hidden border-y border-border bg-border md:grid-cols-3">
            <Stat label="Total members" value={formatNumber(health.totalMembers || 0)} />
            <Stat label="At risk" value={formatNumber(health.atRiskCount || 0)} />
            <Stat label="Healthy" value={formatNumber(health.healthyCount || 0)} />
          </div>

          {#if health.atRiskMembers && health.atRiskMembers.length > 0}
            <div class="space-y-2">
              <h3 class="text-sm font-medium">At-Risk Members (Top 10)</h3>
              <p class="text-xs text-muted-foreground">Members with declining engagement (activity drop >50%)</p>
              <div class="divide-y divide-border border-y border-border">
                {#each health.atRiskMembers as member}
                  <a
                    href="/u/{data.serverId}/members/{member.userId}?tab=activity"
                    class="block px-1 py-3 transition-colors hover:bg-muted/50"
                  >
                    <div class="flex items-center justify-between gap-3">
                      <div class="flex min-w-0 flex-1 items-center gap-3">
                        <Avatar class="h-10 w-10 flex-shrink-0">
                          {#if getMemberAvatar(member.userId)}
                            <AvatarImage src={getMemberAvatar(member.userId)} alt={getMemberName(member.userId)} />
                          {/if}
                          <AvatarFallback class="bg-primary text-primary-foreground">
                            {getMemberName(member.userId).slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div class="min-w-0 flex-1">
                          <div class="truncate font-medium">
                            {getMemberName(member.userId)}
                          </div>
                          <div class="text-xs tabular-nums text-muted-foreground">
                            {#if member.declinePercent !== undefined && member.declinePercent > 0}
                              Activity declined {member.declinePercent.toFixed(0)}%
                              ({member.recentActivityCount || 0} vs {member.previousActivityCount || 0})
                            {:else}
                              Engagement: {member.engagementScore?.toFixed(2) || '0.00'} |
                              Messages/day: {member.avgMessagesPerDay?.toFixed(1) || '0.0'}
                            {/if}
                          </div>
                        </div>
                      </div>
                      <Badge variant={member.riskLevel === 'HIGH' ? 'danger' : 'warning'}>
                        {member.riskLevel || 'MEDIUM'} RISK
                      </Badge>
                    </div>
                  </a>
                {/each}
              </div>
            </div>
          {/if}
        </section>
      {/if}

      <!-- Automated Reports -->
      <section class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="flex items-center gap-2 font-serif text-base font-semibold">
            <FileText class="h-4 w-4 text-primary" />
            Automated Reports
          </h2>
          <div class="flex items-center gap-2">
            <select
              bind:value={reportType}
              aria-label="Report type"
              class="h-8 w-32 rounded-md border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="WEEKLY">Weekly</option>
              <option value="MONTHLY">Monthly</option>
            </select>
            <Button size="sm" onclick={generateReport} disabled={generatingReport}>
              {generatingReport ? 'Generating...' : 'Generate Report'}
            </Button>
          </div>
        </div>

        {#if loadingReports}
          <PageState variant="loading" skeleton="table" />
        {:else if reports.length === 0}
          <PageState
            variant="empty"
            title="No reports generated yet"
            message="Generate a weekly or monthly report to get started."
          />
        {:else}
          <div class="divide-y divide-border border-y border-border">
            {#each reports as report}
              <div class="flex items-center justify-between gap-3 py-3">
                <div class="flex-1">
                  <div class="mb-1 flex items-center gap-2">
                    <Badge>{report.reportType}</Badge>
                    <span class="font-medium tabular-nums">
                      {report.periodStart} to {report.periodEnd}
                    </span>
                  </div>
                  <p class="text-sm tabular-nums text-muted-foreground">
                    Generated: {new Date(report.generatedAt).toLocaleString()}
                  </p>
                </div>
                <Button variant="outline" size="sm" onclick={() => exportReport(report)}>
                  <Download class="mr-2 h-4 w-4" />
                  Export JSON
                </Button>
              </div>
            {/each}
          </div>
        {/if}
      </section>
    {/if}
  </PageBody>
</Page>
