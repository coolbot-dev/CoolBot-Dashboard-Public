<script lang="ts">
  import type { PageData } from './$types';
  import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';
  import * as Table from '$lib/components/ui/table';

  const { data } = $props<{ data: PageData }>();

  type SortKey = 'metric' | 'count' | 'p50' | 'p95' | 'p99' | 'mean' | 'min' | 'max';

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

  function getDisplayName(histogram: Record<string, unknown>): string {
    const metricName = String(histogram.metricName ?? histogram.name ?? '');
    const tags = histogram.tags as Record<string, string> | undefined;
    const tagParts: string[] = [];
    if (tags) {
      if (metricName === 'api.latency' && tags.endpoint) tagParts.push(tags.endpoint);
      if (metricName === 'command.latency' && tags.command) {
        tagParts.push(tags.command);
        if (tags.category) tagParts.push(`(${tags.category})`);
      }
      if (metricName === 'db.latency') {
        if (tags.operation) tagParts.push(tags.operation);
        if (tags.collection) tagParts.push(tags.collection);
      }
      if (metricName.startsWith('discord.ping') && tags.shard) tagParts.push(`Shard ${tags.shard}`);
    }
    if (tagParts.length > 0) return `${metricName} — ${tagParts.join(' ')}`;
    return metricName;
  }

  function getTagsSummary(histogram: Record<string, unknown>): string {
    const tags = histogram.tags as Record<string, string> | undefined;
    if (!tags || Object.keys(tags).length === 0) return '—';
    return Object.entries(tags)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ');
  }

  function getPercentile(histogram: Record<string, unknown>, key: 'p50' | 'p95' | 'p99'): number | undefined {
    const percentiles = histogram.percentiles as Record<string, unknown> | undefined;
    if (!percentiles) return undefined;
    const k = key === 'p50' ? key : key;
    let v = percentiles[k];
    if (v === undefined && key === 'p50') v = percentiles['50'];
    if (v === undefined && key === 'p95') v = percentiles['95'];
    if (v === undefined && key === 'p99') v = percentiles['99'];
    if (typeof v === 'number' && !Number.isNaN(v)) return v;
    return undefined;
  }

  const histograms = data.histograms ?? [];

  // Group histograms by category and build row data
  const groupedRows = $derived.by(() => {
    const groups: Record<string, { metric: string; tags: string; count: number; p50?: number; p95?: number; p99?: number; mean?: number; min?: number; max?: number; raw: Record<string, unknown> }[]> = {
      Command: [],
      API: [],
      Discord: [],
      Database: [],
      Other: []
    };

    for (const histogram of histograms) {
      const name = String(histogram.metricName ?? histogram.name ?? '');
      let category: keyof typeof groups = 'Other';
      if (name.startsWith('command.')) category = 'Command';
      else if (name.startsWith('api.')) category = 'API';
      else if (name.startsWith('discord.')) category = 'Discord';
      else if (name.startsWith('database.') || name.startsWith('db.')) category = 'Database';

      const count = typeof histogram.count === 'number' ? histogram.count : 0;
      const mean = typeof histogram.mean === 'number' ? histogram.mean : undefined;
      const min = typeof histogram.min === 'number' ? histogram.min : undefined;
      const max = typeof histogram.max === 'number' ? histogram.max : undefined;

      groups[category].push({
        metric: getDisplayName(histogram),
        tags: getTagsSummary(histogram),
        count,
        p50: getPercentile(histogram, 'p50'),
        p95: getPercentile(histogram, 'p95'),
        p99: getPercentile(histogram, 'p99'),
        mean,
        min,
        max,
        raw: histogram
      });
    }

    return Object.fromEntries(
      Object.entries(groups).filter(([, rows]) => rows.length > 0)
    );
  });

  // Sort state per category (so each table can be sorted independently)
  let sortState = $state<Record<string, { column: SortKey; direction: 'asc' | 'desc' }>>({});

  function getSortForCategory(category: string): { column: SortKey; direction: 'asc' | 'desc' } {
    return sortState[category] ?? { column: 'p99', direction: 'desc' };
  }

  function toggleSort(category: string, column: SortKey) {
    const current = getSortForCategory(category);
    if (current.column === column) {
      sortState = { ...sortState, [category]: { column, direction: current.direction === 'asc' ? 'desc' : 'asc' } };
    } else {
      sortState = { ...sortState, [category]: { column, direction: column === 'metric' ? 'asc' : 'desc' } };
    }
  }

  function getSortValue(row: { metric: string; count: number; p50?: number; p95?: number; p99?: number; mean?: number; min?: number; max?: number }, column: SortKey): string | number {
    switch (column) {
      case 'metric':
        return row.metric.toLowerCase();
      case 'count':
        return row.count;
      case 'p50':
        return row.p50 ?? -1;
      case 'p95':
        return row.p95 ?? -1;
      case 'p99':
        return row.p99 ?? -1;
      case 'mean':
        return row.mean ?? -1;
      case 'min':
        return row.min ?? -1;
      case 'max':
        return row.max ?? -1;
      default:
        return '';
    }
  }

  function sortedRowsForCategory(category: string) {
    const rows = groupedRows[category] ?? [];
    const { column, direction } = getSortForCategory(category);
    return [...rows].sort((a, b) => {
      const va = getSortValue(a, column);
      const vb = getSortValue(b, column);
      let cmp = 0;
      if (typeof va === 'string' && typeof vb === 'string') {
        cmp = va.localeCompare(vb);
      } else {
        cmp = (Number(va) ?? -1) - (Number(vb) ?? -1);
      }
      return direction === 'asc' ? cmp : -cmp;
    });
  }

  const sortableColumns: { key: SortKey; label: string; alignRight?: boolean }[] = [
    { key: 'metric', label: 'Metric' },
    { key: 'count', label: 'Samples', alignRight: true },
    { key: 'p50', label: 'P50', alignRight: true },
    { key: 'p95', label: 'P95', alignRight: true },
    { key: 'p99', label: 'P99', alignRight: true },
    { key: 'mean', label: 'Mean', alignRight: true },
    { key: 'min', label: 'Min', alignRight: true },
    { key: 'max', label: 'Max', alignRight: true }
  ];
