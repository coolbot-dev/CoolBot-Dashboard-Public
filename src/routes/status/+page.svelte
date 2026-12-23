<script lang="ts">
  import type { PageData } from './$types';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Badge } from '$lib/components/ui/badge';
  import Chart from '$lib/components/charts/Chart.svelte';
  import { Activity, Users, Server, MemoryStick, Globe, Zap } from 'lucide-svelte';
  import { formatApiVersion } from '$lib/config/buildDisplay';

  const { data } = $props<{ data: PageData }>();

  function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  }

  function formatNumber(value: number | null | undefined): string {
    if (value === null || value === undefined) return '—';
    return value.toLocaleString();
  }

  function formatPing(value: number | null | undefined): string {
    if (value === null || value === undefined || value < 0) return '—';
    return `${value} ms`;
  }

  const status = data.status as any;
  const pingHistory = data.pingHistory as any[] || [];

  // Prepare chart data for ping history
  const pingChartData = $derived.by(() => {
    if (!pingHistory || pingHistory.length === 0) return null;
    
    // Sort by timestamp
    const sorted = [...pingHistory].sort((a: any, b: any) => {
      const tsA = typeof a.timestamp === 'number' ? a.timestamp : Date.parse(String(a.timestamp));
      const tsB = typeof b.timestamp === 'number' ? b.timestamp : Date.parse(String(b.timestamp));
      return tsA - tsB;
    });

    const labels = sorted.map((event: any) => {
      const ts = typeof event.timestamp === 'number' ? event.timestamp : Date.parse(String(event.timestamp));
      const date = new Date(ts);
      return date.toLocaleTimeString();
    });

    const websocketData = sorted.map((event: any) => {
      const ping = typeof event.websocketPingMs === 'number' ? event.websocketPingMs : 
                   typeof event.gatewayPingMs === 'number' ? event.gatewayPingMs : 
                   typeof event.pingMs === 'number' ? event.pingMs : 
                   typeof event.ping === 'number' ? event.ping : 
                   Number(event.websocketPingMs || event.gatewayPingMs || event.pingMs || event.ping) || 0;
      return ping;
    });

    // REST ping data - map null values to null (Chart.js will skip them)
    const restData = sorted.map((event: any) => {
      if (typeof event.restPingMs === 'number') {
        return event.restPingMs;
      }
      if (event.restPingMs !== null && event.restPingMs !== undefined) {
        const num = Number(event.restPingMs);
        return isNaN(num) ? null : num;
      }
      return null; // null values will be skipped by Chart.js
    });

    // Check if we have any non-null REST ping data
    const hasRestData = restData.some((v: any) => v !== null && v !== undefined);

    const datasets: any[] = [
      {
        label: 'WebSocket Ping',
        data: websocketData,
        borderColor: '#3b82f6',
        backgroundColor: '#3b82f620',
        borderWidth: 2,
        fill: true,
        pointRadius: 2,
        pointHoverRadius: 4,
        tension: 0.1
      }
    ];

    // Add REST ping if we have any data (null values will be skipped by Chart.js)
    if (hasRestData) {
      datasets.push({
        label: 'REST API Ping',
        data: restData,
        borderColor: '#10b981',
        backgroundColor: '#10b98120',
        borderWidth: 2,
        fill: true,
        pointRadius: 2,
        pointHoverRadius: 4,
        tension: 0.1,
        spanGaps: false // Don't connect points across null values
      });
    }

    return {
      labels,
      datasets
    };
  });

  const statusColor = $derived(() => {
    if (status?.status === 'online') return 'bg-green-500';
    if (status?.status === 'connecting') return 'bg-yellow-500';
    return 'bg-red-500';
  });

  const discord = status?.discord || {};
  const memory = status?.memory || {};
  const ping = discord?.ping || {};
  
  // Get latest REST ping from history if available (more accurate than status endpoint)
  const latestRestPing = $derived.by(() => {
    if (!pingHistory || pingHistory.length === 0) return ping.rest;
    // Sort by timestamp (newest first)
    const sorted = [...pingHistory].sort((a: any, b: any) => {
      const tsA = typeof a.timestamp === 'number' ? a.timestamp : Date.parse(String(a.timestamp));
      const tsB = typeof b.timestamp === 'number' ? b.timestamp : Date.parse(String(b.timestamp));
      return tsB - tsA; // Descending (newest first)
    });
    // Get the most recent event with REST ping
    for (const event of sorted) {
      if (typeof event.restPingMs === 'number' && event.restPingMs > 0) {
        return event.restPingMs;
      }
    }
    return ping.rest; // Fallback to status endpoint value
  });
