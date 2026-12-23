<script lang="ts">
  import Chart from '$lib/components/charts/Chart.svelte';
  import { Page, PageToolbar, PageBody, PageState, Panel, StatStrip, Stat, Callout } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Users, Flame, BarChart3, Gamepad2, Tv, Music, Radio, Target, ChevronLeft, ChevronRight, Hash, Activity, Shield, TrendingUp, Clock } from 'lucide-svelte';
  import { goto } from '$app/navigation';
  import AnalyticsChatFloating from '$lib/components/analytics/AnalyticsChatFloating.svelte';
  import { totalStandardVoiceSeconds, totalRosterVoiceSeconds, voiceMinutes } from '$lib/analytics/voiceBucketTotals';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // Calculate churn metrics
  let joins = $derived(data.guildAnalytics?.totalJoins30d ?? 0);
  let leaves = $derived(data.guildAnalytics?.totalLeaves30d ?? 0);
  let churnRate = $derived(
    data.guildAnalytics?.churnRate30d !== undefined 
      ? data.guildAnalytics.churnRate30d 
      : (joins > 0 ? (leaves * 100.0 / joins) : 0.0)
  );

  // Calculate combined member events (sorted by timestamp, most recent first)
  let memberEvents = $derived(() => {
    if (!data.guildAnalytics) return [];
    
    const events: Array<{type: 'join' | 'leave', userId: string, userName: string, timestamp: string}> = [];
    
    if (data.guildAnalytics.joinEvents) {
      data.guildAnalytics.joinEvents.forEach((event: any) => {
        events.push({
          type: 'join',
          userId: event.userId,
          userName: event.userName || `User ${event.userId?.slice(-6)}`,
          timestamp: event.timestamp
        });
      });
    }
    
    if (data.guildAnalytics.leaveEvents) {
      data.guildAnalytics.leaveEvents.forEach((event: any) => {
        events.push({
          type: 'leave',
          userId: event.userId,
          userName: event.userName || `User ${event.userId?.slice(-6)}`,
          timestamp: event.timestamp
        });
      });
    }
    
    // Sort by timestamp descending (most recent first) and limit to 50
    return events.sort((a, b) => {
      const timeA = new Date(a.timestamp).getTime();
      const timeB = new Date(b.timestamp).getTime();
      return timeB - timeA;
    }).slice(0, 50);
  });

  function formatNumber(num: number): string {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  }

  function formatTimestamp(timestamp: string | number): string {
    if (!timestamp) return 'Never';
    try {
      const date = new Date(timestamp);
      if (isNaN(date.getTime())) return 'Invalid date';
      return date.toLocaleString();
    } catch (error) {
      return 'Invalid date';
    }
  }

  function formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  }

  function getActivityIcon(type: string) {
    switch (type?.toUpperCase()) {
      case 'PLAYING': return Gamepad2;
      case 'WATCHING': return Tv;
      case 'LISTENING': return Music;
      case 'STREAMING': return Radio;
      default: return Target;
    }
  }

  // Helper to convert UTC timestamp to local date components
  function getLocalDateTime(utcTimestamp: string): { date: string; hour: number } | null {
    try {
      let normalizedTimestamp = utcTimestamp;

      // Handle truncated timestamp format like "2025-09-11T20Z" or "2025-09-14T18Z"
      if (/^\d{4}-\d{2}-\d{2}T\d{1,2}Z$/.test(utcTimestamp)) {
        normalizedTimestamp = utcTimestamp.replace(/T(\d{1,2})Z$/, 'T$1:00:00Z');
      }

      const utcDate = new Date(normalizedTimestamp);
      if (isNaN(utcDate.getTime())) {
        return null;
      }

      const localYear = utcDate.getFullYear();
      const localMonth = utcDate.getMonth();
      const localDay = utcDate.getDate();
      const localHour = utcDate.getHours();
      
      const localDate = new Date(localYear, localMonth, localDay, localHour);
      const dateString = localDate.toLocaleDateString('en-CA'); // YYYY-MM-DD
      const hour = localDate.getHours();

      return { date: dateString, hour };
    } catch (error) {
      return null;
    }
  }

  // Transform hourly buckets to daily data with proper local timezone conversion
  let dailyChartData = $derived(data.guildAnalytics?.hourlyBuckets ? (() => {
    const dailyAggregated: Record<string, {
      activity: number;
      vAct: number; vDeaf: number; vAlone: number;
      rAct: number; rDeaf: number; rAlone: number;
    }> = {};
    
    // Aggregate hourly buckets by local date
    Object.entries(data.guildAnalytics.hourlyBuckets).forEach(([timestamp, bucketData]: [string, any]) => {
      const localTime = getLocalDateTime(timestamp);
      if (!localTime) return;
      
      if (!dailyAggregated[localTime.date]) {
        dailyAggregated[localTime.date] = {
          activity: 0, vAct: 0, vDeaf: 0, vAlone: 0, rAct: 0, rDeaf: 0, rAlone: 0
        };
      }
      
      dailyAggregated[localTime.date].activity += (bucketData.basic || 0) + (bucketData.msg || 0) + (bucketData.rich || 0) + (bucketData.reactions || 0);
      dailyAggregated[localTime.date].vAct += voiceMinutes(Number(bucketData.voiceSeconds || 0));
      dailyAggregated[localTime.date].vDeaf += voiceMinutes(Number(bucketData.voiceDeafMutedSeconds || 0));
      dailyAggregated[localTime.date].vAlone += voiceMinutes(Number(bucketData.voiceAloneSeconds || 0));
      dailyAggregated[localTime.date].rAct += voiceMinutes(Number(bucketData.rosterVoiceSeconds || 0));
      dailyAggregated[localTime.date].rDeaf += voiceMinutes(Number(bucketData.rosterVoiceDeafMutedSeconds || 0));
      dailyAggregated[localTime.date].rAlone += voiceMinutes(Number(bucketData.rosterVoiceAloneSeconds || 0));
    });
    
    const sortedDates = Object.keys(dailyAggregated).sort();
    
    return {
      labels: sortedDates,
      datasets: [
        {
          label: 'General Activity',
          data: sortedDates.map(date => dailyAggregated[date].activity),
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4,
          pointRadius: 3,
          pointHoverRadius: 5,
          yAxisID: 'y'
        },
        {
          label: 'Voice — active (min)',
          data: sortedDates.map(date => dailyAggregated[date].vAct),
          borderColor: '#fbbf24',
          backgroundColor: 'rgba(251, 191, 36, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4,
          pointRadius: 3,
          pointHoverRadius: 5,
          yAxisID: 'y1'
        },
        {
          label: 'Voice — muted/deafened (min)',
          data: sortedDates.map(date => dailyAggregated[date].vDeaf),
          borderColor: '#ca8a04',
          backgroundColor: 'rgba(202, 138, 4, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4,
          pointRadius: 3,
          pointHoverRadius: 5,
          yAxisID: 'y1'
        },
        {
          label: 'Voice — alone (min)',
          data: sortedDates.map(date => dailyAggregated[date].vAlone),
          borderColor: '#fcd34d',
          backgroundColor: 'rgba(252, 211, 77, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4,
          pointRadius: 3,
          pointHoverRadius: 5,
          yAxisID: 'y1'
        },
        {
          label: 'Roster voice — active (min)',
          data: sortedDates.map(date => dailyAggregated[date].rAct),
          borderColor: '#ec4899',
          backgroundColor: 'rgba(236, 72, 153, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4,
          pointRadius: 3,
          pointHoverRadius: 5,
          yAxisID: 'y1'
        },
        {
          label: 'Roster voice — muted/deafened (min)',
          data: sortedDates.map(date => dailyAggregated[date].rDeaf),
          borderColor: '#be185d',
          backgroundColor: 'rgba(190, 24, 93, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4,
          pointRadius: 3,
          pointHoverRadius: 5,
          yAxisID: 'y1'
        },
        {
          label: 'Roster voice — alone (min)',
          data: sortedDates.map(date => dailyAggregated[date].rAlone),
          borderColor: '#f472b6',
          backgroundColor: 'rgba(244, 114, 182, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.4,
          pointRadius: 3,
          pointHoverRadius: 5,
          yAxisID: 'y1'
        }
      ]
    };
  })() : null);

  // Transform hourly buckets for dual-axis bar chart (convert UTC to local time)
  let hourlyChartData = $derived(data.guildAnalytics?.hourlyBuckets ? (() => {
    const hourly: Record<string, number> = {};
    const hVA: Record<string, number> = {};
    const hVD: Record<string, number> = {};
    const hVL: Record<string, number> = {};
    const hRA: Record<string, number> = {};
    const hRD: Record<string, number> = {};
    const hRL: Record<string, number> = {};
    for (let i = 0; i < 24; i++) {
      const key = i.toString().padStart(2, '0');
      hourly[key] = 0;
      hVA[key] = 0; hVD[key] = 0; hVL[key] = 0;
      hRA[key] = 0; hRD[key] = 0; hRL[key] = 0;
    }
    
    Object.entries(data.guildAnalytics.hourlyBuckets).forEach(([timestamp, bucketData]: [string, any]) => {
      const localTime = getLocalDateTime(timestamp);
      if (!localTime) return;
      
      const hourKey = localTime.hour.toString().padStart(2, '0');
      hourly[hourKey] += (bucketData.basic || 0) + (bucketData.msg || 0) + (bucketData.rich || 0) + (bucketData.reactions || 0);
      hVA[hourKey] += voiceMinutes(Number(bucketData.voiceSeconds || 0));
      hVD[hourKey] += voiceMinutes(Number(bucketData.voiceDeafMutedSeconds || 0));
      hVL[hourKey] += voiceMinutes(Number(bucketData.voiceAloneSeconds || 0));
      hRA[hourKey] += voiceMinutes(Number(bucketData.rosterVoiceSeconds || 0));
      hRD[hourKey] += voiceMinutes(Number(bucketData.rosterVoiceDeafMutedSeconds || 0));
      hRL[hourKey] += voiceMinutes(Number(bucketData.rosterVoiceAloneSeconds || 0));
    });

    const sortedH = Object.keys(hourly).sort((a, b) => Number(a) - Number(b));
    const labels = sortedH.map(h => `${h}:00`);
    return {
      labels,
      datasets: [
        {
          label: 'General Activity',
          data: sortedH.map(key => hourly[key]),
          backgroundColor: '#10b98180',
          borderColor: '#10b981',
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
          yAxisID: 'y'
        },
        {
          label: 'Voice — active (min)',
          data: sortedH.map(key => hVA[key]),
          backgroundColor: '#fbbf2480',
          borderColor: '#fbbf24',
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
          yAxisID: 'y1'
        },
        {
          label: 'Voice — muted/deaf (min)',
          data: sortedH.map(key => hVD[key]),
          backgroundColor: '#ca8a0480',
          borderColor: '#ca8a04',
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
          yAxisID: 'y1'
        },
        {
          label: 'Voice — alone (min)',
          data: sortedH.map(key => hVL[key]),
          backgroundColor: '#fcd34d80',
          borderColor: '#fcd34d',
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
          yAxisID: 'y1'
        },
        {
          label: 'Roster — active (min)',
          data: sortedH.map(key => hRA[key]),
          backgroundColor: '#ec489980',
          borderColor: '#ec4899',
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
          yAxisID: 'y1'
        },
        {
          label: 'Roster — muted/deaf (min)',
          data: sortedH.map(key => hRD[key]),
          backgroundColor: '#be185d80',
          borderColor: '#be185d',
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
          yAxisID: 'y1'
        },
        {
          label: 'Roster — alone (min)',
          data: sortedH.map(key => hRL[key]),
          backgroundColor: '#f472b680',
          borderColor: '#f472b6',
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
          yAxisID: 'y1'
        }
      ]
    };
  })() : null);

  // Available dates for 24-hour chart navigation (converted to local time zone)
  let availableDates = $derived(() => {
    if (!data.guildAnalytics?.hourlyBuckets) return [];
    
    // Extract all unique dates from hourlyBuckets
    const localDates = Object.keys(data.guildAnalytics.hourlyBuckets)
      .map(timestamp => {
        const result = getLocalDateTime(timestamp);
        return result?.date;
      })
      .filter(date => date != null);
    return [...new Set(localDates)].sort().reverse(); // Most recent first
  });

  // Selected date for 24-hour chart
  let selectedDate = $state('');

  // Set initial selected date when data loads
  $effect(() => {
    if (availableDates().length > 0 && !selectedDate) {
      selectedDate = availableDates()[0]; // Most recent date
    }
  });

  // Navigation helpers
  function selectPreviousDate() {
    const dates = availableDates();
    const currentIndex = dates.indexOf(selectedDate);
    if (currentIndex > 0) {
      selectedDate = dates[currentIndex - 1];
    }
  }

  function selectNextDate() {
    const dates = availableDates();
    const currentIndex = dates.indexOf(selectedDate);
    if (currentIndex < dates.length - 1) {
      selectedDate = dates[currentIndex + 1];
    }
  }

  function formatDate(dateString: string): string {
    // Parse the date string as local time (YYYY-MM-DD format)
    const date = new Date(dateString + 'T00:00:00');
    return date.toLocaleDateString();
  }

  // 24-Hour Activity Patterns by Type for selected date (multi-line chart)
  let hourlyActivityPatterns = $derived(() => {
    if (!data.guildAnalytics?.hourlyBuckets || !selectedDate) return null;

    const aggregated: Record<string, Record<string, number>> = {
      basic: {},
      msg: {},
      rich: {},
      reactions: {},
      vAct: {}, vDeaf: {}, vAlone: {},
      rAct: {}, rDeaf: {}, rAlone: {}
    };

    // Initialize all hours 0-23 with 0
    for (let hour = 0; hour < 24; hour++) {
      const hourStr = hour.toString().padStart(2, '0');
      aggregated.basic[hourStr] = 0;
      aggregated.msg[hourStr] = 0;
      aggregated.rich[hourStr] = 0;
      aggregated.reactions[hourStr] = 0;
      aggregated.vAct[hourStr] = 0;
      aggregated.vDeaf[hourStr] = 0;
      aggregated.vAlone[hourStr] = 0;
      aggregated.rAct[hourStr] = 0;
      aggregated.rDeaf[hourStr] = 0;
      aggregated.rAlone[hourStr] = 0;
    }

    // Aggregate data by local hour for selected date only
    Object.entries(data.guildAnalytics.hourlyBuckets).forEach(([timestamp, bucketData]: [string, any]) => {
      const localTime = getLocalDateTime(timestamp);
      if (!localTime) return;

      const { date, hour } = localTime;

      // Only include data for the selected date
      if (date === selectedDate) {
        const hourKey = hour.toString().padStart(2, '0');
        if (aggregated.basic[hourKey] !== undefined) {
          aggregated.basic[hourKey] += (bucketData.basic || 0);
          aggregated.msg[hourKey] += (bucketData.msg || 0);
          aggregated.rich[hourKey] += (bucketData.rich || 0);
          aggregated.reactions[hourKey] += (bucketData.reactions || 0);
          aggregated.vAct[hourKey] += voiceMinutes(Number(bucketData.voiceSeconds || 0));
          aggregated.vDeaf[hourKey] += voiceMinutes(Number(bucketData.voiceDeafMutedSeconds || 0));
          aggregated.vAlone[hourKey] += voiceMinutes(Number(bucketData.voiceAloneSeconds || 0));
          aggregated.rAct[hourKey] += voiceMinutes(Number(bucketData.rosterVoiceSeconds || 0));
          aggregated.rDeaf[hourKey] += voiceMinutes(Number(bucketData.rosterVoiceDeafMutedSeconds || 0));
          aggregated.rAlone[hourKey] += voiceMinutes(Number(bucketData.rosterVoiceAloneSeconds || 0));
        }
      }
    });

    const labels = Array.from({ length: 24 }, (_, i) => `${i.toString().padStart(2, '0')}:00`);

    return {
      labels,
      datasets: [
        {
          label: 'Basic',
          data: labels.map((_, i) => aggregated.basic[i.toString().padStart(2, '0')] || 0),
          borderColor: '#8b5cf6',
          backgroundColor: 'rgba(139, 92, 246, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.1,
          pointRadius: 3,
          pointHoverRadius: 5
        },
        {
          label: 'Messages',
          data: labels.map((_, i) => aggregated.msg[i.toString().padStart(2, '0')] || 0),
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.1,
          pointRadius: 3,
          pointHoverRadius: 5
        },
        {
          label: 'Rich Messages',
          data: labels.map((_, i) => aggregated.rich[i.toString().padStart(2, '0')] || 0),
          borderColor: '#f59e0b',
          backgroundColor: 'rgba(245, 158, 11, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.1,
          pointRadius: 3,
          pointHoverRadius: 5
        },
        {
          label: 'Reactions',
          data: labels.map((_, i) => aggregated.reactions[i.toString().padStart(2, '0')] || 0),
          borderColor: '#ef4444',
          backgroundColor: 'rgba(239, 68, 68, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.1,
          pointRadius: 3,
          pointHoverRadius: 5
        },
        {
          label: 'Voice — active (min)',
          data: labels.map((_, i) => aggregated.vAct[i.toString().padStart(2, '0')] || 0),
          borderColor: '#06b6d4',
          backgroundColor: 'rgba(6, 182, 212, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.1,
          pointRadius: 3,
          pointHoverRadius: 5
        },
        {
          label: 'Voice — muted/deaf (min)',
          data: labels.map((_, i) => aggregated.vDeaf[i.toString().padStart(2, '0')] || 0),
          borderColor: '#0e7490',
          backgroundColor: 'rgba(14, 116, 144, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.1,
          pointRadius: 3,
          pointHoverRadius: 5
        },
        {
          label: 'Voice — alone (min)',
          data: labels.map((_, i) => aggregated.vAlone[i.toString().padStart(2, '0')] || 0),
          borderColor: '#22d3ee',
          backgroundColor: 'rgba(34, 211, 238, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.1,
          pointRadius: 3,
          pointHoverRadius: 5
        },
        {
          label: 'Roster — active (min)',
          data: labels.map((_, i) => aggregated.rAct[i.toString().padStart(2, '0')] || 0),
          borderColor: '#ec4899',
          backgroundColor: 'rgba(236, 72, 153, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.1,
          pointRadius: 3,
          pointHoverRadius: 5
        },
        {
          label: 'Roster — muted/deaf (min)',
          data: labels.map((_, i) => aggregated.rDeaf[i.toString().padStart(2, '0')] || 0),
          borderColor: '#be185d',
          backgroundColor: 'rgba(190, 24, 93, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.1,
          pointRadius: 3,
          pointHoverRadius: 5
        },
        {
          label: 'Roster — alone (min)',
          data: labels.map((_, i) => aggregated.rAlone[i.toString().padStart(2, '0')] || 0),
          borderColor: '#f472b6',
          backgroundColor: 'rgba(244, 114, 182, 0.1)',
          borderWidth: 2,
          fill: false,
          tension: 0.1,
          pointRadius: 3,
          pointHoverRadius: 5
        }
      ]
    };
  });
