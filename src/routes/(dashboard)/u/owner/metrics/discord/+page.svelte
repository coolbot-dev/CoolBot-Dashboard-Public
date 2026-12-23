<script lang="ts">
  import type { PageData } from './$types';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Badge } from '$lib/components/ui/badge';
  import * as Table from '$lib/components/ui/table';
  import { Button } from '$lib/components/ui/button';
  import Chart from '$lib/components/charts/Chart.svelte';

  const { data } = $props<{ data: PageData }>();

  function formatTimestamp(value: unknown): string {
    if (!value) return '—';
    const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString();
  }

  function formatNumber(value: unknown): string {
    if (typeof value !== 'number') return '—';
    return value.toLocaleString();
  }

  function formatDuration(value: unknown): string {
    if (value === null || value === undefined) return '—';
    const num = Number(value);
    if (Number.isNaN(num)) return '—';
    if (num < 1000) return `${num.toFixed(0)} ms`;
    const seconds = num / 1000;
    if (seconds < 60) return `${seconds.toFixed(2)} s`;
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ${(seconds % 60).toFixed(0)}s`;
  }

  const stats = data.stats as Record<string, unknown> | undefined;
  const incidents = data.incidents as Record<string, unknown> | undefined;
  const histogram = data.histogram as Record<string, unknown> | undefined;
  const history = data.history ?? [];

  // Prepare chart data for Discord ping history
  const pingChartData = $derived.by(() => {
    if (!history || history.length === 0) return null;
    
    // Sort by timestamp (newest first, then reverse for chart)
    const sorted = [...history].sort((a: any, b: any) => {
      const tsA = typeof a.timestamp === 'number' ? a.timestamp : Date.parse(String(a.timestamp));
      const tsB = typeof b.timestamp === 'number' ? b.timestamp : Date.parse(String(b.timestamp));
      return tsA - tsB;
    });

    const labels = sorted.map((event: any) => {
      const ts = typeof event.timestamp === 'number' ? event.timestamp : Date.parse(String(event.timestamp));
      const date = new Date(ts);
      return date.toLocaleTimeString();
    });

    const pingData = sorted.map((event: any) => {
      // API returns pingMs, not ping
      const ping = typeof event.pingMs === 'number' ? event.pingMs : 
                   typeof event.ping === 'number' ? event.ping : 
                   Number(event.pingMs || event.ping) || 0;
      return ping;
    });

    return {
      labels,
      datasets: [
        {
          label: 'Discord Ping (ms)',
          data: pingData,
          borderColor: '#facc15',
          backgroundColor: '#facc1520',
          borderWidth: 2,
          fill: true,
          pointRadius: 2,
          pointHoverRadius: 4,
          tension: 0.1
        }
      ]
    };
  });
</script>

<svelte:head>
  <title>Discord Ping Metrics</title>
</svelte:head>

<div class="space-y-6">

  {#if data.errors && data.errors.length > 0}
    <Card class="border-destructive">
      <CardHeader>
        <CardTitle class="text-destructive">API Warnings</CardTitle>
      </CardHeader>
      <CardContent>
        <ul class="list-disc list-inside space-y-1">
          {#each data.errors as err}
            <li class="text-sm text-muted-foreground">{err}</li>
          {/each}
        </ul>
      </CardContent>
    </Card>
  {/if}

  {#if stats}
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {#if stats.avgPing !== undefined}
        <Card>
          <CardHeader class="pb-2">
            <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide">
              Average Ping
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div class="text-2xl font-bold">{formatDuration(stats.avgPing)}</div>
          </CardContent>
        </Card>
      {/if}
      {#if stats.minPing !== undefined}
        <Card>
          <CardHeader class="pb-2">
            <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide">
              Min Ping
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div class="text-2xl font-bold">{formatDuration(stats.minPing)}</div>
          </CardContent>
        </Card>
      {/if}
      {#if stats.maxPing !== undefined}
        <Card>
          <CardHeader class="pb-2">
            <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide">
              Max Ping
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div class="text-2xl font-bold">{formatDuration(stats.maxPing)}</div>
          </CardContent>
        </Card>
      {/if}
      {#if stats.totalEvents !== undefined}
        <Card>
          <CardHeader class="pb-2">
            <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide">
              Total Events
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div class="text-2xl font-bold">{formatNumber(stats.totalEvents)}</div>
          </CardContent>
        </Card>
      {/if}
    </div>
  {/if}

  {#if pingChartData}
    <Card>
      <CardHeader>
        <CardTitle>Discord Ping Over Time</CardTitle>
        <CardDescription>Gateway latency measurements over the selected time range</CardDescription>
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
            }
          }}
          height="300px"
        />
      </CardContent>
    </Card>
  {/if}

  {#if histogram}
    <Card>
      <CardHeader>
        <CardTitle>Ping Histogram</CardTitle>
        <CardDescription>Percentile distribution of Discord ping</CardDescription>
      </CardHeader>
      <CardContent>
        {#if histogram.percentiles}
          <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
            {#each Object.entries(histogram.percentiles as Record<string, unknown>) as [percentile, value]}
              <div>
                <div class="text-sm text-muted-foreground">
                  P{percentile.startsWith('p') ? percentile.slice(1) : percentile}
                </div>
                <div class="text-lg font-bold">{formatDuration(value)}</div>
              </div>
            {/each}
          </div>
        {/if}
        {#if histogram.count !== undefined}
          <div class="mt-4 text-sm text-muted-foreground">
            Sample size: {formatNumber(histogram.count)}
          </div>
        {/if}
      </CardContent>
    </Card>
  {/if}

  {#if incidents}
    <Card>
      <CardHeader>
        <CardTitle>High Latency Incidents</CardTitle>
        <CardDescription>
          {#if incidents.status}
            {incidents.status as string}
          {:else}
            Incidents where Discord ping exceeded normal thresholds
          {/if}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {#if incidents.totalIncidents !== undefined && typeof incidents.totalIncidents === 'number' && incidents.totalIncidents > 0}
          <div class="mb-4 grid grid-cols-3 gap-4">
            <div>
              <div class="text-sm text-muted-foreground">Critical</div>
              <div class="text-xl font-bold text-destructive">
                {formatNumber(incidents.criticalCount)}
              </div>
            </div>
            <div>
              <div class="text-sm text-muted-foreground">Very High</div>
              <div class="text-xl font-bold text-orange-500">
                {formatNumber(incidents.veryHighCount)}
              </div>
            </div>
            <div>
              <div class="text-sm text-muted-foreground">High</div>
              <div class="text-xl font-bold text-yellow-500">
                {formatNumber(incidents.highCount)}
              </div>
            </div>
          </div>
        {:else}
          <p class="text-muted-foreground italic">No high latency incidents detected in the selected range.</p>
        {/if}
      </CardContent>
    </Card>
  {/if}

  {#if history && history.length > 0}
    <Card>
      <CardHeader>
        <CardTitle>Recent Ping History</CardTitle>
        <CardDescription>Latest Discord ping measurements</CardDescription>
      </CardHeader>
      <CardContent>
        <div class="overflow-x-auto">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Timestamp</Table.Head>
                <Table.Head>Shard</Table.Head>
                <Table.Head>Ping</Table.Head>
                <Table.Head>Status</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each history.slice(0, 20) as event}
                <Table.Row>
                  <Table.Cell>{formatTimestamp(event.timestamp)}</Table.Cell>
                  <Table.Cell>{event.shardId ?? '—'}</Table.Cell>
                  <Table.Cell>{formatDuration(event.pingMs ?? event.ping ?? 0)}</Table.Cell>
                  <Table.Cell>
                    {#if event.isCriticalLatency}
                      <Badge variant="destructive">Critical</Badge>
                    {:else if event.isVeryHighLatency}
                      <Badge variant="outline" class="bg-orange-500/20">Very High</Badge>
                    {:else if event.isHighLatency}
                      <Badge variant="outline" class="bg-yellow-500/20">High</Badge>
                    {:else}
                      <Badge variant="default">Normal</Badge>
                    {/if}
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </div>
      </CardContent>
    </Card>
  {/if}
</div>
