<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { pollStore } from '$lib/stores/pollStore';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import type { BadgeVariant } from '$lib/components/ui/badge/badge.svelte';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import { ArrowLeft, ExternalLink, Edit, Download, Link2, Check } from 'lucide-svelte';
  import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
  import type { PageData } from './$types';

  let linkCopied = $state(false);

  async function copyLinkCommand() {
    const cmd = `/poll link pollid:${pollId}`;
    try {
      await navigator.clipboard.writeText(cmd);
      linkCopied = true;
      setTimeout(() => { linkCopied = false; }, 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = cmd;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      linkCopied = true;
      setTimeout(() => { linkCopied = false; }, 2000);
    }
  }

  let { data }: { data: PageData } = $props();

  let poll = $state<any>(null);
  let loading = $state(true);
  let errorMsg = $state('');

  const serverId = $derived((data.server as any)?.object_id ?? data.serverId ?? '');
  const basePath = $derived(`/u/${serverId}/poll`);
  const pollId = $derived(data.pollId);

  onMount(() => {
    loadPoll();
  });

  $effect(() => {
    if (pollId && data.pollId !== pollId) {
      loadPoll();
    }
  });

  async function loadPoll() {
    if (!pollId) return;
    loading = true;
    errorMsg = '';
    try {
      const p = await pollStore.getPoll(pollId);
      poll = p;
      if (!p) errorMsg = 'Poll not found';
    } catch (e) {
      console.error('Error loading poll:', e);
      errorMsg = 'Failed to load poll';
    } finally {
      loading = false;
    }
  }

  function formatDate(ts: number | null): string {
    if (!ts) return '—';
    return new Date(ts * 1000).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  function getOwnerName(p: any): string {
    return p?.owner?.object_name || p?.owner?.user_name || p?.ownerID || 'Unknown';
  }

  function getOwnerAvatar(p: any): string | null {
    return p?.owner?.avatar_url || null;
  }

  function getOwnerInitials(p: any): string {
    const name = getOwnerName(p);
    const words = name.split(' ');
    return words.length >= 2 ? (words[0][0] + words[words.length - 1][0]).toUpperCase() : (name[0]?.toUpperCase() || '?');
  }

  function getStatus(p: any): { text: string; variant: BadgeVariant } {
    const s = (p?.state || '').toUpperCase();
    if (s === 'TEMPLATE') return { text: 'Template', variant: 'info' };
    if (s === 'INSTANCE') return { text: 'Instance', variant: 'success' };
    if (s === 'CLOSED') return { text: 'Closed', variant: 'muted' };
    return { text: 'Unknown', variant: 'muted' };
  }

  function getChoicesList(p: any): Array<{ id: string; label: string; voterIds: string[]; count: number }> {
    const choices = p?.choices;
    if (!choices || typeof choices !== 'object') return [];
    return Object.entries(choices).map(([id, c]: [string, any]) => ({
      id,
      label: c?.label ?? id,
      voterIds: c?.voterIds ?? [],
      count: Array.isArray(c?.voterIds) ? c.voterIds.length : 0
    }));
  }

  function getTopWinners(p: any): string[] {
    const choices = getChoicesList(p);
    if (choices.length === 0) return [];
    const maxVotes = Math.max(...choices.map((c) => c.count), 0);
    if (maxVotes === 0) return [];
    return choices.filter((c) => c.count === maxVotes).map((c) => c.label);
  }

  function getDiscordMessageUrl(p: any): string | null {
    const g = p?.guildID;
    const c = p?.channelID;
    const m = p?.messageID;
    if (!g || !c || !m) return null;
    return `https://discord.com/channels/${g}/${c}/${m}`;
  }

  function canEdit(): boolean {
    if (!poll || !data.currentUserDiscordId) return false;
    return (
      poll.ownerID === data.currentUserDiscordId ||
      poll?.owner?.object_id === data.currentUserDiscordId ||
      (data.server as any)?.ownerId === data.currentUserDiscordId ||
      data.canManagePoll
    );
  }

  async function handleClose() {
    try {
      const r = await fetch('/api/poll-close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pollId })
      });
      if (r.ok) await loadPoll();
    } catch (e) {
      console.error('Close error:', e);
    }
  }
</script>

<svelte:head>
  <title>{poll?.name ?? 'Poll'} - {(data.server as any)?.object_name}</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Button variant="ghost" size="icon" class="h-8 w-8" onclick={() => goto(`${basePath}/list`)} title="Back to list" aria-label="Back to list">
      <ArrowLeft class="h-4 w-4" />
    </Button>
    {#if poll && !loading && !errorMsg}
      <Badge variant={getStatus(poll).variant}>{getStatus(poll).text}</Badge>
      <span class="min-w-0 truncate text-sm font-medium">{poll.name}</span>
      <div class="flex items-center gap-2 text-sm text-muted-foreground">
        <Avatar class="h-6 w-6">
          {#if getOwnerAvatar(poll)}
            <AvatarImage src={getOwnerAvatar(poll)} alt={getOwnerName(poll)} />
          {/if}
          <AvatarFallback class="text-xs">{getOwnerInitials(poll)}</AvatarFallback>
        </Avatar>
        <span>{getOwnerName(poll)}</span>
      </div>
    {/if}
    {#snippet actions()}
      {#if poll && !loading && !errorMsg}
        {#if poll.state === 'TEMPLATE'}
          <Button
            variant="outline"
            size="sm"
            onclick={copyLinkCommand}
            title="Copy /poll link command"
            class={linkCopied ? 'text-success border-success' : ''}
          >
            {#if linkCopied}
              <Check class="h-4 w-4 mr-2 transition-all" />
              Copied!
            {:else}
              <Link2 class="h-4 w-4 mr-2" />
              Link
            {/if}
          </Button>
        {/if}
        {#if poll.state === 'INSTANCE' && canEdit()}
          <Button variant="outline" size="sm" onclick={handleClose}>Close Poll</Button>
        {/if}
        {#if canEdit() && poll.state !== 'CLOSED'}
          <Button size="sm" onclick={() => goto(`${basePath}/${pollId}/edit`)}>
            <Edit class="h-4 w-4 mr-2" />
            Edit
          </Button>
        {/if}
        {#if poll.state === 'CLOSED'}
          <Button
            variant="outline"
            size="sm"
            onclick={() => window.open(`/api/poll-export?pollId=${pollId}&format=csv`, '_blank')}
          >
            <Download class="h-4 w-4 mr-2" />
            CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onclick={() => window.open(`/api/poll-export?pollId=${pollId}&format=json`, '_blank')}
          >
            <Download class="h-4 w-4 mr-2" />
            JSON
          </Button>
        {/if}
        {#if getDiscordMessageUrl(poll)}
          <Button variant="outline" size="sm" onclick={() => window.open(getDiscordMessageUrl(poll)!, '_blank')}>
            <ExternalLink class="h-4 w-4 mr-2" />
            View on Discord
          </Button>
        {/if}
      {/if}
    {/snippet}
  </PageToolbar>

  {#if loading}
    <PageBody>
      <PageState variant="loading" skeleton="cards" />
    </PageBody>
  {:else if errorMsg || !poll}
    <PageBody>
      <PageState variant="error" title={errorMsg || 'Poll not found'}>
        <Button variant="outline" size="sm" onclick={() => goto(`${basePath}/list`)}>Back to list</Button>
      </PageState>
    </PageBody>
  {:else}
    <PageBody>
      <Panel title="Details" class="max-w-3xl">
        {@const urls = poll?.mediaUrls}
        <div class="space-y-4">
          {#if poll.description}
            <div>
              <p class="text-sm font-medium text-muted-foreground mb-1">Description</p>
              <DiscordMentionText content={poll.description} tag="p" class="whitespace-pre-wrap" />
            </div>
          {/if}
          {#if poll.endTime && poll.endTime > 0}
            <div>
              <p class="text-sm font-medium text-muted-foreground mb-1">End time</p>
              <p class="tabular-nums">{formatDate(poll.endTime)}</p>
            </div>
          {/if}
          {#if Array.isArray(urls) && urls.filter((u: any) => u && String(u).trim()).length > 0}
            <div>
              <p class="text-sm font-medium text-muted-foreground mb-2">Media</p>
              <div class="flex flex-wrap gap-2">
                {#each urls.filter((u: any) => u && String(u).trim()).slice(0, 4) as url}
                  <img src={url} alt="Poll media" class="max-w-full max-h-[200px] rounded-lg object-contain border" />
                {/each}
              </div>
            </div>
          {/if}
          {#if !poll.description && !(poll.endTime && poll.endTime > 0) && !(Array.isArray(urls) && urls.length > 0)}
            <p class="text-sm text-muted-foreground">No additional details.</p>
          {/if}
        </div>
      </Panel>

      <Panel title="Choices & Votes" class="max-w-3xl">
        {@const choices = getChoicesList(poll)}
        {#if choices.length === 0}
          <p class="text-muted-foreground">No choices configured.</p>
        {:else}
          <div class="space-y-3">
            {#each choices as c}
              <div class="flex justify-between items-start py-2 border-b border-border last:border-0">
                <div>
                  <p class="font-medium">{c.label}</p>
                  {#if !poll.anonymous && c.voterIds?.length > 0}
                    <p class="text-sm text-muted-foreground mt-1 font-mono text-[0.8125rem]" title={c.voterIds.join(', ')}>
                      Voters: {c.voterIds.map((id: string) => id).slice(0, 5).join(', ')}{c.voterIds.length > 5 ? ` +${c.voterIds.length - 5} more` : ''}
                    </p>
                  {/if}
                </div>
                <Badge variant="muted" class="tabular-nums">{c.count} vote{c.count === 1 ? '' : 's'}</Badge>
              </div>
            {/each}
          </div>
        {/if}
      </Panel>

      {#if poll.state === 'CLOSED'}
        <Panel title="Results" class="max-w-3xl">
          {@const winners = getTopWinners(poll)}
          {#if winners.length === 0}
            <p class="text-muted-foreground">No votes.</p>
          {:else if winners.length === 1}
            <p class="text-lg font-semibold">Winner: {winners[0]}</p>
          {:else}
            <p class="text-lg font-semibold">Tied: {winners.join(', ')}</p>
          {/if}
        </Panel>
      {/if}
    </PageBody>
  {/if}
</Page>
