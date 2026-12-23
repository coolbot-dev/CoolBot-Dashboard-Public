<script lang="ts">
  import { goto } from '$app/navigation';
  import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Badge } from '$lib/components/ui/badge';

  let { data } = $props();

  type LogLevel = 'INFO' | 'DEBUG' | 'WARN' | 'ERROR' | 'TRACE' | 'UNKNOWN';

  interface ParsedLogLine {
    index: number;
    raw: string;
    timestamp: string | null;
    pid: string | null;
    level: LogLevel;
    source: string | null;
    message: string;
  }

  const MAX_VISIBLE_LINES = 20000;

  let query = $state('');
  let levelFilter = $state<'ALL' | LogLevel>('ALL');
  let sourceFilter = $state('');
  let pidFilter = $state('');
  let showAllLines = $state(false);

  function normalizeLogContent(raw: string): string {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const last = parsed[parsed.length - 1];
        return typeof last === 'string' ? last : raw;
      }
      return raw;
    } catch {
      return raw;
    }
  }

  function escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function parseLogLine(raw: string, index: number): ParsedLogLine {
    const line = raw ?? '';
    const match = line.match(
      /^(?:(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d{3,6})?(?:Z|[+-]\d{2}:?\d{2})?|\d{2}:\d{2}:\d{2}\.\d{3})\s+)?(?:\[(?:PID|pid)\s*:\s*([^\]]+)\]\s+)?(?:\[(INFO|DEBUG|WARN|ERROR|TRACE)\-([^\]]+)\]\s*:??\s*)?(.*)$/
    );

    if (match) {
      const timestamp = match[1]?.trim() || null;
      const pid = match[2]?.trim() || null;
      const level = (match[3]?.trim() as LogLevel | undefined) || 'UNKNOWN';
      const source = match[4]?.trim() || null;
      const message = match[5] ?? '';

      return {
        index,
        raw: line,
        timestamp,
        pid,
        level,
        source,
        message
      };
    }

    return {
      index,
      raw: line,
      timestamp: null,
      pid: null,
      level: 'UNKNOWN',
      source: null,
      message: line
    };
  }

  function getLineClass(level: LogLevel): string {
    if (level === 'ERROR') return 'log-line-error';
    if (level === 'WARN') return 'log-line-warn';
    if (level === 'INFO') return 'log-line-info';
    if (level === 'DEBUG') return 'log-line-debug';
    if (level === 'TRACE') return 'log-line-trace';
    return 'log-line-unknown';
  }

  function formatSingleLine(line: ParsedLogLine): string {
    const escaped = escapeHtml(line.raw);
    const highlighted = escaped
      .replace(
        /^(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d{3,6})?(?:Z|[+-]\d{2}:?\d{2})?|\d{2}:\d{2}:\d{2}\.\d{3})/,
        '<span class="timestamp">$1</span>'
      )
      .replace(
        /\[(?:PID|pid)\s*:\s*([^\]]+)\]/g,
        '<span class="pid-label">[PID:</span><span class="pid-value">$1</span><span class="pid-label">]</span>'
      )
      .replace(/\[(INFO|DEBUG|WARN|ERROR|TRACE)\-([^\]]+)\](\s*:)?/g, (_m, level, source, colon) => {
        return `<span class="log-level ${level}">[${level}</span>-<span class="thread-name">${source}</span>]${colon || ''}`;
      })
      .replace(/`([^`]+)`/g, '<span class="command">`$1`</span>')
      .replace(/in guild\s+([^\(]+)/g, 'in guild <span class="guild-name">$1</span>')
      .replace(/TRANSACTION:\s+([a-f0-9]+)/gi, 'TRANSACTION: <span class="transaction">$1</span>');

    return `<div class="log-line ${getLineClass(line.level)}">${highlighted || '&nbsp;'}</div>`;
  }

  function clearFilters(): void {
    query = '';
    levelFilter = 'ALL';
    sourceFilter = '';
    pidFilter = '';
  }

  const normalizedContent = $derived(normalizeLogContent(data.rawContent || ''));

  const allLines = $derived.by(() => {
    const lines = normalizedContent.split('\n');
    return lines.map((line, index) => parseLogLine(line, index + 1));
  });

  const availableSources = $derived.by(() => {
    const sourceSet = new Set<string>();
    for (const line of allLines) {
      if (line.source) sourceSet.add(line.source);
    }
    return Array.from(sourceSet).sort((a, b) => a.localeCompare(b));
  });

  const filteredLines = $derived.by(() => {
    const q = query.trim().toLowerCase();
    const sourceQ = sourceFilter.trim().toLowerCase();
    const pidQ = pidFilter.trim().toLowerCase();

    return allLines.filter((line) => {
      if (levelFilter !== 'ALL' && line.level !== levelFilter) return false;
      if (sourceQ && !(line.source || '').toLowerCase().includes(sourceQ)) return false;
      if (pidQ && !(line.pid || '').toLowerCase().includes(pidQ)) return false;
      if (q && !line.raw.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  const truncationActive = $derived(!showAllLines && filteredLines.length > MAX_VISIBLE_LINES);
  const visibleLines = $derived(
    truncationActive ? filteredLines.slice(filteredLines.length - MAX_VISIBLE_LINES) : filteredLines
  );
  const formattedContent = $derived.by(() => visibleLines.map((line) => formatSingleLine(line)).join(''));

  const levelCounts = $derived.by(() => {
    return {
      ERROR: allLines.filter((line) => line.level === 'ERROR').length,
      WARN: allLines.filter((line) => line.level === 'WARN').length,
      INFO: allLines.filter((line) => line.level === 'INFO').length,
      DEBUG: allLines.filter((line) => line.level === 'DEBUG').length,
      TRACE: allLines.filter((line) => line.level === 'TRACE').length
    };
  });
</script>

<svelte:head>
  <title>Owner – Log {data.filename}</title>
</svelte:head>

<div class="space-y-6">
  <div class="flex items-center justify-between gap-3">
    <h1 class="text-xl font-semibold">Log Viewer</h1>
    <Button variant="outline" onclick={() => goto('/u/owner/logs')}>Back to Logs</Button>
  </div>

  <Card>
    <CardHeader>
      <CardTitle class="text-sm">Filters</CardTitle>
    </CardHeader>
    <CardContent class="space-y-4">
      <div class="grid gap-3 md:grid-cols-4">
        <Input bind:value={query} placeholder="Search full line text..." />

        <select
          bind:value={levelFilter}
          class="border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring h-10 w-full rounded-md border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        >
          <option value="ALL">All levels</option>
          <option value="ERROR">ERROR</option>
          <option value="WARN">WARN</option>
          <option value="INFO">INFO</option>
          <option value="DEBUG">DEBUG</option>
          <option value="TRACE">TRACE</option>
          <option value="UNKNOWN">UNKNOWN</option>
        </select>

        <Input bind:value={sourceFilter} placeholder="Filter source (contains)..." list="source-options" />
        <Input bind:value={pidFilter} placeholder="Filter PID..." />
      </div>

      <datalist id="source-options">
        {#each availableSources as source}
          <option value={source}></option>
        {/each}
      </datalist>

      <div class="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">Total lines: {allLines.length}</Badge>
        <Badge variant="secondary">Matched: {filteredLines.length}</Badge>
        {#if truncationActive}
          <Badge variant="outline">Showing tail {MAX_VISIBLE_LINES} lines</Badge>
        {/if}
        <Badge variant="destructive">Errors: {levelCounts.ERROR}</Badge>
        <Badge variant="outline">Warn: {levelCounts.WARN}</Badge>
        <Badge variant="outline">Info: {levelCounts.INFO}</Badge>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onclick={clearFilters}>Clear Filters</Button>
        {#if truncationActive}
          <Button variant="outline" size="sm" onclick={() => (showAllLines = true)}>
            Show Full File ({filteredLines.length} lines)
          </Button>
        {/if}
        {#if showAllLines && filteredLines.length > MAX_VISIBLE_LINES}
          <Button variant="outline" size="sm" onclick={() => (showAllLines = false)}>
            Show Tail Only
          </Button>
        {/if}
      </div>
    </CardContent>
  </Card>

  <Card>
    <CardHeader>
      <CardTitle class="font-mono text-sm break-all">{data.filename}</CardTitle>
    </CardHeader>
    <CardContent>
      {#if visibleLines.length === 0}
        <p class="text-sm text-muted-foreground">No lines match the current filters.</p>
      {:else}
        <pre class="log-text">{@html formattedContent}</pre>
      {/if}
    </CardContent>
  </Card>
</div>

<style>
  .log-text {
    margin: 0;
    background: hsl(var(--muted));
    padding: 1rem;
    border-radius: 0.5rem;
    overflow: auto;
    max-height: 75vh;
    white-space: pre-wrap;
    word-break: break-word;
    font-size: 0.75rem;
    line-height: 1.5;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace;
  }

  :global(.log-text .log-line) {
    display: block;
  }

  :global(.log-text .pid-label) {
    color: hsl(var(--muted-foreground));
  }

  :global(.log-text .pid-value) {
    color: hsl(var(--primary));
    font-weight: 600;
  }

  :global(.log-text .timestamp) {
    color: hsl(var(--primary));
    font-weight: 600;
  }

  :global(.log-text .log-level) {
    font-weight: 700;
    padding: 0.05rem 0.25rem;
    border-radius: 0.25rem;
  }

  :global(.log-text .log-level.INFO) {
    color: hsl(var(--foreground));
    background: hsl(var(--secondary));
  }

  :global(.log-text .log-level.DEBUG) {
    color: hsl(var(--foreground));
    background: hsl(var(--secondary));
  }

  :global(.log-text .log-level.WARN) {
    color: hsl(var(--foreground));
    background: hsl(var(--accent));
  }

  :global(.log-text .log-level.ERROR) {
    color: hsl(var(--destructive));
    background: hsl(var(--muted));
  }

  :global(.log-text .log-level.TRACE) {
    color: hsl(var(--foreground));
    background: hsl(var(--secondary));
  }

  :global(.log-text .thread-name) {
    color: hsl(var(--accent-foreground));
    font-style: italic;
  }

  :global(.log-text .command) {
    color: hsl(var(--foreground));
    background: hsl(var(--accent));
    padding: 0.05rem 0.2rem;
    border-radius: 0.2rem;
  }

  :global(.log-text .guild-name) {
    color: hsl(var(--foreground));
    font-weight: 600;
  }

  :global(.log-text .transaction) {
    color: hsl(var(--primary));
    font-weight: 600;
  }

  :global(.log-text .log-line-error) {
    color: hsl(var(--destructive));
  }

  :global(.log-text .log-line-warn) {
    color: hsl(var(--accent-foreground));
  }

  :global(.log-text .log-line-info) {
    color: hsl(var(--foreground));
  }

  :global(.log-text .log-line-debug) {
    color: hsl(var(--muted-foreground));
  }

  :global(.log-text .log-line-trace) {
    color: hsl(var(--muted-foreground));
  }

  :global(.log-text .log-line-unknown) {
    color: hsl(var(--foreground));
  }
</style>
