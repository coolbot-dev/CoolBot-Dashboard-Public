<script lang="ts">
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import * as Tabs from '$lib/components/ui/tabs';
  import type { ParsedFeedbackTrace } from '$lib/trace/parseTraceZip';
  import type { TraceEvent } from '$lib/trace/types';
  import {
    AlertTriangle,
    MousePointerClick,
    Navigation,
    Gauge,
    Terminal,
    FileText,
    X
  } from 'lucide-svelte';

  interface Props {
    trace: ParsedFeedbackTrace;
    onClear?: () => void;
  }

  let { trace, onClear }: Props = $props();

  let eventTypeFilter = $state<string>('all');
  let eventSearch = $state('');
  let logSearch = $state('');
  let activeLogTab = $state('ring');

  const events = $derived(trace.clientTrace?.events ?? []);
  const meta = $derived(trace.clientTrace?.meta);

  const filteredEvents = $derived.by(() => {
    const q = eventSearch.trim().toLowerCase();
    return events
      .filter((e) => eventTypeFilter === 'all' || e.type === eventTypeFilter)
      .filter((e) => {
        if (!q) return true;
        return JSON.stringify(e).toLowerCase().includes(q);
      })
      .sort((a, b) => a.ts - b.ts);
  });

  const eventCounts = $derived.by(() => {
    const counts: Record<string, number> = {};
    for (const e of events) {
      counts[e.type] = (counts[e.type] ?? 0) + 1;
    }
    return counts;
  });

  function formatTs(ts: number): string {
    if (!ts) return '—';
    return new Date(ts).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3
    });
  }

  function eventBadgeVariant(type: string): 'default' | 'secondary' | 'destructive' | 'outline' {
    if (type === 'error') return 'destructive';
    if (type === 'console') return 'secondary';
    return 'outline';
  }

  function eventIcon(type: string) {
    switch (type) {
      case 'navigation':
        return Navigation;
      case 'click':
        return MousePointerClick;
      case 'performance':
        return Gauge;
      case 'error':
        return AlertTriangle;
      case 'console':
        return Terminal;
      default:
        return FileText;
    }
  }

  function describeEvent(event: TraceEvent): string {
    switch (event.type) {
      case 'navigation':
        return `${event.from || '(start)'} → ${event.to}`;
      case 'click': {
        const t = event.target;
        const parts = [t.tag, t.id, t.label, t.text, t.href].filter(Boolean);
        return parts.join(' · ') || 'click';
      }
      case 'performance':
        return `${event.route} (${event.duration ?? '?'}ms)`;
      case 'error':
        return event.message;
      case 'console':
        return `[${event.level}] ${event.message}`;
      case 'custom':
        return event.name;
    }
  }

  function filterLogText(text: string): string[] {
    if (!text) return [];
    const q = logSearch.trim().toLowerCase();
    return text
      .split('\n')
      .filter((line) => line.trim().length > 0)
      .filter((line) => !q || line.toLowerCase().includes(q));
  }

  const ringLines = $derived(filterLogText(trace.ringBuffer));
  const botLines = $derived(filterLogText(trace.botLog));
  const apiLines = $derived(filterLogText(trace.apiLog));

  const activeLogLines = $derived(
    activeLogTab === 'bot' ? botLines : activeLogTab === 'api' ? apiLines : ringLines
  );
</script>

