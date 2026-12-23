<script lang="ts">
  import type { PageData } from './$types';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import * as Table from '$lib/components/ui/table';
  import { Label } from '$lib/components/ui/label';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';

  const { data } = $props<{ data: PageData }>();

  const RANGE_OPTIONS = [
    { value: 'all', label: 'All Time' },
    { value: '1h', label: 'Last hour' },
    { value: '6h', label: 'Last 6 hours' },
    { value: '12h', label: 'Last 12 hours' },
    { value: '24h', label: 'Last 24 hours' },
    { value: '3d', label: 'Last 3 days' },
    { value: '7d', label: 'Last 7 days' },
    { value: 'custom', label: 'Custom range' }
  ] as const;

  const filters = $derived(data.filters ?? { range: '24h', startTime: null, endTime: null });
  const endpointsRaw = $derived(data.endpoints ?? []);
  const errors = $derived(data.errors ?? []);

  function toDatetimeLocal(value: number | null): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const offsetMs = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
  }

  const startTimeInput = $derived(toDatetimeLocal(filters.startTime));
  const endTimeInput = $derived(toDatetimeLocal(filters.endTime));
  const hasCustomRange = $derived(filters.range === 'custom');

  // Sort state
  let sortBy = $state<'endpoint' | 'total' | 'success' | 'error' | 'latency'>('total');
  let sortDirection = $state<'asc' | 'desc'>('desc');

  // Sorted endpoints
  const endpoints = $derived([...endpointsRaw].sort((a, b) => {
    let comparison = 0;
    
    if (sortBy === 'endpoint') {
      comparison = (a.endpoint ?? '').localeCompare(b.endpoint ?? '');
    } else if (sortBy === 'total') {
      comparison = (Number(a.total) || 0) - (Number(b.total) || 0);
    } else if (sortBy === 'success') {
      comparison = (Number(a.successCount) || 0) - (Number(b.successCount) || 0);
    } else if (sortBy === 'error') {
      comparison = (Number(a.errorCount) || 0) - (Number(b.errorCount) || 0);
    } else if (sortBy === 'latency') {
      comparison = (Number(a.avgExecutionTimeMs) || 0) - (Number(b.avgExecutionTimeMs) || 0);
    }

    return sortDirection === 'asc' ? comparison : -comparison;
  }));

  function toggleSort(column: 'endpoint' | 'total' | 'success' | 'error' | 'latency') {
    if (sortBy === column) {
      sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      sortBy = column;
      sortDirection = 'desc';
    }
  }

  function formatDuration(value: unknown): string {
    if (value === null || value === undefined) return '—';
    const num = Number(value);
    if (Number.isNaN(num)) return '—';
    if (num < 1) return `${num.toFixed(1)} ms`;
    if (num < 1000) return `${Math.round(num)} ms`;
    const seconds = num / 1000;
    if (seconds < 60) return `${seconds.toFixed(2)} s`;
    return `${Math.floor(seconds / 60)}m ${(seconds % 60).toFixed(0)}s`;
  }
</script>

<svelte:head>
  <title>Endpoint Statistics</title>
</svelte:head>

<div class="space-y-6">

  <Card>
    <CardHeader>
      <CardTitle>Time range</CardTitle>
      <CardDescription>Choose how far back to aggregate. Default is last 24 hours; use 7d to see more events.</CardDescription>
    </CardHeader>
    <CardContent>
      <form method="get" class="space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div class="space-y-2">
            <Label for="range">Range</Label>
            <select id="range" name="range" class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
              {#each RANGE_OPTIONS as option}
                <option value={option.value} selected={filters.range === option.value}>{option.label}</option>
              {/each}
            </select>
          </div>
          {#if hasCustomRange}
            <div class="space-y-2">
              <Label for="startTime">Start</Label>
              <Input id="startTime" name="startTime" type="datetime-local" value={startTimeInput} />
            </div>
            <div class="space-y-2">
              <Label for="endTime">End</Label>
              <Input id="endTime" name="endTime" type="datetime-local" value={endTimeInput} />
            </div>
          {/if}
          <div>
            <Button type="submit">Apply</Button>
          </div>
        </div>
      </form>
    </CardContent>
  </Card>

  {#if errors.length > 0}
    <Card class="border-destructive">
      <CardHeader>
        <CardTitle class="text-destructive">API Warnings</CardTitle>
      </CardHeader>
      <CardContent>
        <ul class="list-disc list-inside space-y-1">
          {#each errors as err}
            <li class="text-sm text-muted-foreground">{err}</li>
          {/each}
        </ul>
      </CardContent>
    </Card>
  {/if}

  <Card>
    <CardHeader>
      <CardTitle>Top Endpoints ({endpoints.length})</CardTitle>
    </CardHeader>
    <CardContent>
      {#if endpoints.length === 0}
        <p class="text-muted-foreground italic py-4">No endpoint statistics available.</p>
      {:else}
        <div class="overflow-x-auto">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head class="cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('endpoint')}>
                  Endpoint {sortBy === 'endpoint' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
                </Table.Head>
                <Table.Head class="cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('total')}>
                  Total {sortBy === 'total' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
                </Table.Head>
                <Table.Head class="cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('success')}>
                  Success {sortBy === 'success' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
                </Table.Head>
                <Table.Head class="cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('error')}>
                  Error {sortBy === 'error' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
                </Table.Head>
                <Table.Head class="cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('latency')}>
                  Avg Latency {sortBy === 'latency' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
                </Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each endpoints as endpoint}
                <Table.Row>
                  <Table.Cell class="font-mono text-sm">{endpoint.endpoint ?? 'unknown'}</Table.Cell>
                  <Table.Cell>{endpoint.total?.toLocaleString?.() ?? endpoint.total ?? '—'}</Table.Cell>
                  <Table.Cell>{endpoint.successCount?.toLocaleString?.() ?? endpoint.successCount ?? '—'}</Table.Cell>
                  <Table.Cell>{endpoint.errorCount?.toLocaleString?.() ?? endpoint.errorCount ?? '—'}</Table.Cell>
                  <Table.Cell>{formatDuration(endpoint.avgExecutionTimeMs)}</Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </div>
      {/if}
    </CardContent>
  </Card>
</div>