</script>

<svelte:head>
  <title>Bot Status</title>
</svelte:head>

<div class="min-h-screen bg-background">
  <div class="container mx-auto px-4 py-8 max-w-7xl">
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-4xl font-bold text-foreground">Bot Status</h1>
          <p class="text-muted-foreground mt-2">Real-time bot status and performance metrics</p>
        </div>
        <div class="flex items-center gap-2">
          <div class={`w-3 h-3 rounded-full ${statusColor()}`}></div>
          <span class="text-sm font-medium capitalize">{status?.status || 'unknown'}</span>
        </div>
      </div>

      <!-- Status Cards -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <!-- Discord Status -->
        <Card>
          <CardHeader class="pb-2">
            <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-2">
              <Activity class="w-4 h-4" />
              Discord Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div class="space-y-1">
              <div class="text-2xl font-bold">
                {discord.connected ? 'Online' : 'Offline'}
              </div>
              <div class="text-sm text-muted-foreground">
                {discord.status || 'Unknown'}
              </div>
            </div>
          </CardContent>
        </Card>

        <!-- Total Users -->
        <Card>
          <CardHeader class="pb-2">
            <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-2">
              <Users class="w-4 h-4" />
              Total Users
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div class="text-2xl font-bold">
              {formatNumber(discord.users)}
            </div>
          </CardContent>
        </Card>

        <!-- Total Guilds -->
        <Card>
          <CardHeader class="pb-2">
            <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-2">
              <Server class="w-4 h-4" />
              Total Guilds
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div class="text-2xl font-bold">
              {formatNumber(discord.guilds)}
            </div>
          </CardContent>
        </Card>

        <!-- Memory Usage -->
        <Card>
          <CardHeader class="pb-2">
            <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-2">
              <MemoryStick class="w-4 h-4" />
              Memory Usage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div class="space-y-1">
              <div class="text-2xl font-bold">
                {formatBytes(memory.used || 0)} / {formatBytes(memory.total || 0)}
              </div>
              <div class="text-sm text-muted-foreground">
                {memory.usedPercent ? `${memory.usedPercent.toFixed(1)}%` : '—'} used
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- Ping Metrics -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader class="pb-2">
            <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-2">
              <Zap class="w-4 h-4" />
              WebSocket Ping
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div class="text-2xl font-bold">
              {formatPing(ping.websocket)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader class="pb-2">
            <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-2">
              <Globe class="w-4 h-4" />
              REST API Ping
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div class="text-2xl font-bold">
              {formatPing(latestRestPing)}
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- Ping Graph -->
      {#if pingChartData}
        <Card>
          <CardHeader>
            <CardTitle>Ping Over Time (Last 24 Hours)</CardTitle>
            <CardDescription>WebSocket and REST API latency measurements</CardDescription>
          </CardHeader>
          <CardContent>
            <Chart
              type="line"
              data={pingChartData}
              options={{
                responsive: true,
                scales: {
                  y: {
                    beginAtZero: false,
                    title: {
                      display: true,
                      text: 'Ping (ms)',
                      color: 'rgba(255, 255, 255, 0.9)'
                    }
                  },
                  x: {
                    title: {
                      display: true,
                      text: 'Time',
                      color: 'rgba(255, 255, 255, 0.9)'
                    }
                  }
                },
                plugins: {
                  legend: {
                    display: true,
                    position: 'top',
                    labels: {
                      color: 'rgba(255, 255, 255, 0.9)'
                    }
                  }
                }
              }}
              height="300px"
            />
          </CardContent>
        </Card>
      {/if}

      <!-- Additional Info -->
      <Card>
        <CardHeader>
          <CardTitle>System Information</CardTitle>
        </CardHeader>
        <CardContent>
          <div class="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <div class="text-muted-foreground">Version</div>
              <div class="font-medium">{formatApiVersion(status?.version, status?.versionDisplay, data.site?.buildLabel)}</div>
            </div>
            <div>
              <div class="text-muted-foreground">Last Updated</div>
              <div class="font-medium">
                {status?.timestamp ? new Date(status.timestamp).toLocaleString() : '—'}
              </div>
            </div>
            <div>
              <div class="text-muted-foreground">Max Memory</div>
              <div class="font-medium">{formatBytes(memory.max || 0)}</div>
            </div>
            <div>
              <div class="text-muted-foreground">Memory Usage</div>
              <div class="font-medium">
                {memory.maxPercent ? `${memory.maxPercent.toFixed(1)}%` : '—'} of max
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</div>