</script>

<svelte:head>
  <title>Histograms</title>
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

  {#if histograms.length > 0}
    <div class="space-y-8">
      {#each Object.entries(groupedRows) as [category, rows]}
        {@const sorted = sortedRowsForCategory(category)}
        {@const sort = getSortForCategory(category)}
        <div class="space-y-4">
          <h2 class="text-2xl font-semibold text-foreground">{category} Metrics</h2>
          <Card>
            <CardContent class="p-0">
              <div class="overflow-x-auto">
                <Table.Root>
                  <Table.Header>
                    <Table.Row>
                      {#each sortableColumns as col}
                        <Table.Head
                          class="cursor-pointer hover:bg-muted/50 whitespace-nowrap {col.alignRight ? 'text-right' : ''}"
                          onclick={() => toggleSort(category, col.key)}
                        >
                          {col.label}
                          {#if sort.column === col.key}
                            {sort.direction === 'asc' ? ' ↑' : ' ↓'}
                          {/if}
                        </Table.Head>
                      {/each}
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {#each sorted as row}
                      <Table.Row>
                        <Table.Cell class="font-mono text-sm max-w-[280px] truncate" title={row.metric}>{row.metric}</Table.Cell>
                        <Table.Cell class="text-right">{formatNumber(row.count)}</Table.Cell>
                        <Table.Cell class="text-right">{row.p50 !== undefined ? formatDuration(row.p50) : '—'}</Table.Cell>
                        <Table.Cell class="text-right">{row.p95 !== undefined ? formatDuration(row.p95) : '—'}</Table.Cell>
                        <Table.Cell class="text-right">{row.p99 !== undefined ? formatDuration(row.p99) : '—'}</Table.Cell>
                        <Table.Cell class="text-right">{row.mean !== undefined ? formatDuration(row.mean) : '—'}</Table.Cell>
                        <Table.Cell class="text-right">{row.min !== undefined ? formatDuration(row.min) : '—'}</Table.Cell>
                        <Table.Cell class="text-right">{row.max !== undefined ? formatDuration(row.max) : '—'}</Table.Cell>
                      </Table.Row>
                    {/each}
                  </Table.Body>
                </Table.Root>
              </div>
            </CardContent>
          </Card>
        </div>
      {/each}
    </div>
  {:else}
    <Card>
      <CardContent class="pt-6">
        <p class="text-muted-foreground italic">No histograms available.</p>
      </CardContent>
    </Card>
  {/if}
</div>