</script>

<svelte:head>
  <title>Analytics - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Page>
  <PageToolbar>
    {#if data.guildAnalytics?.lastAggregatedAt}
      <span class="text-sm tabular-nums text-muted-foreground">
        Last updated: {formatTimestamp(data.guildAnalytics.lastAggregatedAt)}
      </span>
    {/if}
  </PageToolbar>

  <PageBody width="wide">
  {#if data.analyticsError}
    <Callout variant="danger">
      <span class="font-medium">Analytics error:</span>
      {data.analyticsError}
    </Callout>
  {/if}

  {#if data.guildAnalytics}
    <!-- Overview Metrics -->
    <div class="space-y-3">
      <!-- First row: Basic metrics -->
      <div class="flex flex-wrap gap-px overflow-hidden border-y border-border bg-border">
        {#if data.guildAnalytics.memberCountEvaluated !== undefined}
          <div class="min-w-[12rem] flex-1 [&>*]:h-full">
            <Stat label="Members evaluated" value={formatNumber(data.guildAnalytics.memberCountEvaluated)} />
          </div>
        {/if}
        {#if data.guildAnalytics.activeMembers30d !== undefined}
          <div class="min-w-[12rem] flex-1 [&>*]:h-full">
            <Stat label="Active (30d)" value={formatNumber(data.guildAnalytics.activeMembers30d)} />
          </div>
        {/if}
        {#if data.guildAnalytics.engagementScoreAvg !== undefined}
          <div class="min-w-[12rem] flex-1 [&>*]:h-full">
            <Stat label="Avg engagement score" value={data.guildAnalytics.engagementScoreAvg.toFixed(2)} />
          </div>
        {/if}
        <div class="min-w-[12rem] flex-1 [&>*]:h-full">
          <Stat
            label="Leaves / Joins - churn rate (30d)"
            value={`${leaves} / ${joins} (${churnRate.toFixed(2)}%)`}
          />
        </div>
      </div>

      <!-- Second row: Analytics totals -->
      {#if data.guildAnalytics.dailyBuckets}
        {@const totals = (() => {
          let totalMessages = 0;
          let totalReactions = 0;
          let totalVoiceHours = 0;
          let totalRosterVoiceHours = 0;

          Object.values(data.guildAnalytics.dailyBuckets).forEach((bucket: any) => {
            totalMessages += (bucket.basic || 0) + (bucket.msg || 0) + (bucket.rich || 0);
            totalReactions += bucket.reactions || 0;
            totalVoiceHours += totalStandardVoiceSeconds(bucket) / 3600;
            totalRosterVoiceHours += totalRosterVoiceSeconds(bucket) / 3600;
          });

          return { totalMessages, totalReactions, totalVoiceHours, totalRosterVoiceHours };
        })()}
        <StatStrip>
          <Stat label="Total messages" value={formatNumber(totals.totalMessages)} />
          <Stat label="Total reactions" value={formatNumber(totals.totalReactions)} />
          <Stat label="Voice hours" value={totals.totalVoiceHours.toFixed(1)} />
          <Stat label="Roster voice hours" value={totals.totalRosterVoiceHours.toFixed(1)} />
        </StatStrip>
      {/if}
    </div>

    <!-- Daily Activity Chart -->
    {#if dailyChartData}
      <Panel boxed={false} title="Daily Activity">
        <div class="h-[400px]">
            <Chart
              type="line"
              data={dailyChartData}
              width="100%"
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                layout: {
                  padding: {
                    left: 0,
                    right: 30, // Add padding for right y-axis labels
                    top: 0,
                    bottom: 0
                  }
                },
                plugins: {
                  legend: {
                    display: true,
                    position: 'top',
                    labels: {
                      color: 'hsl(var(--foreground))',
                      font: { size: 12 }
                    }
                  },
                  tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                      title: (context: any) => {
                        const dateStr = context[0].label;
                        const date = new Date(dateStr + 'T00:00:00');
                        const dayOfWeek = date.getDay();
                        const dayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayOfWeek];
                        return dateStr + ' (' + dayName + ')';
                      }
                    }
                  }
                },
                scales: {
                  x: {
                    title: {
                      display: true,
                      text: 'Date',
                      color: 'hsl(var(--foreground))',
                      font: { size: 12 }
                    },
                    ticks: {
                      color: (context: any) => {
                        const dateStr = context.chart.data.labels?.[context.index];
                        if (!dateStr) return 'hsl(var(--muted-foreground))';
                        const date = new Date(dateStr + 'T00:00:00');
                        const dayOfWeek = date.getDay();
                        return (dayOfWeek === 0 || dayOfWeek === 6) ? '#ffcc4d' : 'hsl(var(--foreground))';
                      },
                      font: { size: 11 },
                      maxRotation: 45,
                      minRotation: 45
                    },
                    grid: {
                      color: (context: any) => {
                        const dateStr = context.chart.data.labels?.[context.index];
                        if (!dateStr) return 'rgba(255, 255, 255, 0.1)';
                        const date = new Date(dateStr + 'T00:00:00');
                        const dayOfWeek = date.getDay();
                        return (dayOfWeek === 0 || dayOfWeek === 6) ? 'rgba(255, 204, 77, 0.15)' : 'rgba(255, 255, 255, 0.1)';
                      }
                    },
                    // Reduce spacing between x-axis items - make them tighter
                    categoryPercentage: 0.4,
                    barPercentage: 0.6
                  },
                  y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    beginAtZero: true,
                    title: {
                      display: true,
                      text: 'Activity Count',
                      color: 'hsl(var(--foreground))',
                      font: { size: 12 }
                    },
                    ticks: {
                      color: 'hsl(var(--foreground))',
                      font: { size: 11 }
                    },
                    grid: {
                      color: 'rgba(255, 255, 255, 0.1)'
                    }
                  },
                  y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    beginAtZero: true,
                    title: {
                      display: true,
                      text: 'Voice Minutes',
                      color: 'hsl(var(--foreground))',
                      font: { size: 12 }
                    },
                    ticks: {
                      color: 'hsl(var(--foreground))',
                      font: { size: 11 }
                    },
                    grid: {
                      drawOnChartArea: false
                    }
                  }
                }
              }}
              className="daily-activity-chart"
            />
          </div>
      </Panel>
    {/if}

    <!-- Hourly Activity Distribution -->
    {#if hourlyChartData}
      <Panel boxed={false} title="Hourly Activity Distribution">
        <div class="h-[400px]">
            <Chart
              type="bar"
              data={hourlyChartData}
              width="100%"
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                layout: {
                  padding: {
                    left: 0,
                    right: 30, // Add padding for right y-axis labels
                    top: 0,
                    bottom: 0
                  }
                },
                plugins: {
                  legend: {
                    display: true,
                    position: 'top',
                    labels: {
                      color: 'hsl(var(--foreground))',
                      font: { size: 12 }
                    }
                  },
                  tooltip: {
                    mode: 'index',
                    intersect: false
                  }
                },
                scales: {
                  x: {
                    title: {
                      display: true,
                      text: 'Hour of Day',
                      color: 'hsl(var(--foreground))',
                      font: { size: 12 }
                    },
                    ticks: {
                      color: 'hsl(var(--foreground))',
                      font: { size: 11 },
                      maxRotation: 0,
                      minRotation: 0
                    },
                    grid: {
                      color: 'rgba(255, 255, 255, 0.1)'
                    },
                    maxBarThickness: 50,
                    categoryPercentage: 0.4,
                    barPercentage: 0.6
                  },
                  y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    beginAtZero: true,
                    title: {
                      display: true,
                      text: 'Activity Count',
                      color: 'hsl(var(--foreground))',
                      font: { size: 12 }
                    },
                    ticks: {
                      color: 'hsl(var(--foreground))',
                      font: { size: 11 }
                    },
                    grid: {
                      color: 'rgba(255, 255, 255, 0.1)'
                    }
                  },
                  y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    beginAtZero: true,
                    title: {
                      display: true,
                      text: 'Voice Minutes',
                      color: 'hsl(var(--foreground))',
                      font: { size: 12 }
                    },
                    ticks: {
                      color: 'hsl(var(--foreground))',
                      font: { size: 11 }
                    },
                    grid: {
                      drawOnChartArea: false
                    }
                  }
                }
              }}
              className="hourly-activity-chart"
            />
          </div>
      </Panel>
    {/if}

    <!-- 24-Hour Activity Patterns by Type -->
    {@const chartData = hourlyActivityPatterns && hourlyActivityPatterns()}
    {#if chartData}
      <Panel boxed={false} title="24-Hour Activity Patterns by Type">
          <!-- Date Navigation -->
          {#if availableDates().length > 1}
            <div class="mb-4 space-y-3">
              <div class="flex items-center justify-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onclick={selectPreviousDate}
                  disabled={availableDates().indexOf(selectedDate) <= 0}
                >
                  <ChevronLeft class="h-4 w-4" />
                </Button>
                <div class="text-sm text-muted-foreground min-w-[200px] text-center">
                  Showing data for {formatDate(selectedDate)}
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  onclick={selectNextDate}
                  disabled={availableDates().indexOf(selectedDate) >= availableDates().length - 1}
                >
                  <ChevronRight class="h-4 w-4" />
                </Button>
              </div>
              <div class="flex gap-2 overflow-x-auto pb-2 date-scroll-container">
                {#each availableDates() as date (date)}
                  <Button
                    variant={selectedDate === date ? 'default' : 'outline'}
                    size="sm"
                    onclick={() => selectedDate = date}
                    class="flex-shrink-0 whitespace-nowrap"
                  >
                    {formatDate(date)}
                  </Button>
                {/each}
              </div>
            </div>
          {/if}

          <div class="h-[400px]">
            <Chart
              type="line"
              data={chartData}
              width="100%"
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                layout: {
                  padding: {
                    left: 0,
                    right: 30, // Add padding for right y-axis labels
                    top: 0,
                    bottom: 0
                  }
                },
                plugins: {
                  legend: {
                    display: true,
                    position: 'top',
                    labels: {
                      color: 'hsl(var(--foreground))',
                      font: { size: 12 }
                    }
                  },
                  tooltip: {
                    mode: 'index',
                    intersect: false
                  }
                },
                scales: {
                  x: {
                    title: {
                      display: true,
                      text: 'Hour of Day',
                      color: 'hsl(var(--foreground))',
                      font: { size: 12 }
                    },
                    ticks: {
                      color: 'hsl(var(--foreground))',
                      font: { size: 11 },
                      maxRotation: 0,
                      minRotation: 0
                    },
                    grid: {
                      color: 'rgba(255, 255, 255, 0.1)'
                    }
                  },
                  y: {
                    title: {
                      display: true,
                      text: 'Activity Count',
                      color: 'hsl(var(--foreground))',
                      font: { size: 12 }
                    },
                    ticks: {
                      color: 'hsl(var(--foreground))',
                      font: { size: 11 }
                    },
                    beginAtZero: true,
                    grid: {
                      color: 'rgba(255, 255, 255, 0.1)'
                    }
                  }
                },
                interaction: {
                  mode: 'nearest',
                  axis: 'x',
                  intersect: false
                }
              }}
              className="hourly-activity-multiline-chart"
            />
          </div>
      </Panel>
    {/if}

    <!-- Top Activities -->
    {#if data.guildAnalytics.topActivities && data.guildAnalytics.topActivities.length > 0}
      <section class="space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="font-serif text-base font-semibold">Top Activities</h2>
          <Button variant="ghost" size="sm" onclick={() => goto(`/u/${data.serverId}/analytics/activities`)}>
            View All →
          </Button>
        </div>
        <div class="divide-y divide-border border-y border-border">
          {#each data.guildAnalytics.topActivities.slice(0, 5) as activity (activity.activityName)}
            {@const IconComponent = getActivityIcon(activity.activityType)}
            <a
              href="/u/{data.serverId}/analytics/activities?activity={encodeURIComponent(activity.activityName)}"
              class="flex flex-col items-start gap-3 px-1 py-3 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:gap-4"
            >
              <IconComponent class="h-6 w-6 flex-shrink-0 text-primary" />
              <div class="min-w-0 flex-1">
                <div class="truncate font-medium text-foreground">{activity.activityName}</div>
                <Badge variant="outline" class="mt-1 text-xs">{activity.activityType}</Badge>
              </div>
              <div class="flex w-full flex-shrink-0 justify-between gap-4 text-sm tabular-nums sm:w-auto sm:justify-start sm:gap-6">
                <div class="min-w-[60px] text-center">
                  <div class="font-medium text-foreground">{formatNumber(activity.sessionCount)}</div>
                  <div class="text-xs text-muted-foreground">sessions</div>
                </div>
                <div class="min-w-[80px] text-center">
                  <div class="font-medium text-foreground">{formatDuration(activity.totalDurationSeconds)}</div>
                  <div class="text-xs text-muted-foreground">total</div>
                </div>
                <div class="min-w-[60px] text-center">
                  <div class="font-medium text-foreground">{formatNumber(activity.uniqueUsers)}</div>
                  <div class="text-xs text-muted-foreground">users</div>
                </div>
              </div>
            </a>
          {/each}
        </div>
      </section>
    {/if}

    <!-- Advanced Metrics Summary -->
    <Panel boxed={false} title="Advanced Analytics">
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {#if data.guildAnalytics.topChannels && data.guildAnalytics.topChannels.length > 0}
          <Button
            variant="outline"
            class="flex h-auto flex-col items-start gap-2 p-4 hover:bg-muted"
            onclick={() => goto(`/u/${data.serverId}/analytics/channels`)}
          >
            <div class="flex w-full items-center gap-2">
              <Hash class="h-5 w-5 text-primary" />
              <span class="font-medium">Channels</span>
            </div>
            <div class="text-sm tabular-nums text-muted-foreground">
              {data.guildAnalytics.topChannels.length} channels tracked
            </div>
          </Button>
        {/if}

        {#if data.guildAnalytics.activityVolatility}
          <Button
            variant="outline"
            class="flex h-auto flex-col items-start gap-2 p-4 hover:bg-muted"
            onclick={() => goto(`/u/${data.serverId}/analytics/patterns`)}
          >
            <div class="flex w-full items-center gap-2">
              <Activity class="h-5 w-5 text-primary" />
              <span class="font-medium">Activity Patterns</span>
            </div>
            <div class="text-sm tabular-nums text-muted-foreground">
              Stability: {data.guildAnalytics.activityVolatility.stabilityScore.toFixed(1)}/100
            </div>
          </Button>
        {/if}

        {#if data.guildAnalytics.roleStats && Object.keys(data.guildAnalytics.roleStats).length > 0}
          <Button
            variant="outline"
            class="flex h-auto flex-col items-start gap-2 p-4 hover:bg-muted"
            onclick={() => goto(`/u/${data.serverId}/analytics/roles`)}
          >
            <div class="flex w-full items-center gap-2">
              <Shield class="h-5 w-5 text-primary" />
              <span class="font-medium">Roles</span>
            </div>
            <div class="text-sm tabular-nums text-muted-foreground">
              {Object.keys(data.guildAnalytics.roleStats).length} roles tracked
            </div>
          </Button>
        {/if}

        {#if data.guildAnalytics.lifecycleStages && Object.keys(data.guildAnalytics.lifecycleStages).length > 0}
          <Button
            variant="outline"
            class="flex h-auto flex-col items-start gap-2 p-4 hover:bg-muted"
            onclick={() => goto(`/u/${data.serverId}/analytics/lifecycle`)}
          >
            <div class="flex w-full items-center gap-2">
              <TrendingUp class="h-5 w-5 text-primary" />
              <span class="font-medium">Member Lifecycle</span>
            </div>
            <div class="text-sm tabular-nums text-muted-foreground">
              {Object.values(data.guildAnalytics.lifecycleStages).reduce((sum, s) => sum + s.memberCount, 0)} members categorized
            </div>
          </Button>
        {/if}

        {#if data.guildAnalytics.responseTimes}
          <Button
            variant="outline"
            class="flex h-auto flex-col items-start gap-2 p-4 hover:bg-muted"
            onclick={() => goto(`/u/${data.serverId}/analytics/channels`)}
          >
            <div class="flex w-full items-center gap-2">
              <Clock class="h-5 w-5 text-primary" />
              <span class="font-medium">Response Times</span>
            </div>
            <div class="text-sm tabular-nums text-muted-foreground">
              Avg: {data.guildAnalytics.responseTimes.guildAvgResponseTime < 60
                ? `${data.guildAnalytics.responseTimes.guildAvgResponseTime.toFixed(1)}s`
                : `${Math.floor(data.guildAnalytics.responseTimes.guildAvgResponseTime / 60)}m`}
            </div>
          </Button>
        {/if}
      </div>
    </Panel>

    <div class="grid gap-6 xl:grid-cols-2">
      <!-- Top Users Preview -->
      {#if data.topUsers && data.topUsers.length > 0}
        <section class="min-w-0 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="font-serif text-base font-semibold">Top Users</h2>
            <Button variant="ghost" size="sm" onclick={() => goto(`/u/${data.serverId}/analytics/users`)}>
              View All →
            </Button>
          </div>
          <div class="divide-y divide-border border-y border-border">
            {#each data.topUsers as user, index (index)}
              {@const userData = user as any}
              <a
                href="/u/{data.serverId}/members/{userData.userId}?tab=activity"
                class="flex items-center gap-4 px-1 py-3 transition-colors hover:bg-muted/50"
              >
                <div class="min-w-[2rem] text-center font-bold tabular-nums text-primary">#{index + 1}</div>
                <Avatar class="h-10 w-10">
                  {#if userData.member?.avatar_url}
                    <AvatarImage src={userData.member.avatar_url} alt={userData.member.user_name} />
                  {/if}
                  <AvatarFallback class="bg-primary text-primary-foreground">
                    {(userData.member?.user_name || 'U').slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div class="min-w-0 flex-1">
                  <div class="truncate font-medium text-foreground">
                    {userData.member?.user_name || `User ${userData.userId?.slice(-6)}`}
                  </div>
                </div>
                <div class="text-center tabular-nums">
                  <div class="font-medium text-foreground">{userData.engagementScore?.toFixed(2) || '0.00'}</div>
                  <div class="text-xs text-muted-foreground">Score</div>
                </div>
              </a>
            {/each}
          </div>
        </section>
      {/if}

      <!-- Member Join/Leave Events -->
      {#if memberEvents().length > 0}
        <section class="min-w-0 space-y-3">
          <h2 class="font-serif text-base font-semibold">Recent Member Events</h2>
          <div class="max-h-[600px] divide-y divide-border overflow-y-auto border-y border-border">
            {#each memberEvents() as event, index (`${event.type}-${event.userId}-${event.timestamp}-${index}`)}
              <div class="flex items-center gap-3 px-1 py-3">
                {#if event.type === 'join'}
                  <Users class="h-5 w-5 flex-shrink-0 text-success" />
                  <Badge variant="success">Joined</Badge>
                {:else}
                  <Users class="h-5 w-5 flex-shrink-0 text-danger" />
                  <Badge variant="danger">Left</Badge>
                {/if}
                <div class="min-w-0 flex-1">
                  <div class="truncate font-medium text-foreground">{event.userName}</div>
                  <div class="text-xs tabular-nums text-muted-foreground">{formatTimestamp(event.timestamp)}</div>
                </div>
              </div>
            {/each}
          </div>
        </section>
      {/if}
    </div>
  {:else}
    <PageState
      variant="empty"
      title="No analytics data"
      message="No analytics data is available for this server yet."
    />
  {/if}
  </PageBody>

  <!-- Analytics AI chat (floating button on overview) -->
  {#if data.serverId}
    <AnalyticsChatFloating
      serverId={data.serverId}
      aiDisabled={data.aiGloballyDisabled === true}
      aiDisabledReason={data.aiDisabledReason}
    />
  {/if}
</Page>

<style>
  :global(.date-scroll-container) {
    scrollbar-width: thin;
    scrollbar-color: hsl(var(--muted-foreground)) hsl(var(--muted));
  }

  :global(.date-scroll-container::-webkit-scrollbar) {
    height: 8px;
  }

  :global(.date-scroll-container::-webkit-scrollbar-track) {
    background: hsl(var(--muted));
    border-radius: 4px;
  }

  :global(.date-scroll-container::-webkit-scrollbar-thumb) {
    background: hsl(var(--muted-foreground));
    border-radius: 4px;
  }

  :global(.date-scroll-container::-webkit-scrollbar-thumb:hover) {
    background: hsl(var(--foreground));
  }

  :global(.daily-activity-chart),
  :global(.hourly-activity-chart),
  :global(.hourly-activity-multiline-chart) {
    width: 100% !important;
    max-width: 100% !important;
    box-sizing: border-box;
    overflow: hidden;
  }
</style>