<div class="space-y-4">
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div class="min-w-0">
      <h2 class="text-lg font-semibold truncate">{trace.fileName}</h2>
      {#if trace.manifest}
        <p class="text-sm text-muted-foreground mt-1">
          {#if trace.manifest.feedbackId}
            Feedback <code class="text-xs">{trace.manifest.feedbackId}</code>
          {/if}
          {#if trace.manifest.submitterUserId}
            · submitter <code class="text-xs">{trace.manifest.submitterUserId}</code>
          {/if}
          {#if trace.manifest.createdAt}
            · {trace.manifest.createdAt}
          {/if}
        </p>
      {/if}
    </div>
    {#if onClear}
      <Button variant="outline" size="sm" onclick={onClear}>
        <X class="h-4 w-4 mr-1" />
        Clear
      </Button>
    {/if}
  </div>

  {#if meta}
    <Card>
      <CardHeader class="py-3">
        <CardTitle class="text-sm">Session metadata</CardTitle>
      </CardHeader>
      <CardContent class="pt-0 text-sm text-muted-foreground space-y-1">
        <p><span class="text-foreground">URL:</span> {meta.url || '—'}</p>
        <p>
          <span class="text-foreground">Viewport:</span>
          {meta.viewport?.width}×{meta.viewport?.height}
        </p>
        <p>
          <span class="text-foreground">Git:</span>
          {meta.gitRef ?? '—'} ({meta.gitSha?.slice(0, 7) ?? '—'})
        </p>
        <p>
          <span class="text-foreground">Session:</span>
          {formatTs(meta.sessionStartedAt)} – exported {formatTs(meta.exportedAt)}
        </p>
      </CardContent>
    </Card>
  {/if}

  <Tabs.Root value="timeline" class="w-full">
    <Tabs.List class="flex flex-wrap h-auto gap-1">
      <Tabs.Trigger value="timeline">Timeline ({events.length})</Tabs.Trigger>
      <Tabs.Trigger value="server">Server logs</Tabs.Trigger>
      <Tabs.Trigger value="raw">Raw files ({Object.keys(trace.files).length})</Tabs.Trigger>
    </Tabs.List>

    <Tabs.Content value="timeline" class="mt-4 space-y-3">
      <div class="flex flex-wrap gap-2 items-center">
        <Input class="max-w-xs h-8 text-sm" placeholder="Search events…" bind:value={eventSearch} />
        <div class="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant={eventTypeFilter === 'all' ? 'default' : 'outline'}
            onclick={() => (eventTypeFilter = 'all')}
          >
            All ({events.length})
          </Button>
          {#each Object.entries(eventCounts) as [type, count]}
            <Button
              size="sm"
              variant={eventTypeFilter === type ? 'default' : 'outline'}
              onclick={() => (eventTypeFilter = type)}
            >
              {type} ({count})
            </Button>
          {/each}
        </div>
      </div>

      {#if filteredEvents.length === 0}
        <p class="text-sm text-muted-foreground py-8 text-center">No client events match filters.</p>
      {:else}
        <div class="border rounded-md divide-y max-h-[min(70vh,560px)] overflow-y-auto">
          {#each filteredEvents as event (event.ts + event.type + JSON.stringify(event))}
            {@const Icon = eventIcon(event.type)}
            <details class="group px-3 py-2 hover:bg-muted/40">
              <summary class="flex items-center gap-2 cursor-pointer list-none text-sm">
                <Icon class="h-4 w-4 shrink-0 text-muted-foreground" />
                <span class="font-mono text-xs text-muted-foreground w-[100px] shrink-0"
                  >{formatTs(event.ts)}</span
                >
                <Badge variant={eventBadgeVariant(event.type)} class="shrink-0">{event.type}</Badge>
                <span class="truncate min-w-0">{describeEvent(event)}</span>
              </summary>
              <pre
                class="mt-2 mb-1 p-2 rounded bg-muted text-xs overflow-x-auto max-h-48">{JSON.stringify(
                  event,
                  null,
                  2
                )}</pre>
            </details>
          {/each}
        </div>
      {/if}
    </Tabs.Content>

    <Tabs.Content value="server" class="mt-4 space-y-3">
      <Input class="max-w-md h-8 text-sm" placeholder="Filter log lines…" bind:value={logSearch} />
      <div class="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant={activeLogTab === 'ring' ? 'default' : 'outline'}
          onclick={() => (activeLogTab = 'ring')}
        >
          Ring buffer ({ringLines.length})
        </Button>
        <Button
          size="sm"
          variant={activeLogTab === 'bot' ? 'default' : 'outline'}
          onclick={() => (activeLogTab = 'bot')}
        >
          Bot log ({botLines.length})
        </Button>
        <Button
          size="sm"
          variant={activeLogTab === 'api' ? 'default' : 'outline'}
          onclick={() => (activeLogTab = 'api')}
        >
          API log ({apiLines.length})
        </Button>
      </div>
      <div
        class="font-mono text-xs border rounded-md p-3 max-h-[min(70vh,560px)] overflow-auto bg-muted/30 space-y-0.5"
      >
        {#if activeLogLines.length === 0}
          <p class="text-muted-foreground">No log lines.</p>
        {:else}
          {#each activeLogLines as line, i (i + line)}
            <div class="whitespace-pre-wrap break-all leading-relaxed">{line}</div>
          {/each}
        {/if}
      </div>
    </Tabs.Content>

    <Tabs.Content value="raw" class="mt-4">
      <div class="grid gap-3 sm:grid-cols-2">
        {#each Object.entries(trace.files) as [name, content]}
          <Card>
            <CardHeader class="py-3">
              <CardTitle class="text-sm font-mono truncate">{name.split('/').pop()}</CardTitle>
              <CardDescription>{content.length.toLocaleString()} chars</CardDescription>
            </CardHeader>
            <CardContent class="pt-0">
              <pre
                class="text-xs bg-muted p-2 rounded max-h-40 overflow-auto whitespace-pre-wrap break-all">{content.slice(
                  0,
                  4000
                )}{content.length > 4000 ? '\n… (truncated in preview)' : ''}</pre>
            </CardContent>
          </Card>
        {/each}
      </div>
    </Tabs.Content>
  </Tabs.Root>
</div>
