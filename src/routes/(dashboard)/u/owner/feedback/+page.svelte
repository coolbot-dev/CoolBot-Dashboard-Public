<script lang="ts">
  import { onMount } from 'svelte';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Textarea } from '$lib/components/ui/textarea';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Badge } from '$lib/components/ui/badge';
  import { MessageSquare, Loader2, ChevronDown, ChevronUp, Bug, Lightbulb, CheckCircle2 } from 'lucide-svelte';
  import { DashboardPageActions, DashboardPageContent, DashboardStateCard } from '$lib/components/dashboard';

  interface FeedbackItem {
    id: string;
    type: string;
    title: string;
    description: string;
    submitterUserId: string;
    submitterName?: string;
    submitterAvatarUrl?: string | null;
    imageUrls: string[];
    createdAt: number;
    status?: string;
    closedAt?: number;
    closeMessage?: string;
    dmSent?: boolean;
  }

  let list = $state<FeedbackItem[]>([]);
  let isLoading = $state(true);
  let error = $state<string | null>(null);
  let expandedId = $state<string | null>(null);
  let closeMessages = $state<Record<string, string>>({});
  let sendDmById = $state<Record<string, boolean>>({});
  let closingId = $state<string | null>(null);
  let closeErrors = $state<Record<string, string>>({});
  let closeWarnings = $state<Record<string, string>>({});

  function formatDate(ts: number) {
    if (!ts) return '—';
    return new Date(ts).toLocaleString();
  }

  function submitterDisplayName(item: FeedbackItem) {
    return item.submitterName || item.submitterUserId;
  }

  function submitterInitials(item: FeedbackItem) {
    const name = submitterDisplayName(item);
    return name.slice(0, 2).toUpperCase();
  }

  function isClosed(item: FeedbackItem) {
    return item.status === 'closed';
  }

  async function loadFeedback() {
    isLoading = true;
    error = null;
    try {
      const response = await fetch('/api/feedback');
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.error?.message || data?.error || 'Failed to load feedback');
      }
      const result = await response.json();
      list = result?.data?.feedback ?? [];
    } catch (e: any) {
      error = e?.message || 'Failed to load feedback';
      list = [];
    } finally {
      isLoading = false;
    }
  }

  async function closeFeedback(item: FeedbackItem) {
    const message = (closeMessages[item.id] ?? '').trim();
    const sendDm = sendDmById[item.id] ?? false;

    if (sendDm && !message) {
      closeErrors = { ...closeErrors, [item.id]: 'Enter a message to send via DM.' };
      return;
    }

    closingId = item.id;
    const nextErrors = { ...closeErrors };
    const nextWarnings = { ...closeWarnings };
    delete nextErrors[item.id];
    delete nextWarnings[item.id];
    closeErrors = nextErrors;
    closeWarnings = nextWarnings;

    try {
      const response = await fetch(`/api/feedback?id=${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sendDm,
          message: message || undefined
        })
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error?.message || result?.error || 'Failed to close feedback');
      }

      const updated = result?.data?.feedback as FeedbackItem | undefined;
      if (updated) {
        list = list.map((row) => (row.id === item.id ? { ...row, ...updated } : row));
      } else {
        await loadFeedback();
      }

      const dmError = result?.data?.dmError as string | undefined;
      if (dmError) {
        closeWarnings = {
          ...closeWarnings,
          [item.id]: `Closed, but DM failed: ${dmError}`
        };
      }

      const nextMessages = { ...closeMessages };
      delete nextMessages[item.id];
      closeMessages = nextMessages;
    } catch (e: any) {
      closeErrors = { ...closeErrors, [item.id]: e?.message || 'Failed to close feedback' };
    } finally {
      closingId = null;
    }
  }

  onMount(() => {
    loadFeedback();
  });
</script>

<svelte:head>
  <title>Feedback - Owner</title>
</svelte:head>

<DashboardPageContent>
  <Card>
    <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
      <div class="space-y-1">
        <CardTitle class="text-xl">Feedback</CardTitle>
        <CardDescription>Review and close user-submitted bug reports and suggestions.</CardDescription>
      </div>
      <DashboardPageActions>
        <Button variant="outline" href="/u/owner/feedback-traces">Trace analyzer</Button>
        <Button variant="outline" onclick={loadFeedback} disabled={isLoading}>
          <Loader2 class="h-4 w-4 mr-2 {isLoading ? 'animate-spin' : ''}" />
          Refresh
        </Button>
      </DashboardPageActions>
    </CardHeader>
  </Card>

  {#if error}
    <DashboardStateCard variant="error" message={error} onRetry={loadFeedback} />
  {:else if isLoading}
    <DashboardStateCard variant="loading" loadingLabel="Loading feedback…" />
  {:else if list.length === 0}
    <DashboardStateCard variant="empty" title="No feedback yet" message="Submissions will appear here when users send feedback from Discord." />
  {:else}
    <div class="space-y-4">
      {#each list as item (item.id)}
        <Card class={isClosed(item) ? 'opacity-75' : ''}>
          <CardHeader class="py-4">
            <div class="flex items-start justify-between gap-4">
              <div class="flex items-center gap-3 min-w-0">
                <Avatar class="h-9 w-9 flex-shrink-0">
                  {#if item.submitterAvatarUrl}
                    <AvatarImage src={item.submitterAvatarUrl} alt={submitterDisplayName(item)} />
                  {/if}
                  <AvatarFallback class="bg-primary text-primary-foreground text-xs">
                    {submitterInitials(item)}
                  </AvatarFallback>
                </Avatar>
                <div class="flex items-center gap-2 min-w-0">
                  {#if item.type === 'bug'}
                    <Bug class="h-5 w-5 flex-shrink-0 text-destructive" />
                  {:else}
                    <Lightbulb class="h-5 w-5 flex-shrink-0 text-amber-500" />
                  {/if}
                  <CardTitle class="text-base truncate">{item.title}</CardTitle>
                  {#if isClosed(item)}
                    <Badge variant="secondary" class="flex-shrink-0">Closed</Badge>
                  {/if}
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onclick={() => (expandedId = expandedId === item.id ? null : item.id)}
              >
                {#if expandedId === item.id}
                  <ChevronUp class="h-4 w-4" />
                {:else}
                  <ChevronDown class="h-4 w-4" />
                {/if}
              </Button>
            </div>
            <CardDescription class="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 pl-12">
              <span>{item.type === 'bug' ? 'Bug' : 'Feature'}</span>
              <span>From: <strong>{submitterDisplayName(item)}</strong></span>
              <span>{formatDate(item.createdAt)}</span>
              {#if isClosed(item) && item.closedAt}
                <span>Closed {formatDate(item.closedAt)}</span>
              {/if}
            </CardDescription>
          </CardHeader>
          {#if expandedId === item.id}
            <CardContent class="pt-0 space-y-3">
              <p class="text-sm whitespace-pre-wrap border-l-2 pl-3 border-muted">{item.description}</p>
              {#if item.imageUrls?.length > 0}
                <div class="flex flex-wrap gap-2">
                  {#each item.imageUrls as url}
                    <a href={url} target="_blank" rel="noopener noreferrer" class="inline-block">
                      <img src={url} alt="Attachment" class="h-24 w-24 object-cover rounded border hover:opacity-90" />
                    </a>
                  {/each}
                </div>
              {/if}

              {#if isClosed(item)}
                <div class="rounded-md border bg-muted/30 p-3 text-sm space-y-1">
                  <p class="font-medium flex items-center gap-2">
                    <CheckCircle2 class="h-4 w-4 text-muted-foreground" />
                    This item is closed
                  </p>
                  {#if item.closeMessage}
                    <p class="whitespace-pre-wrap text-muted-foreground">{item.closeMessage}</p>
                  {/if}
                  {#if item.dmSent}
                    <p class="text-xs text-muted-foreground">Submitter was notified via DM.</p>
                  {/if}
                </div>
              {:else}
                <div class="rounded-md border p-3 space-y-3">
                  <p class="text-sm font-medium">Close feedback</p>
                  <Textarea
                    placeholder="Optional message to the submitter (required if sending DM)…"
                    rows={3}
                    value={closeMessages[item.id] ?? ''}
                    oninput={(e) => {
                      closeMessages = { ...closeMessages, [item.id]: e.currentTarget.value };
                    }}
                  />
                  <label class="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={sendDmById[item.id] ?? false}
                      onCheckedChange={(checked) => {
                        sendDmById = { ...sendDmById, [item.id]: checked === true };
                      }}
                    />
                    <span>Notify submitter via DM</span>
                  </label>
                  {#if closeErrors[item.id]}
                    <p class="text-sm text-destructive">{closeErrors[item.id]}</p>
                  {/if}
                  {#if closeWarnings[item.id]}
                    <p class="text-sm text-amber-600 dark:text-amber-500">{closeWarnings[item.id]}</p>
                  {/if}
                  <Button
                    size="sm"
                    onclick={() => closeFeedback(item)}
                    disabled={closingId === item.id}
                  >
                    {#if closingId === item.id}
                      <Loader2 class="h-4 w-4 mr-2 animate-spin" />
                    {/if}
                    Mark closed
                  </Button>
                </div>
              {/if}
            </CardContent>
          {/if}
        </Card>
      {/each}
    </div>
  {/if}
</DashboardPageContent>
