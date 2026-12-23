<script lang="ts">
  import type { PageData } from './$types';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Badge } from '$lib/components/ui/badge';
  import * as Table from '$lib/components/ui/table';
  import { Button } from '$lib/components/ui/button';
  import Chart from '$lib/components/charts/Chart.svelte';

  const { data } = $props<{ data: PageData }>();

  function formatBytes(bytes: unknown): string {
    if (typeof bytes !== 'number') return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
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
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds.toFixed(0)}s`;
  }


  // Fix memory field mappings - API returns heapUsed, heapCommitted, heapMax
  const memory = $derived.by(() => {
    const mem = data.memory?.memory as Record<string, unknown> | undefined;
    if (!mem) return undefined;
    return {
      usedBytes: mem.heapUsed ?? 0,
      totalBytes: mem.heapMax ?? 0,
      freeBytes: typeof mem.heapMax === 'number' && typeof mem.heapUsed === 'number' 
        ? mem.heapMax - mem.heapUsed 
        : 0,
      committedBytes: mem.heapCommitted ?? 0,
      usagePercent: mem.heapUsagePercent ?? 0
    };
  });
  
  const memoryPools = data.memory?.memoryPools as Record<string, unknown>[] | undefined;
  // Fix memory pool field mappings - API returns used, max, but we need usedBytes, maxBytes
  const mappedMemoryPools = $derived(memoryPools?.map(pool => ({
    name: pool.name ?? '—',
    usedBytes: pool.used ?? 0,
    maxBytes: pool.max ?? 0,
    usagePercent: pool.usagePercent ?? 0
  })) ?? []);
  
  const threads = data.threads?.summary as Record<string, unknown> | undefined;
  // Fix thread field mappings
  const mappedThreads = $derived.by(() => {
    if (!threads) return undefined;
    return {
      totalThreads: threads.live ?? threads.totalThreads ?? 0,
      peakThreads: threads.peak ?? threads.peakThreads ?? 0,
      daemonThreads: threads.daemon ?? threads.daemonThreads ?? 0
    };
  });

  const gc = data.gc?.collectors as Record<string, unknown>[] | undefined;
  const discord = data.discord?.discord as Record<string, unknown> | undefined;
  const history = data.history ?? [];

  // Prepare memory graph data
  const memoryChartData = $derived.by(() => {
    if (!history || history.length === 0) return null;
    
    // Sort by timestamp
    const sorted = [...history].sort((a: any, b: any) => {
      const tsA = typeof a.timestamp === 'number' ? a.timestamp : Date.parse(String(a.timestamp));
      const tsB = typeof b.timestamp === 'number' ? b.timestamp : Date.parse(String(b.timestamp));
      return tsA - tsB;
    });

    const labels = sorted.map((snapshot: any) => {
      const ts = typeof snapshot.timestamp === 'number' ? snapshot.timestamp : Date.parse(String(snapshot.timestamp));
      const date = new Date(ts);
      return date.toLocaleTimeString();
    });

    const usedData = sorted.map((snapshot: any) => {
      const mem = snapshot.memory as Record<string, unknown> | undefined;
      const used = mem?.heapUsed ?? 0;
      return typeof used === 'number' ? used / (1024 * 1024 * 1024) : 0; // Convert to GB
    });

    const maxData = sorted.map((snapshot: any) => {
      const mem = snapshot.memory as Record<string, unknown> | undefined;
      const max = mem?.heapMax ?? 0;
      return typeof max === 'number' ? max / (1024 * 1024 * 1024) : 0; // Convert to GB
    });

    return {
      labels,
      datasets: [
        {
          label: 'Memory Used (GB)',
          data: usedData,
          borderColor: '#f87171',
          backgroundColor: '#f8717120',
          borderWidth: 2,
          fill: true,
          pointRadius: 0,
          pointHoverRadius: 4,
          tension: 0.1
        },
        {
          label: 'Memory Allocated (GB)',
          data: maxData,
          borderColor: '#60a5fa',
          backgroundColor: '#60a5fa20',
          borderWidth: 2,
          fill: false,
          pointRadius: 0,
          pointHoverRadius: 4,
          tension: 0.1,
          borderDash: [5, 5]
        }
      ]
    };
  });
</script>

<svelte:head>
  <title>System Metrics</title>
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

  {#if memory}
    <Card>
      <CardHeader>
        <CardTitle>Memory</CardTitle>
        <CardDescription>JVM memory usage and pools</CardDescription>
      </CardHeader>
      <CardContent>
        {#if memoryChartData}
          <div class="mb-6">
            <Chart
              type="line"
              data={memoryChartData}
              options={{
                responsive: true,
                scales: {
                  y: {
                    beginAtZero: true,
                    title: {
                      display: true,
                      text: 'Memory (GB)',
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
              height="250px"
            />
          </div>
        {/if}
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div>
            <div class="text-sm text-muted-foreground">Used</div>
            <div class="text-2xl font-bold">{formatBytes(memory.usedBytes)}</div>
          </div>
          <div>
            <div class="text-sm text-muted-foreground">Total</div>
            <div class="text-2xl font-bold">{formatBytes(memory.totalBytes)}</div>
          </div>
          <div>
            <div class="text-sm text-muted-foreground">Free</div>
            <div class="text-2xl font-bold">{formatBytes(memory.freeBytes)}</div>
          </div>
        </div>
        {#if memoryPools && memoryPools.length > 0}
          <div class="overflow-x-auto">
            <Table.Root>
              <Table.Header>
                <Table.Row>
                  <Table.Head>Pool</Table.Head>
                  <Table.Head>Used</Table.Head>
                  <Table.Head>Max</Table.Head>
                  <Table.Head>Usage</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {#each mappedMemoryPools as pool}
                  <Table.Row>
                    <Table.Cell>{pool.name}</Table.Cell>
                    <Table.Cell>{formatBytes(pool.usedBytes)}</Table.Cell>
                    <Table.Cell>{formatBytes(pool.maxBytes)}</Table.Cell>
                    <Table.Cell>
                      {typeof pool.usagePercent === 'number'
                        ? pool.usagePercent.toFixed(1) + '%'
                        : '—'}
                    </Table.Cell>
                  </Table.Row>
                {/each}
              </Table.Body>
            </Table.Root>
          </div>
        {/if}
      </CardContent>
    </Card>
  {/if}

  {#if threads}
    <Card>
      <CardHeader>
        <CardTitle>Threads</CardTitle>
        <CardDescription>JVM thread information</CardDescription>
      </CardHeader>
      <CardContent>
        {#if mappedThreads}
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <div class="text-sm text-muted-foreground">Total Threads</div>
              <div class="text-2xl font-bold">{formatNumber(mappedThreads.totalThreads)}</div>
            </div>
            <div>
              <div class="text-sm text-muted-foreground">Peak Threads</div>
              <div class="text-2xl font-bold">{formatNumber(mappedThreads.peakThreads)}</div>
            </div>
            <div>
              <div class="text-sm text-muted-foreground">Daemon Threads</div>
              <div class="text-2xl font-bold">{formatNumber(mappedThreads.daemonThreads)}</div>
            </div>
          </div>
        {/if}
      </CardContent>
    </Card>
  {/if}

  {#if gc && gc.length > 0}
    <Card>
      <CardHeader>
        <CardTitle>Garbage Collection</CardTitle>
        <CardDescription>GC collector statistics</CardDescription>
      </CardHeader>
      <CardContent>
        <div class="overflow-x-auto">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Collector</Table.Head>
                <Table.Head>Collections</Table.Head>
                <Table.Head>Total Time</Table.Head>
                <Table.Head>Avg Time</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each gc as collector}
                <Table.Row>
                  <Table.Cell>{collector.name ?? '—'}</Table.Cell>
                  <Table.Cell>{formatNumber(collector.collectionCount)}</Table.Cell>
                  <Table.Cell>{formatDuration(collector.collectionTimeMs)}</Table.Cell>
                  <Table.Cell>
                    {#if typeof collector.collectionCount === 'number' && collector.collectionCount > 0 && typeof collector.collectionTimeMs === 'number'}
                      {formatDuration(collector.collectionTimeMs / collector.collectionCount)}
                    {:else}
                      —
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

  {#if discord}
    <Card>
      <CardHeader>
        <CardTitle>Discord Metrics</CardTitle>
        <CardDescription>JDA/Discord API statistics</CardDescription>
      </CardHeader>
      <CardContent>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          {#if discord.guilds !== undefined}
            <div>
              <div class="text-sm text-muted-foreground">Guilds</div>
              <div class="text-2xl font-bold">{formatNumber(discord.guilds)}</div>
            </div>
          {/if}
          {#if discord.users !== undefined}
            <div>
              <div class="text-sm text-muted-foreground">Users</div>
              <div class="text-2xl font-bold">{formatNumber(discord.users)}</div>
            </div>
          {/if}
          {#if discord.channels !== undefined}
            <div>
              <div class="text-sm text-muted-foreground">Channels</div>
              <div class="text-2xl font-bold">{formatNumber(discord.channels)}</div>
            </div>
          {/if}
          {#if discord.shards !== undefined}
            <div>
              <div class="text-sm text-muted-foreground">Shards</div>
              <div class="text-2xl font-bold">{formatNumber(discord.shards)}</div>
            </div>
          {/if}
        </div>
      </CardContent>
    </Card>
  {/if}
</div>
