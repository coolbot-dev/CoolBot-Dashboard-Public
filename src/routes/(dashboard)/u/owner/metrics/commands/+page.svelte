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

  function formatTimestamp(value: unknown): string {
    if (!value) return '—';
    const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString();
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

  const commands = $derived(aggregates?.commands as Record<string, unknown> | undefined);
  const total = $derived(typeof commands?.total === 'number' ? commands.total : data.count ?? events.length);
</script>

<svelte:head>
  <title>Command Metrics</title>
</svelte:head>

<div class="space-y-6">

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
      <CardTitle>Summary</CardTitle>
    </CardHeader>
    <CardContent>
      <div class="text-2xl font-bold">{total.toLocaleString()} command executions</div>
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle>Command Events ({events.length})</CardTitle>
    </CardHeader>
    <CardContent>
      {#if events.length === 0}
        <p class="text-muted-foreground italic py-4">No command events found.</p>
      {:else}
        <div class="overflow-x-auto">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Timestamp</Table.Head>
                <Table.Head>Command</Table.Head>
                <Table.Head>Guild</Table.Head>
                <Table.Head>User</Table.Head>
                <Table.Head>Latency</Table.Head>
                <Table.Head>Success</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each events as event}
                <Table.Row>
                  <Table.Cell>{formatTimestamp(event.timestamp)}</Table.Cell>
                  <Table.Cell class="font-mono text-sm">{event.fullCommandName ?? event.commandName ?? '—'}</Table.Cell>
                  <Table.Cell class="font-mono text-sm">{event.guildId ?? '—'}</Table.Cell>
                  <Table.Cell class="font-mono text-sm">{event.userId ?? '—'}</Table.Cell>
                  <Table.Cell>{formatDuration(event.executionTimeMs)}</Table.Cell>
                  <Table.Cell>
                    <Badge variant={event.success ? 'default' : 'destructive'}>
                      {event.success ? 'Yes' : 'No'}
                    </Badge>
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </div>
      {/if}
    </CardContent>
  </Card>
</div>


