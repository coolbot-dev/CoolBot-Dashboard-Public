<script lang="ts">
  import type { PageData } from './$types';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';

  const { data } = $props<{ data: PageData }>();

  const event = $derived(data.event ?? {});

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
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds.toFixed(0)}s`;
  }
</script>

<svelte:head>
  <title>Request {event.eventId ?? ''}</title>
</svelte:head>

<div class="space-y-6">
  <div class="flex justify-end">
    <Button variant="outline" asChild>
      <a href="/u/owner/metrics/requests">Back to requests</a>
    </Button>
  </div>

  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
    <Card>
      <CardHeader class="pb-2">
        <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide">Endpoint</CardTitle>
      </CardHeader>
      <CardContent>
        <p class="font-mono text-sm break-all">{event.normalizedEndpoint ?? event.endpoint ?? '—'}</p>
      </CardContent>
    </Card>
    <Card>
      <CardHeader class="pb-2">
        <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide">Method</CardTitle>
      </CardHeader>
      <CardContent>
        <p class="font-bold">{event.method ?? '—'}</p>
      </CardContent>
    </Card>
    <Card>
      <CardHeader class="pb-2">
        <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide">Status</CardTitle>
      </CardHeader>
      <CardContent>
        <p class="font-bold">{event.responseCode ?? event.responseStatus ?? '—'}</p>
      </CardContent>
    </Card>
    <Card>
      <CardHeader class="pb-2">
        <CardTitle class="text-sm font-medium text-muted-foreground uppercase tracking-wide">Latency</CardTitle>
      </CardHeader>
      <CardContent>
        <p class="font-bold">{formatDuration(event.executionTimeMs)}</p>
      </CardContent>
    </Card>
  </div>

  <Card>
    <CardHeader>
      <CardTitle>Core Fields</CardTitle>
    </CardHeader>
    <CardContent>
      <dl class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <dt class="text-sm font-medium text-muted-foreground">Event ID</dt>
          <dd class="mt-1 font-mono text-sm">{event.eventId ?? '—'}</dd>
        </div>
        <div>
          <dt class="text-sm font-medium text-muted-foreground">User</dt>
          <dd class="mt-1 font-mono text-sm">{event.userId ?? '—'}</dd>
        </div>
        <div>
          <dt class="text-sm font-medium text-muted-foreground">Guild</dt>
          <dd class="mt-1 font-mono text-sm">{event.guildId ?? '—'}</dd>
        </div>
        <div>
          <dt class="text-sm font-medium text-muted-foreground">IP</dt>
          <dd class="mt-1 font-mono text-sm">{event.ip ?? '—'}</dd>
        </div>
        <div>
          <dt class="text-sm font-medium text-muted-foreground">User Agent</dt>
          <dd class="mt-1 text-sm break-all">{event.userAgent ?? '—'}</dd>
        </div>
        <div>
          <dt class="text-sm font-medium text-muted-foreground">Success</dt>
          <dd class="mt-1 text-sm">{event.success ? 'Yes' : 'No'}</dd>
        </div>
      </dl>
    </CardContent>
  </Card>

  {#if event.queryParams}
    <Card>
      <CardHeader>
        <CardTitle>Query Parameters</CardTitle>
      </CardHeader>
      <CardContent>
        <pre class="bg-muted p-4 rounded-lg overflow-auto text-sm font-mono">{JSON.stringify(event.queryParams, null, 2)}</pre>
      </CardContent>
    </Card>
  {/if}

  {#if event.requestBody}
    <Card>
      <CardHeader>
        <CardTitle>Request Body</CardTitle>
      </CardHeader>
      <CardContent>
        <pre class="bg-muted p-4 rounded-lg overflow-auto text-sm font-mono">{typeof event.requestBody === 'string'
          ? event.requestBody
          : JSON.stringify(event.requestBody, null, 2)}</pre>
      </CardContent>
    </Card>
  {/if}

  {#if event.responseBody}
    <Card>
      <CardHeader>
        <CardTitle>Response Body</CardTitle>
      </CardHeader>
      <CardContent>
        <pre class="bg-muted p-4 rounded-lg overflow-auto text-sm font-mono max-h-96">{typeof event.responseBody === 'string'
          ? event.responseBody
          : JSON.stringify(event.responseBody, null, 2)}</pre>
      </CardContent>
    </Card>
  {/if}
</div>


