<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { get } from 'svelte/store';
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Input } from '$lib/components/ui/input';
  import { getExistingWSClient, getWSClient } from '$lib/client/wsClient';
  import { liveLogStore } from '$lib/stores/liveLogStore';
  import { wsStore } from '$lib/stores/wsStore';
  import type { LiveLogEntry } from '$lib/stores/liveLogStore';
  import { highlightLogText } from '$lib/utils/liveLogHighlight';
  import { DashboardPageActions, DashboardPageContent } from '$lib/components/dashboard';

  const LEVELS = ['FATAL', 'ERROR', 'WARN', 'INFO', 'API', 'DEBUG', 'TRACE'] as const;
  const ALL_LEVELS = [...LEVELS];

  interface Props {
    data: { apiBaseUrl?: string };
  }

  let { data }: Props = $props();

  const apiBaseUrl = $derived(data?.apiBaseUrl || (typeof window !== 'undefined' && (window as any).__COOLBOT_API_BASE_URL__) || 'http://localhost:8080');
  let logContainer: HTMLDivElement;
  let autoScroll = $state(true);
  let unsubWs: (() => void) | null = null;
  /** Selected level names (default: all). Only filter when length < ALL_LEVELS.length */
  let selectedLevels = $state<string[]>(ALL_LEVELS);
  let threadFilter = $state('');
  let searchHighlight = $state('');

  function trySubscribeLog() {
    const client = getExistingWSClient();
    if (client?.getState() === 'connected') {
      client.subscribeLog();
    } else {
      const c = getWSClient(apiBaseUrl);
      if (c.getState() === 'connected') c.subscribeLog();
    }
  }

  onMount(() => {
    // Ensure WS client exists so root layout can connect (e.g. when opening/refreshing directly on this page)
    getWSClient(apiBaseUrl);
    trySubscribeLog();
    // Only (re)subscribe to log when we become connected and are not already subscribed — avoids spamming "Live-log subscribe"
    unsubWs = wsStore.subscribe((s) => {
      if (s.state !== 'connected') return;
      const client = getExistingWSClient();
      if (client?.isLogStreamEnabled()) return;
      trySubscribeLog();
    });
  });

  onDestroy(() => {
    unsubWs?.();
    const client = getExistingWSClient();
    if (client) client.unsubscribeLog();
  });

  function formatTs(ts: number): string {
    if (!ts) return '';
    const d = new Date(ts);
    const h = d.getHours().toString().padStart(2, '0');
    const m = d.getMinutes().toString().padStart(2, '0');
    const s = d.getSeconds().toString().padStart(2, '0');
    const ms = d.getMilliseconds().toString().padStart(3, '0');
    return `${h}:${m}:${s}.${ms}`;
  }

  function levelRowClass(level: string): string {
    const l = (level || '').toUpperCase();
    if (l === 'ERROR' || l === 'FATAL') return 'bg-red-500/10 border-l-2 border-l-red-500';
    if (l === 'WARN') return 'bg-amber-500/10 border-l-2 border-l-amber-500';
    if (l === 'API') return 'bg-violet-500/10 border-l-2 border-l-violet-500';
    if (l === 'DEBUG' || l === 'TRACE') return 'bg-muted/50';
    return '';
  }

  function levelBadgeClass(level: string): string {
    const l = (level || '').toUpperCase();
    if (l === 'ERROR' || l === 'FATAL') return 'text-red-400 font-semibold';
    if (l === 'WARN') return 'text-amber-400 font-medium';
    if (l === 'API') return 'text-violet-400';
    if (l === 'DEBUG' || l === 'TRACE') return 'text-muted-foreground';
    return 'text-foreground';
  }

  function toggleLevel(level: string) {
    if (selectedLevels.includes(level)) {
      selectedLevels = selectedLevels.filter((l) => l !== level);
    } else {
      selectedLevels = [...selectedLevels, level];
    }
  }

  const filteredLines = $derived.by(() => {
    const raw = get(liveLogStore);
    const thread = (threadFilter || '').trim().toLowerCase();
    const levels = selectedLevels;
    const applyLevelFilter = levels.length < ALL_LEVELS.length;
    return raw.filter((line: LiveLogEntry) => {
      const lineLevel = (line.level || '').toUpperCase();
      if (applyLevelFilter && !levels.includes(lineLevel)) return false;
      if (thread && !(line.thread || '').toLowerCase().includes(thread) && !(line.message || '').toLowerCase().includes(thread)) return false;
      return true;
    });
  });

  const totalCount = $derived(get(liveLogStore).length);

  $effect(() => {
    const _ = get(liveLogStore);
    if (autoScroll && logContainer) {
      logContainer.scrollTop = logContainer.scrollHeight;
    }
  });
</script>

<svelte:head>
  <title>Live Log — Owner</title>
</svelte:head>

