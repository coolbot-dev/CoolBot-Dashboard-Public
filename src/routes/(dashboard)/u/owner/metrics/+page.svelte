<script lang="ts">
  import type { PageData } from './$types';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import * as Table from '$lib/components/ui/table';
  import * as Accordion from '$lib/components/ui/accordion';

  const { data } = $props<{ data: PageData }>();

  const summary = $derived(data.summary ?? {});
  const aggregates = $derived((summary.aggregates as Record<string, unknown>) ?? {});
  const recentEvents = $derived(summary.recentEvents ?? []);
  const recentRequests = $derived(summary.recentRequests ?? []);
  const recentDatabase = $derived(summary.recentDatabase ?? []);
  const recentCommands = $derived(summary.recentCommands ?? []);
  const endpointStats = $derived(summary.endpointStats ?? []);
  const system = $derived((summary.system as Record<string, unknown>) ?? {});

  const summaryCards = $derived(buildSummaryCards(aggregates, system));

  function formatTimestamp(value: unknown): string {
    if (!value) return '—';
    const date =
      typeof value === 'number'
        ? new Date(value)
        : new Date(String(value));
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString();
  }

  function formatRelative(value: unknown): string {
    if (!value) return '';
    const date =
      typeof value === 'number'
        ? new Date(value)
        : new Date(String(value));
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

  function formatBytes(bytes: unknown): string {
    if (typeof bytes !== 'number') return '—';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function buildSummaryCards(aggregateData: Record<string, unknown>, systemData: Record<string, unknown>) {
    const cards: Array<{ label: string; value: string; hint?: string }> = [];

    const totalEvents =
      typeof aggregateData?.count === 'number' ? aggregateData.count : undefined;
    if (totalEvents !== undefined) {
      cards.push({
        label: 'Events analysed',
        value: totalEvents.toLocaleString()
      });
    }

    const requests = aggregateData?.requests as Record<string, unknown> | undefined;
    if (requests) {
      if (requests.total !== undefined) {
        cards.push({
          label: 'Requests processed',
          value: Number(requests.total ?? 0).toLocaleString()
        });
      }
      if (requests.successRate !== undefined) {
        const rate =
          typeof requests.successRate === 'number'
            ? `${(requests.successRate * 100).toFixed(1)}%`
            : `${(Number(requests.successRate) * 100).toFixed(1)}%`;
        cards.push({
          label: 'Request success rate',
          value: rate,
          hint: `${requests.successCount ?? 0} / ${requests.total ?? 0}`
        });
      }
      if (requests.avgExecutionTimeMs !== undefined) {
        cards.push({
          label: 'Request avg latency',
          value: formatDuration(requests.avgExecutionTimeMs)
        });
      }
    }

    const commands = aggregateData?.commands as Record<string, unknown> | undefined;
    if (commands) {
      if (commands.total !== undefined) {
        cards.push({
          label: 'Command executions',
          value: Number(commands.total ?? 0).toLocaleString()
        });
      }
      if (commands.successRate !== undefined) {
        const successRate =
          typeof commands.successRate === 'number'
            ? `${(commands.successRate * 100).toFixed(1)}%`
            : `${(Number(commands.successRate) * 100).toFixed(1)}%`;
        cards.push({
          label: 'Command success rate',
          value: successRate,
          hint: `${commands.successCount ?? 0} success`
        });
      }
    }

    const database = aggregateData?.database as Record<string, unknown> | undefined;
    if (database) {
      if (database.total !== undefined) {
        cards.push({
          label: 'Database operations',
          value: Number(database.total ?? 0).toLocaleString()
        });
      }
      if (database.avgExecutionTimeMs !== undefined) {
        cards.push({
          label: 'Database avg latency',
          value: formatDuration(database.avgExecutionTimeMs)
        });
      }
    }

    // Add system metrics cards
    const memory = systemData?.memory as Record<string, unknown> | undefined;
    if (memory && typeof memory.usedBytes === 'number' && typeof memory.totalBytes === 'number') {
      const usedGB = memory.usedBytes / (1024 * 1024 * 1024);
      const totalGB = memory.totalBytes / (1024 * 1024 * 1024);
      const percent = (memory.usedBytes / memory.totalBytes) * 100;
      cards.push({
        label: 'Memory usage',
        value: `${usedGB.toFixed(2)} / ${totalGB.toFixed(2)} GB`,
        hint: `${percent.toFixed(1)}%`
      });
    }

    const threads = systemData?.threads as Record<string, unknown> | undefined;
    if (threads && typeof threads.totalThreads === 'number') {
      cards.push({
        label: 'Active threads',
        value: threads.totalThreads.toLocaleString()
      });
    }

    const discord = systemData?.discord as Record<string, unknown> | undefined;
    if (discord && typeof discord.guilds === 'number') {
      cards.push({
        label: 'Discord guilds',
        value: discord.guilds.toLocaleString()
      });
    }

    return cards;
  }
</script>

<svelte:head>
  <title>Metrics Overview</title>
</svelte:head>

<div class="space-y-6">
  <div class="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
    <div class="flex flex-col items-end gap-1 text-sm text-muted-foreground">
      <span>Window ending {formatTimestamp(summary.lastUpdated)}</span>
      {#if summary.lastUpdated}
        <span class="text-xs">({formatRelative(summary.lastUpdated)})</span>
      {/if}
      <Button asChild variant="outline" size="sm" class="mt-2">
        <a href="/u/owner/metrics/requests">View requests</a>
      </Button>
    </div>
  </div>

  {#if summary.errors && summary.errors.length > 0}
    <Card class="border-destructive">
      <CardHeader>
        <CardTitle class="text-destructive">API Warnings</CardTitle>
      </CardHeader>
      <CardContent>
        <ul class="list-disc list-inside space-y-1">
          {#each summary.errors as err}
            <li class="text-sm text-muted-foreground">{err}</li>
          {/each}
        </ul>
      </CardContent>
    </Card>
  {/if}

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
          <CardTitle>Recent Events</CardTitle>
          <CardDescription>Latest recorded metrics, capped at 10 entries.</CardDescription>
        </div>
      </div>
    </CardHeader>
    <CardContent>
      {#if recentEvents.length === 0}
        <p class="text-muted-foreground italic">No events returned for the selected range.</p>
      {:else}
        <div class="overflow-x-auto">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Timestamp</Table.Head>
                <Table.Head>Type</Table.Head>
                <Table.Head>Summary</Table.Head>
                <Table.Head>User</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each recentEvents as event}
                <Table.Row>
                  <Table.Cell>
                    <div class="font-medium">{formatTimestamp(event.timestamp ?? event.createdAt)}</div>
                    <div class="text-xs text-muted-foreground">{formatRelative(event.timestamp ?? event.createdAt)}</div>
                  </Table.Cell>
                  <Table.Cell>
                    <Badge variant="outline">{event.eventType ?? event.type ?? '—'}</Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <div class="font-medium">
                      {event.metadata?.summary ??
                      event.endpoint ??
                      event.commandName ??
                      event.collection ??
                      '—'}
                    </div>
                    {#if event.metadata?.status}
                      <div class="text-xs text-muted-foreground">{event.metadata.status}</div>
                    {/if}
                  </Table.Cell>
                  <Table.Cell class="font-mono text-sm">{event.userId ?? '—'}</Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </div>
      {/if}
    </CardContent>
  </Card>

  <Accordion.Root type="multiple" class="space-y-2">
    <Accordion.Item value="requests">
      <Accordion.Trigger class="flex items-center justify-between w-full">
        <div class="text-left">
          <div class="font-semibold">HTTP Requests</div>
          <div class="text-sm text-muted-foreground">Latest inbound REST calls</div>
        </div>
        <Button asChild variant="ghost" size="sm" onclick={(e) => e.stopPropagation()}>
          <a href="/u/owner/metrics/requests">View all</a>
        </Button>
      </Accordion.Trigger>
      <Accordion.Content>
        {#if recentRequests.length === 0}
          <p class="text-muted-foreground italic py-4">No request metrics recorded.</p>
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
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {#each recentRequests as request}
                  <Table.Row>
                    <Table.Cell>
                      <div class="font-medium">{formatTimestamp(request.timestamp)}</div>
                      <div class="text-xs text-muted-foreground">{formatRelative(request.timestamp)}</div>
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
                  </Table.Row>
                {/each}
              </Table.Body>
            </Table.Root>
          </div>
        {/if}
      </Accordion.Content>
    </Accordion.Item>

    <Accordion.Item value="database">
      <Accordion.Trigger class="flex items-center justify-between w-full">
        <div class="text-left">
          <div class="font-semibold">Database Operations</div>
          <div class="text-sm text-muted-foreground">Reads, writes, and deletes</div>
        </div>
        <Button asChild variant="ghost" size="sm" onclick={(e) => e.stopPropagation()}>
          <a href="/u/owner/metrics/database">View all</a>
        </Button>
      </Accordion.Trigger>
      <Accordion.Content>
        {#if recentDatabase.length === 0}
          <p class="text-muted-foreground italic py-4">No database operations recorded.</p>
        {:else}
          <div class="overflow-x-auto">
            <Table.Root>
              <Table.Header>
                <Table.Row>
                  <Table.Head>Timestamp</Table.Head>
                  <Table.Head>Collection</Table.Head>
                  <Table.Head>Operation</Table.Head>
                  <Table.Head>Docs</Table.Head>
                  <Table.Head>Latency</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {#each recentDatabase as op}
                  <Table.Row>
                    <Table.Cell>
                      <div class="font-medium">{formatTimestamp(op.timestamp)}</div>
                      <div class="text-xs text-muted-foreground">{formatRelative(op.timestamp)}</div>
                    </Table.Cell>
                    <Table.Cell>{op.collection ?? '—'}</Table.Cell>
                    <Table.Cell>{op.operationType ?? '—'}</Table.Cell>
                    <Table.Cell>{op.documentsAffected ?? '—'}</Table.Cell>
                    <Table.Cell>{formatDuration(op.executionTimeMs)}</Table.Cell>
                  </Table.Row>
                {/each}
              </Table.Body>
            </Table.Root>
          </div>
        {/if}
      </Accordion.Content>
    </Accordion.Item>

    <Accordion.Item value="commands">
      <Accordion.Trigger class="flex items-center justify-between w-full">
        <div class="text-left">
          <div class="font-semibold">Commands</div>
          <div class="text-sm text-muted-foreground">Slash command executions</div>
        </div>
        <Button asChild variant="ghost" size="sm" onclick={(e) => e.stopPropagation()}>
          <a href="/u/owner/metrics/commands">View all</a>
        </Button>
      </Accordion.Trigger>
      <Accordion.Content>
        {#if recentCommands.length === 0}
          <p class="text-muted-foreground italic py-4">No command executions recorded.</p>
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
                {#each recentCommands as command}
                  <Table.Row>
                    <Table.Cell>
                      <div class="font-medium">{formatTimestamp(command.timestamp)}</div>
                      <div class="text-xs text-muted-foreground">{formatRelative(command.timestamp)}</div>
                    </Table.Cell>
                    <Table.Cell>
                      <div class="font-medium">{command.fullCommandName ?? command.commandName ?? '—'}</div>
                      {#if command.category}
                        <div class="text-xs text-muted-foreground">{command.category}</div>
                      {/if}
                    </Table.Cell>
                    <Table.Cell class="font-mono text-sm">{command.guildId ?? '—'}</Table.Cell>
                    <Table.Cell class="font-mono text-sm">{command.userId ?? '—'}</Table.Cell>
                    <Table.Cell>{formatDuration(command.executionTimeMs)}</Table.Cell>
                    <Table.Cell>
                      <Badge variant={command.success ? 'default' : 'destructive'}>
                        {formatBoolean(command.success)}
                      </Badge>
                    </Table.Cell>
                  </Table.Row>
                {/each}
              </Table.Body>
            </Table.Root>
          </div>
        {/if}
      </Accordion.Content>
    </Accordion.Item>
  </Accordion.Root>

  <Card>
    <CardHeader>
      <div class="flex items-center justify-between">
        <CardTitle>Top Endpoints</CardTitle>
        <Button asChild variant="ghost" size="sm">
          <a href="/u/owner/metrics/endpoints">Details</a>
        </Button>
      </div>
    </CardHeader>
    <CardContent>
      {#if endpointStats.length === 0}
        <p class="text-muted-foreground italic">No endpoint statistics returned.</p>
      {:else}
        <div class="overflow-x-auto">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Endpoint</Table.Head>
                <Table.Head>Total</Table.Head>
                <Table.Head>Success</Table.Head>
                <Table.Head>Error</Table.Head>
                <Table.Head>Avg Latency</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each endpointStats as endpoint}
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

  <Card>
    <CardHeader>
      <CardTitle>Additional Metrics</CardTitle>
      <CardDescription>Explore system metrics, historical data, and distributions</CardDescription>
    </CardHeader>
    <CardContent>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Button asChild variant="outline" class="h-auto flex-col py-4">
          <a href="/u/owner/metrics/system">
            <div class="font-semibold mb-1">System Metrics</div>
            <div class="text-xs text-muted-foreground">Memory, threads, GC</div>
          </a>
        </Button>
        <Button asChild variant="outline" class="h-auto flex-col py-4">
          <a href="/u/owner/metrics/discord">
            <div class="font-semibold mb-1">Discord Ping</div>
            <div class="text-xs text-muted-foreground">Latency and health</div>
          </a>
        </Button>
        <Button asChild variant="outline" class="h-auto flex-col py-4">
          <a href="/u/owner/metrics/history">
            <div class="font-semibold mb-1">Historical Metrics</div>
            <div class="text-xs text-muted-foreground">Past snapshots</div>
          </a>
        </Button>
        <Button asChild variant="outline" class="h-auto flex-col py-4">
          <a href="/u/owner/metrics/histograms">
            <div class="font-semibold mb-1">Histograms</div>
            <div class="text-xs text-muted-foreground">Distribution metrics</div>
          </a>
        </Button>
      </div>
    </CardContent>
  </Card>
</div>

