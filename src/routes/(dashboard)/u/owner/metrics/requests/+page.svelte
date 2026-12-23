<script lang="ts">
  import type { PageData } from './$types';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Badge } from '$lib/components/ui/badge';
  import * as Table from '$lib/components/ui/table';

  const { data } = $props<{ data: PageData }>();

  const RANGE_OPTIONS = [
    { value: '1h', label: 'Last hour' },
    { value: '6h', label: 'Last 6 hours' },
    { value: '12h', label: 'Last 12 hours' },
    { value: '24h', label: 'Last 24 hours' },
    { value: '3d', label: 'Last 3 days' },
    { value: '7d', label: 'Last 7 days' },
    { value: 'custom', label: 'Custom range' }
  ] as const;

  const filters = $derived(data.filters);
  const events = $derived(data.events ?? []);
  const aggregates = $derived((data.aggregates as Record<string, unknown>) ?? {});
  const errors = $derived(data.errors ?? []);

  const startTimeInput = $derived(toDatetimeLocal(filters.startTime));
  const endTimeInput = $derived(toDatetimeLocal(filters.endTime));
  const hasCustomRange = $derived(filters.range === 'custom');

  function toDatetimeLocal(value: number | null): string {
    if (!value) return '';
    const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
    if (Number.isNaN(date.getTime())) return '';
    const offsetMs = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
  }

  function formatTimestamp(value: unknown): string {
    if (!value) return '—';
    const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString();
  }

  function formatRelative(value: unknown): string {
    if (!value) return '';
    const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
    if (Number.isNaN(date.getTime())) return '';
    const diffMs = Date.now() - date.getTime();
    if (diffMs < 0) return 'in the future';
    const diffMinutes = Math.floor(diffMs / 60000);
    if (diffMinutes < 1) return 'just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  }

  function formatDuration(value: unknown): string {
    if (value === null || value === undefined) return '—';
    const num = Number(value);
    if (Number.isNaN(num)) return '—';
    if (num < 1) return `${num.toFixed(1)} ms`;
    if (num < 1000) return `${Math.round(num)} ms`;
    const seconds = num / 1000;
    if (seconds < 60) return `${seconds.toFixed(2)} s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds.toFixed(0)}s`;
  }

  function formatBoolean(value: unknown): string {
    return value ? 'Yes' : 'No';
  }

  function getMethodBadgeVariant(method: string): 'default' | 'secondary' | 'destructive' | 'outline' {
    const m = (method ?? 'get').toLowerCase();
    if (m === 'get') return 'default';
    if (m === 'post') return 'secondary';
    if (m === 'delete') return 'destructive';
    return 'outline';
  }

  function buildSummaryCards() {
    const cards: Array<{ label: string; value: string; hint?: string }> = [];
    const requests = aggregates?.requests as Record<string, unknown> | undefined;

    const total = typeof requests?.total === 'number' ? requests.total : data.count ?? events.length;
    cards.push({
      label: 'Requests returned',
      value: Number(total ?? 0).toLocaleString()
    });

    if (requests?.successRate !== undefined) {
      const rate = typeof requests.successRate === 'number'
        ? `${(requests.successRate * 100).toFixed(1)}%`
        : `${(Number(requests.successRate) * 100).toFixed(1)}%`;
      cards.push({
        label: 'Success rate',
        value: rate,
        hint: `${requests.successCount ?? 0} success`
      });
    }

    if (requests?.avgExecutionTimeMs !== undefined) {
      cards.push({
        label: 'Avg latency',
        value: formatDuration(requests.avgExecutionTimeMs)
      });
    }

    if (requests?.maxExecutionTimeMs !== undefined) {
      cards.push({
        label: 'Max latency',
        value: formatDuration(requests.maxExecutionTimeMs)
      });
    }

    return cards;
  }

  const summaryCards = $derived(buildSummaryCards());
</script>

<svelte:head>
  <title>Request Metrics</title>
</svelte:head>

<div class="space-y-6">
  <div class="flex flex-col md:flex-row md:items-start md:justify-end gap-4">
    <div class="flex flex-col items-end gap-1 text-sm text-muted-foreground">
      <span>Rows with an event ID link to the full payload detail view.</span>
      <span class="text-xs">Showing up to {filters.limit.toLocaleString()} events</span>
    </div>
  </div>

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
      <CardTitle>Filters</CardTitle>
      <CardDescription>Configure request filters</CardDescription>
    </CardHeader>
    <CardContent>
      <form method="get" class="space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="space-y-2">
            <Label for="range">Time range</Label>
            <select id="range" name="range" class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
              {#each RANGE_OPTIONS as option}
                <option value={option.value} selected={filters.range === option.value}>{option.label}</option>
              {/each}
            </select>
          </div>

          <div class="space-y-2">
            <Label for="limit">Limit</Label>
            <Input id="limit" name="limit" type="number" min="1" max="1000" value={filters.limit} />
          </div>

          <div class="space-y-2">
            <Label for="endpoint">Endpoint</Label>
            <Input id="endpoint" name="endpoint" type="text" placeholder="/api/v2/..." value={filters.endpoint} />
          </div>

          <div class="space-y-2">
            <Label for="userId">User ID</Label>
            <Input id="userId" name="userId" type="text" placeholder="internal user id" value={filters.userId} />
          </div>

        </div>

        {#if hasCustomRange}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-2">
              <Label for="startTime">Start time</Label>
              <Input id="startTime" name="startTime" type="datetime-local" value={startTimeInput} />
            </div>
            <div class="space-y-2">
              <Label for="endTime">End time</Label>
              <Input id="endTime" name="endTime" type="datetime-local" value={endTimeInput} />
            </div>
          </div>
        {/if}

        <div class="flex gap-2">
          <Button type="submit">Apply filters</Button>
          <Button type="reset" variant="outline" asChild>
            <a href="/u/owner/metrics/requests">Reset</a>
          </Button>
        </div>
      </form>
    </CardContent>
  </Card>

  {#if summaryCards.length > 0}
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {#each summaryCards as card}
        <Card>
          <CardHeader class="pb-2">
            <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide">
              {card.label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div class="text-2xl font-bold">{card.value}</div>
            {#if card.hint}
              <p class="text-xs text-muted-foreground mt-1">{card.hint}</p>
            {/if}
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}

  <Card>
    <CardHeader>
      <div class="flex items-center justify-between">
        <div>
          <CardTitle>Request events ({data.count.toLocaleString?.() ?? data.count ?? events.length})</CardTitle>
          <CardDescription>Click a timestamp for full details.</CardDescription>
        </div>
      </div>
    </CardHeader>
    <CardContent>
      {#if events.length === 0}
        <p class="text-muted-foreground italic py-4">No request events matched the filters.</p>
      {:else}
        <div class="overflow-x-auto">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Timestamp</Table.Head>
                <Table.Head>Method</Table.Head>
                <Table.Head>Endpoint</Table.Head>
                <Table.Head>Status</Table.Head>
                <Table.Head>Latency</Table.Head>
                <Table.Head>Success</Table.Head>
                <Table.Head>User</Table.Head>
                <Table.Head>IP</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each events as request}
                <Table.Row>
                  <Table.Cell>
                    {#if request.eventId}
                      <a href={`/u/owner/metrics/requests/${request.eventId}`} class="hover:underline">
                        <div class="font-medium">{formatTimestamp(request.timestamp)}</div>
                        <div class="text-xs text-muted-foreground">{formatRelative(request.timestamp)}</div>
                      </a>
                    {:else}
                      <div class="font-medium">{formatTimestamp(request.timestamp)}</div>
                      <div class="text-xs text-muted-foreground">{formatRelative(request.timestamp)}</div>
                    {/if}
                  </Table.Cell>
                  <Table.Cell>
                    <Badge variant={getMethodBadgeVariant(request.method ?? 'get')} class="uppercase">
                      {request.method ?? '—'}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell class="font-mono text-sm">
                    {request.normalizedEndpoint ?? request.endpoint ?? '—'}
                  </Table.Cell>
                  <Table.Cell>{request.responseCode ?? request.responseStatus ?? '—'}</Table.Cell>
                  <Table.Cell>{formatDuration(request.executionTimeMs)}</Table.Cell>
                  <Table.Cell>
                    <Badge variant={request.success ? 'default' : 'destructive'}>
                      {formatBoolean(request.success)}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell class="font-mono text-sm">{request.userId ?? '—'}</Table.Cell>
                  <Table.Cell class="font-mono text-sm">{request.ip ?? '—'}</Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </div>
      {/if}
    </CardContent>
  </Card>
</div>