<DashboardPageContent>
  <Card>
    <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
      <div class="space-y-1">
        <CardTitle class="text-xl">Live Log</CardTitle>
        <CardDescription>
          Real-time bot log stream (owner only). Last 1000 lines on connect, then new entries stream in (client keeps up to 10k).
        </CardDescription>
      </div>
      <DashboardPageActions>
      <span class="text-xs text-muted-foreground">WS: {$wsStore.state}</span>
      <span class="text-xs text-muted-foreground">
        Log stream: {getExistingWSClient()?.isLogStreamEnabled() ? 'on' : 'off'}
      </span>
      <Button variant="outline" size="sm" onclick={() => { getExistingWSClient()?.subscribeLog(); }} title="Request log stream from server (owner only)">
        Request log stream
      </Button>
      <label class="flex items-center gap-2 text-sm">
        <input type="checkbox" bind:checked={autoScroll} /> Auto-scroll
      </label>
      <Button variant="outline" size="sm" onclick={() => liveLogStore.clear()}>Clear</Button>
      <Button href="/u/owner/dashboard" variant="outline">Back to Owner Dashboard</Button>
      </DashboardPageActions>
    </CardHeader>
  </Card>

  <Card>
    <CardHeader class="py-3 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <CardTitle class="text-base">Log output</CardTitle>
        <CardDescription>{filteredLines.length} of {totalCount} line(s)</CardDescription>
      </div>
      <div class="flex flex-wrap items-center gap-4 text-sm">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-muted-foreground shrink-0">Level:</span>
          {#each LEVELS as lv}
            <label class="flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={selectedLevels.includes(lv)} onchange={() => toggleLevel(lv)} />
              <span class={levelBadgeClass(lv)}>{lv}</span>
            </label>
          {/each}
        </div>
        <div class="flex items-center gap-2">
          <label for="live-log-thread-filter" class="text-muted-foreground shrink-0">Thread / source:</label>
          <Input
            id="live-log-thread-filter"
            type="text"
            placeholder="Filter by thread or message..."
            bind:value={threadFilter}
            class="h-8 w-48 font-mono text-xs"
          />
        </div>
        <div class="flex items-center gap-2">
          <label for="live-log-highlight" class="text-muted-foreground shrink-0">Highlight:</label>
          <Input
            id="live-log-highlight"
            type="text"
            placeholder="Highlight text in lines"
            bind:value={searchHighlight}
            class="h-8 w-40 font-mono text-xs"
          />
        </div>
      </div>
    </CardHeader>
    <CardContent class="p-0">
      <div
        bind:this={logContainer}
        class="h-[65vh] overflow-auto font-mono text-xs bg-muted/30 p-3 rounded-b-lg"
        role="log"
      >
        {#if totalCount === 0}
          <div class="text-muted-foreground space-y-2">
            {#if $wsStore.state === 'connecting'}
              <p>Connecting to dashboard… Log stream will start once connected.</p>
            {:else if $wsStore.state !== 'connected'}
              <p>
                WebSocket is not connected. Open another dashboard page first (e.g. a server) so the connection can establish, then return here or try <strong>Request log stream</strong> after it shows connected.
              </p>
            {:else if !getExistingWSClient()?.isLogStreamEnabled()}
              <p>
                Log stream is off (owner-only). Click <strong>Request log stream</strong> above. If it stays off, check the bot log file for "Live-log subscribe" to see if the owner check passed.
              </p>
            {:else}
              <p>
                No log lines in buffer yet. The bot may have just started. New lines will appear here as they occur; you can click <strong>Request log stream</strong> to re-request the tail.
              </p>
            {/if}
          </div>
        {:else if filteredLines.length === 0}
          <p class="text-muted-foreground">No lines match the current filters.</p>
        {:else}
          {#each filteredLines as line, i (line.ts + '-' + i)}
            <div class="flex gap-2 py-0.5 border-b border-border/50 last:border-0 {levelRowClass(line.level)}">
              <span class="text-muted-foreground shrink-0">{formatTs(line.ts)}</span>
              <span class="{levelBadgeClass(line.level)} shrink-0 w-14">[{line.level}]</span>
              {#if line.thread}
                <span class="text-muted-foreground shrink-0 max-w-[120px] truncate" title={line.thread}>{line.thread}</span>
              {/if}
              <span class="break-all flex-1 min-w-0">
                {#if searchHighlight}
                  {#each highlightLogText(line.message || '', searchHighlight) as segment, segmentIndex (segmentIndex)}
                    {#if segment.matches}
                      <mark class="bg-yellow-300 dark:bg-yellow-600/60 text-foreground rounded px-0.5">{segment.text}</mark>
                    {:else}
                      {segment.text}
                    {/if}
                  {/each}
                {:else}
                  {line.message}
                {/if}
              </span>
            </div>
          {/each}
        {/if}
      </div>
    </CardContent>
  </Card>
</DashboardPageContent>
