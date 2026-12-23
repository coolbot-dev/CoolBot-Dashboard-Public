<script lang="ts">
  import Chart from '$lib/components/charts/Chart.svelte';
  import EventsTimeline from '$lib/components/charts/EventsTimeline.svelte';
  import { Page, PageToolbar, PageBody, PageState, Panel, Stat, Callout } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Gamepad2, Tv, Music, Radio, Target, ChevronLeft, ChevronRight } from 'lucide-svelte';
  import { voiceMinutes, accumulateVoiceForScore, type VoiceScoreAcc } from '$lib/analytics/voiceBucketTotals';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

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

  // Available dates for 24-hour chart navigation
  let availableDates = $derived(() => {
    if (!data.userAnalytics?.hourlyBuckets) return [];
    
    const localDates = Object.keys(data.userAnalytics.hourlyBuckets)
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

  // 24-Hour Activity Patterns by Type for selected date
  let hourlyActivityPatterns = $derived(() => {
    if (!data.userAnalytics?.hourlyBuckets || !selectedDate) return null;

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
    Object.entries(data.userAnalytics.hourlyBuckets).forEach(([timestamp, bucketData]: [string, any]) => {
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

  // Username for display - try multiple sources
  let username = $derived(
    data.userProfile?.user_name || 
    data.userProfile?.object_name ||
    data.userAnalytics?.userName || 
    data.userAnalytics?.member?.user_name ||
    data.userAnalytics?.member?.object_name ||
    'User'
  );

  // Calculate total event counts and score breakdown from hourly buckets
  // Filter by retention window to match engagement score calculation
  let eventBreakdown = $derived.by(() => {
    if (!data.userAnalytics?.hourlyBuckets) return null;

    // Get retention window from config (default 30 days)
    const config = data.analyticsConfig;
    const retentionWindowDays = config?.retentionWindowDays ?? 30;
    
    // Calculate cutoff date (UTC)
    const now = new Date();
    const cutoffDate = new Date(now);
    cutoffDate.setUTCDate(cutoffDate.getUTCDate() - retentionWindowDays);
    cutoffDate.setUTCHours(0, 0, 0, 0); // Start of day in UTC

    const totals = {
      basic: 0,
      msg: 0,
      rich: 0,
      reactions: 0,
      voiceActiveMins: 0,
      voiceDeafMins: 0,
      voiceAloneMins: 0,
      rosterActiveMins: 0,
      rosterDeafMins: 0,
      rosterAloneMins: 0
    };

    const vs: VoiceScoreAcc = { va: 0, vd: 0, vl: 0, ra: 0, rd: 0, rl: 0 };

    // Filter hourly buckets by retention window
    Object.entries(data.userAnalytics.hourlyBuckets).forEach(([timestamp, bucket]: [string, any]) => {
      try {
        // Parse timestamp (format: "2024-01-01T12Z" or similar ISO-8601)
        let normalizedTimestamp = timestamp;
        if (/^\d{4}-\d{2}-\d{2}T\d{1,2}Z$/.test(timestamp)) {
          normalizedTimestamp = timestamp.replace(/T(\d{1,2})Z$/, 'T$1:00:00Z');
        }
        
        const bucketDate = new Date(normalizedTimestamp);
        if (isNaN(bucketDate.getTime())) {
          // Skip invalid timestamps
          return;
        }

        // Check if bucket is within retention window
        if (bucketDate < cutoffDate) {
          return; // Skip buckets outside retention window
        }

        // Only count buckets within the retention window
        totals.basic += bucket.basic || 0;
        totals.msg += bucket.msg || 0;
        totals.rich += bucket.rich || 0;
        totals.reactions += bucket.reactions || 0;
        accumulateVoiceForScore(bucket, vs);
      } catch (e) {
        // Skip buckets with parsing errors
        return;
      }
    });

    totals.voiceActiveMins = Math.round(vs.va / 60);
    totals.voiceDeafMins = Math.round(vs.vd / 60);
    totals.voiceAloneMins = Math.round(vs.vl / 60);
    totals.rosterActiveMins = Math.round(vs.ra / 60);
    totals.rosterDeafMins = Math.round(vs.rd / 60);
    totals.rosterAloneMins = Math.round(vs.rl / 60);

    // Point values from analytics config (with fallback to defaults)
    const pointValues = {
      basic: config?.weightBasicMessage ?? 0.2,
      msg: config?.weightMessage ?? 1.0,
      rich: config?.weightRichMessage ?? 2.0,
      reactions: config?.weightReactionAdd ?? 0.3,
      voiceActive: config?.weightVoicePerMinute ?? 0.25,
      voiceDeaf: config?.weightVoiceDeafMutedPerMinute ?? 0,
      voiceAlone: config?.weightVoiceAlonePerMinute ?? 0,
      rosterActive: config?.rosterVoiceMinute ?? 0.75,
      rosterDeaf: config?.rosterVoiceDeafMutedPerMinute ?? 0,
      rosterAlone: config?.rosterVoiceAlonePerMinute ?? 0
    };

    const scores = {
      basic: totals.basic * pointValues.basic,
      msg: totals.msg * pointValues.msg,
      rich: totals.rich * pointValues.rich,
      reactions: totals.reactions * pointValues.reactions,
      voiceActive: (vs.va / 60) * pointValues.voiceActive,
      voiceDeaf: (vs.vd / 60) * pointValues.voiceDeaf,
      voiceAlone: (vs.vl / 60) * pointValues.voiceAlone,
      rosterActive: (vs.ra / 60) * pointValues.rosterActive,
      rosterDeaf: (vs.rd / 60) * pointValues.rosterDeaf,
      rosterAlone: (vs.rl / 60) * pointValues.rosterAlone
    };

    // Use roster bonus points from UserAnalytics object (stored value)
    // This matches the engagement score which includes rosterBonusPoints from the stored value
    const rosterBonusPoints = data.userAnalytics?.rosterBonusPoints ?? 0;

    let totalScore = Object.values(scores).reduce((sum, val) => sum + val, 0);
    // Add roster bonus points (stored value, matches engagement score)
    totalScore += rosterBonusPoints;
    
    const totalEvents = totals.basic + totals.msg + totals.rich + totals.reactions;

    return {
      totals,
      scores,
      pointValues,
      totalScore,
      totalEvents,
      rosterBonusPoints
    };
  });

  interface BreakdownRow {
    label: string;
    dot: string;
    count: number;
    unit: 'events' | 'mins';
    points: number;
    score: number;
  }

  // Dot colors mirror the chart series colors (categorical, not status colors)
  const breakdownRows = $derived.by((): BreakdownRow[] => {
    const b = eventBreakdown;
    if (!b) return [];
    return [
      { label: 'Basic Messages', dot: '#3b82f6', count: b.totals.basic, unit: 'events', points: b.pointValues.basic, score: b.scores.basic },
      { label: 'Messages', dot: '#10b981', count: b.totals.msg, unit: 'events', points: b.pointValues.msg, score: b.scores.msg },
      { label: 'Rich Messages', dot: '#f59e0b', count: b.totals.rich, unit: 'events', points: b.pointValues.rich, score: b.scores.rich },
      { label: 'Reactions', dot: '#ef4444', count: b.totals.reactions, unit: 'events', points: b.pointValues.reactions, score: b.scores.reactions },
      { label: 'Voice (active)', dot: '#06b6d4', count: b.totals.voiceActiveMins, unit: 'mins', points: b.pointValues.voiceActive, score: b.scores.voiceActive },
      { label: 'Voice (muted/deafened)', dot: '#0d9488', count: b.totals.voiceDeafMins, unit: 'mins', points: b.pointValues.voiceDeaf, score: b.scores.voiceDeaf },
      { label: 'Voice (alone)', dot: '#38bdf8', count: b.totals.voiceAloneMins, unit: 'mins', points: b.pointValues.voiceAlone, score: b.scores.voiceAlone },
      { label: 'Roster voice (active)', dot: '#ec4899', count: b.totals.rosterActiveMins, unit: 'mins', points: b.pointValues.rosterActive, score: b.scores.rosterActive },
      { label: 'Roster voice (muted/deafened)', dot: '#be123c', count: b.totals.rosterDeafMins, unit: 'mins', points: b.pointValues.rosterDeaf, score: b.scores.rosterDeaf },
      { label: 'Roster voice (alone)', dot: '#e879f9', count: b.totals.rosterAloneMins, unit: 'mins', points: b.pointValues.rosterAlone, score: b.scores.rosterAlone }
    ];
  });

  const rosterBonus = $derived(
    eventBreakdown?.rosterBonusPoints !== undefined && eventBreakdown.rosterBonusPoints > 0
      ? eventBreakdown.rosterBonusPoints
      : data.userAnalytics?.rosterBonusPoints !== undefined && data.userAnalytics.rosterBonusPoints > 0
        ? data.userAnalytics.rosterBonusPoints
        : null
  );

  // Transform hourly buckets to daily data with proper local timezone conversion
  let dailyChartData = $derived(data.userAnalytics?.hourlyBuckets ? (() => {
    const dailyAggregated: Record<string, {
      activity: number;
      vAct: number; vDeaf: number; vAlone: number;
      rAct: number; rDeaf: number; rAlone: number;
    }> = {};
    
    // Aggregate hourly buckets by local date
    Object.entries(data.userAnalytics.hourlyBuckets).forEach(([timestamp, bucketData]: [string, any]) => {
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
  let hourlyChartData = $derived(data.userAnalytics?.hourlyBuckets ? (() => {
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
    
    Object.entries(data.userAnalytics.hourlyBuckets).forEach(([timestamp, bucketData]: [string, any]) => {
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
</script>

<svelte:head>
  <title>{username} - Analytics - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Button variant="ghost" size="sm" href={`/u/${data.serverId}/analytics/users`}>
      <ChevronLeft class="mr-1 h-4 w-4" />
      Users
    </Button>
    <Avatar class="h-7 w-7">
      {#if data.userProfile?.avatar_url || data.userAnalytics?.member?.avatar_url}
        <AvatarImage src={data.userProfile?.avatar_url || data.userAnalytics?.member?.avatar_url} alt={username} />
      {/if}
      <AvatarFallback class="bg-primary text-xs text-primary-foreground">
        {username.slice(0, 2).toUpperCase()}
      </AvatarFallback>
    </Avatar>
    <span class="font-medium">{username}</span>
    {#if data.userAnalytics?.lastUpdated}
      <span class="text-xs tabular-nums text-muted-foreground">
        Last updated: {formatTimestamp(data.userAnalytics.lastUpdated)}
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

  {#if data.userProfile || data.userAnalytics}
    {#if data.userAnalytics?.joinAttribution}
      <Panel boxed={false} title="Server join">
        <div class="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
          <div>
            <div class="mb-1 text-muted-foreground">Invite</div>
            {#if data.userAnalytics.joinAttribution.inviteCode}
              <div class="font-mono text-[0.8125rem] text-foreground">{data.userAnalytics.joinAttribution.inviteCode}</div>
              {#if data.userAnalytics.joinAttribution.inviteChannelName}
                <div class="mt-1 text-muted-foreground">
                  Channel: #{data.userAnalytics.joinAttribution.inviteChannelName}
                </div>
              {/if}
            {:else}
              <div class="text-foreground">Unknown (vanity link, widget, or discovery)</div>
            {/if}
          </div>
          <div>
            <div class="mb-1 text-muted-foreground">Invited by</div>
            {#if data.userAnalytics.joinAttribution.inviterId}
              <a
                class="font-medium text-primary hover:underline"
                href="/u/{data.serverId}/analytics/users/{data.userAnalytics.joinAttribution.inviterId}"
              >
                {data.userAnalytics.joinAttribution.inviterName || data.userAnalytics.joinAttribution.inviterId}
              </a>
            {:else}
              <div class="text-foreground">Unknown</div>
            {/if}
          </div>
          {#if data.userAnalytics.joinAttribution.timestamp}
            <div class="md:col-span-2">
              <div class="mb-1 text-muted-foreground">Joined at</div>
              <div class="tabular-nums text-foreground">{formatTimestamp(data.userAnalytics.joinAttribution.timestamp)}</div>
            </div>
          {/if}
        </div>
      </Panel>
    {/if}

    <!-- User Engagement Metrics -->
    {#if data.userAnalytics}
      <div class="flex flex-wrap gap-px overflow-hidden border-y border-border bg-border">
        {#if data.userAnalytics.engagementScore !== undefined}
          <div class="min-w-[12rem] flex-1 [&>*]:h-full">
            <Stat label="Engagement score" value={data.userAnalytics.engagementScore.toFixed(2)} />
          </div>
        {/if}
        {#if data.userAnalytics.avgMessagesPerDay !== undefined}
          <div class="min-w-[12rem] flex-1 [&>*]:h-full">
            <Stat label="Messages/day" value={data.userAnalytics.avgMessagesPerDay.toFixed(2)} />
          </div>
        {/if}
        {#if data.userAnalytics.avgVoiceMinutesPerDay !== undefined}
          <div class="min-w-[12rem] flex-1 [&>*]:h-full">
            <Stat label="Voice minutes/day" value={`${data.userAnalytics.avgVoiceMinutesPerDay.toFixed(1)}m`} />
          </div>
        {/if}
        {#if data.userAnalytics.attendedRosters !== undefined && data.userAnalytics.signedUpRosters !== undefined}
          <div class="min-w-[12rem] flex-1 [&>*]:h-full">
            <Stat
              label="Rosters attended"
              value={`${data.userAnalytics.attendedRosters?.length || 0} / ${data.userAnalytics.signedUpRosters?.length || 0}`}
            />
          </div>
        {/if}
      </div>
    {/if}
  {/if}

  {#if data.userAnalytics}
    <!-- Raw Event Counts & Score Breakdown -->
    {#if eventBreakdown}
      <section class="space-y-3">
        <h2 class="font-serif text-base font-semibold">Event Breakdown &amp; Score Calculation</h2>

        <!-- Total Summary -->
        <div class="grid grid-cols-1 gap-px overflow-hidden border-y border-border bg-border md:grid-cols-3">
          <Stat label="Total events" value={formatNumber(eventBreakdown.totalEvents)} />
          <Stat
            label="Total voice minutes"
            value={formatNumber(
              eventBreakdown.totals.voiceActiveMins + eventBreakdown.totals.voiceDeafMins + eventBreakdown.totals.voiceAloneMins
              + eventBreakdown.totals.rosterActiveMins + eventBreakdown.totals.rosterDeafMins + eventBreakdown.totals.rosterAloneMins
            )}
          />
          <Stat label="Calculated score" value={eventBreakdown.totalScore.toFixed(2)} />
        </div>

        <!-- Detailed Breakdown -->
        <h3 class="pt-2 text-sm font-medium text-muted-foreground">Score contribution by event type</h3>
        <div class="divide-y divide-border border-y border-border">
          {#each breakdownRows as row (row.label)}
            <div class="flex items-center justify-between gap-3 py-2.5">
              <div class="flex flex-1 items-center gap-3">
                <div class="h-2 w-2 rounded-full" style="background-color: {row.dot}"></div>
                <span class="text-sm font-medium">{row.label}</span>
              </div>
              <div class="flex items-center gap-4 text-sm tabular-nums">
                <span class="text-muted-foreground">{formatNumber(row.count)} {row.unit}</span>
                <span class="text-muted-foreground">×</span>
                <span class="text-muted-foreground">{row.points} pts</span>
                <span class="text-muted-foreground">=</span>
                <span class="min-w-[60px] text-right font-medium">{row.score.toFixed(1)}</span>
              </div>
            </div>
          {/each}

          <!-- Roster Bonus Points -->
          {#if rosterBonus !== null}
            <div class="flex items-center justify-between gap-3 py-2.5">
              <div class="flex flex-1 items-center gap-3">
                <div class="h-2 w-2 rounded-full bg-warning"></div>
                <span class="text-sm font-medium">Roster Bonus Points</span>
              </div>
              <div class="flex items-center gap-4 text-sm tabular-nums">
                <span class="text-muted-foreground">Bonus from roster attendance</span>
                <span class="text-muted-foreground">=</span>
                <span class="min-w-[60px] text-right font-medium text-warning">+{rosterBonus.toFixed(1)}</span>
              </div>
            </div>
          {/if}

          <!-- Total Row -->
          <div class="flex items-center justify-between py-3">
            <span class="text-base font-semibold">Total Engagement Score</span>
            <span class="font-serif text-2xl tabular-nums text-primary">{data.userAnalytics?.engagementScore?.toFixed(2) || eventBreakdown.totalScore.toFixed(2)}</span>
          </div>
        </div>
      </section>
    {/if}

    <!-- Charts -->
    <!-- Charts -->
    {#if dailyChartData}
      <Panel boxed={false} title="Daily Activity (Last 30 Days)">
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
                    right: 0,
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
                    }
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
                    right: 0,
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
                    categoryPercentage: 0.8,
                    barPercentage: 0.9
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
              options={{
                responsive: true,
                maintainAspectRatio: false,
                layout: {
                  padding: {
                    left: 0,
                    right: 0,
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
                      color: 'hsl(var(--muted-foreground))',
                      font: { size: 12 }
                    },
                    ticks: {
                      color: 'hsl(var(--muted-foreground))',
                      font: { size: 11 }
                    },
                    grid: {
                      color: 'rgba(255, 255, 255, 0.1)'
                    }
                  },
                  y: {
                    title: {
                      display: true,
                      text: 'Activity Count',
                      color: 'hsl(var(--muted-foreground))',
                      font: { size: 12 }
                    },
                    ticks: {
                      color: 'hsl(var(--muted-foreground))',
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
              className="analytics-chart"
            />
          </div>
      </Panel>
    {/if}

    <!-- Activity Sessions -->
    {#if data.userSessions && data.userSessions.length > 0}
      <section class="space-y-3">
        <h2 class="font-serif text-base font-semibold">Recent Activity Sessions</h2>
        <div class="divide-y divide-border border-y border-border">
          {#each data.userSessions.slice(0, 10) as session, index (`${session.activityName}-${session.startTime}-${index}`)}
            {@const IconComponent = getActivityIcon(session.activityType)}
            <div class="flex items-center gap-4 py-3">
              <IconComponent class="h-6 w-6 flex-shrink-0 text-primary" />
              <div class="min-w-0 flex-1">
                <div class="truncate font-medium text-foreground">{session.activityName}</div>
                <Badge variant="outline" class="mt-1 text-xs">{session.activityType}</Badge>
              </div>
              <div class="text-right tabular-nums">
                <div class="font-medium text-foreground">{formatDuration(session.durationSeconds)}</div>
                <div class="text-xs text-muted-foreground">{formatTimestamp(session.startTime)}</div>
              </div>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    <!-- Events Timeline -->
    {#if data.userEvents && Array.isArray(data.userEvents) && data.userEvents.length > 0}
      <section class="space-y-3">
        <h2 class="font-serif text-base font-semibold">Recent Activity</h2>
        <EventsTimeline events={data.userEvents} />
      </section>
    {/if}
  {:else if !data.analyticsError}
    <PageState
      variant="empty"
      title="No analytics data"
      message="This user doesn't have enough activity data to generate analytics yet."
    />
  {/if}
  </PageBody>
</Page>

<style>

  :global(.analytics-chart) {
    height: 400px;
    max-width: 100%;
    overflow-x: hidden;
  }

  /* Custom scrollbar for date selection */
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
  
  :global(.chart-container),
  :global(.chart-container *) {
    width: 100% !important;
    max-width: 100% !important;
    box-sizing: border-box !important;
    overflow-x: clip !important;
  }
  
  :global(canvas) {
    max-width: 100% !important;
    width: 100% !important;
    box-sizing: border-box !important;
    overflow-x: clip !important;
  }
</style>

