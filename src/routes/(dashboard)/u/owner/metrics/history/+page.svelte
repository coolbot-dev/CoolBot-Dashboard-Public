<script lang="ts">
  import type { PageData } from './$types';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import * as Table from '$lib/components/ui/table';

  const { data } = $props<{ data: PageData }>();

  function formatTimestamp(value: unknown): string {
    if (!value) return '—';
    const date = typeof value === 'number' ? new Date(value) : new Date(String(value));
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString();
  }

  function formatBytes(bytes: unknown): string {
    if (typeof bytes !== 'number') return '—';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function formatNumber(value: unknown): string {
    if (typeof value !== 'number') return '—';
    return value.toLocaleString();
  }

  const snapshots = data.snapshots ?? [];
</script>

<svelte:head>
  <title>Historical Metrics</title>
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

  {#if snapshots.length > 0}
    <Card>
      <CardHeader>
        <CardTitle>Snapshots</CardTitle>
        <CardDescription>System metrics snapshots ({snapshots.length} total)</CardDescription>
      </CardHeader>
      <CardContent>
        <div class="overflow-x-auto">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Timestamp</Table.Head>
                <Table.Head>Memory Used</Table.Head>
                <Table.Head>Memory Total</Table.Head>
                <Table.Head>Threads</Table.Head>
                <Table.Head>GC Collections</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each snapshots.slice(0, 50) as snapshot}
                {@const memory = snapshot.memory as Record<string, unknown> | undefined}
                {@const threads = snapshot.threads as Record<string, unknown> | undefined}
                {@const gc = snapshot.gc as Record<string, unknown> | undefined}
                <Table.Row>
                  <Table.Cell>{formatTimestamp(snapshot.timestamp)}</Table.Cell>
                  <Table.Cell>{formatBytes(memory?.heapUsed)}</Table.Cell>
                  <Table.Cell>{formatBytes(memory?.heapMax)}</Table.Cell>
                  <Table.Cell>{formatNumber(threads?.count)}</Table.Cell>
                  <Table.Cell>
                    {#if gc && typeof gc.collections === 'number'}
                      {formatNumber(gc.collections)}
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
  {:else}
    <Card>
      <CardContent class="pt-6">
        <p class="text-muted-foreground italic">No historical snapshots found for the selected range.</p>
      </CardContent>
    </Card>
  {/if}
</div>
