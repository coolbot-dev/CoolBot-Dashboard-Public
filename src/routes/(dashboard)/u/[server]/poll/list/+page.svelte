<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import { pollStore, allPolls } from '$lib/stores/pollStore';
  import { Card, CardContent } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import '$lib/styles/status-rows.css';
  import { Badge, type BadgeVariant } from '$lib/components/ui/badge';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import * as Dialog from '$lib/components/ui/dialog';
  import * as Table from '$lib/components/ui/table';
  import { Link2, Trash2, Check } from 'lucide-svelte';
  import { Callout, Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import type { PageData } from './$types';
  async function copyLinkCommand(pollId: string, e: Event) {
    e.stopPropagation();
    const cmd = `/poll link pollid:${pollId}`;
    try {
      await navigator.clipboard.writeText(cmd);
      linkCopiedId = pollId;
      setTimeout(() => { linkCopiedId = null; }, 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = cmd;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      linkCopiedId = pollId;
      setTimeout(() => { linkCopiedId = null; }, 2000);
    }
  }

  let { data }: { data: PageData } = $props();

  const pollsData = $derived($allPolls);
  const loading = $derived($pollStore.loading);

  let searchTerm = $state('');
  let statusFilter = $state<'all' | 'template' | 'instance' | 'closed'>('all');
  let sortBy = $state<'date' | 'name' | 'status' | 'votes' | 'endTime'>('date');
  let sortDirection = $state<'asc' | 'desc'>('desc');

  let showDeleteConfirm = $state(false);
  let deleteError = $state('');
  let isDeleting = $state(false);
  let pollToDelete = $state<any>(null);
  let linkCopiedId = $state<string | null>(null);

  const serverId = $derived((data.server as any)?.object_id ?? data.serverId ?? '');
  const basePath = $derived(`/u/${serverId}/poll`);

  onMount(() => {
    if (serverId) {
      try {
        const savedState = localStorage.getItem(`poll_list_filters_${serverId}`);
        if (savedState) {
          const state = JSON.parse(savedState);
          if (state.searchTerm !== undefined) searchTerm = state.searchTerm;
          if (state.statusFilter && ['all', 'template', 'instance', 'closed'].includes(state.statusFilter)) {
            statusFilter = state.statusFilter;
          }
          if (state.sortBy && ['date', 'name', 'status', 'votes', 'endTime'].includes(state.sortBy)) sortBy = state.sortBy;
          if (state.sortDirection && ['asc', 'desc'].includes(state.sortDirection)) sortDirection = state.sortDirection;
        }
      } catch (e) {
        console.error('Failed to load filter state:', e);
      }
      loadPollsData();
    }
  });

  $effect(() => {
    if (serverId) {
      try {
        const state = { searchTerm, statusFilter, sortBy, sortDirection };
        localStorage.setItem(`poll_list_filters_${serverId}`, JSON.stringify(state));
      } catch (e) {
        console.error('Failed to save filter state:', e);
      }
    }
  });

  async function loadPollsData() {
    try {
      const hasCreateOrManage = data.canManagePoll || data.canCreatePoll;
      await pollStore.loadPolls(serverId, hasCreateOrManage);
    } catch (error) {
      console.error('Error loading polls:', error);
    }
  }

  const filteredPolls = $derived.by(() => {
    let filtered = pollsData;

    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter((p: any) =>
        p.name?.toLowerCase().includes(search) ||
        p.description?.toLowerCase().includes(search) ||
        getOwnerName(p).toLowerCase().includes(search)
      );
    }

    if (statusFilter !== 'all') {
      filtered = filtered.filter((p: any) => {
        const s = (p.state || '').toUpperCase();
        if (statusFilter === 'template') return s === 'TEMPLATE';
        if (statusFilter === 'instance') return s === 'INSTANCE';
        if (statusFilter === 'closed') return s === 'CLOSED';
        return true;
      });
    }

    filtered = [...filtered].sort((a: any, b: any) => {
      let comparison = 0;
      if (sortBy === 'date') {
        comparison = (a.createdAt || 0) - (b.createdAt || 0);
      } else if (sortBy === 'name') {
        comparison = (a.name || '').localeCompare(b.name || '');
      } else if (sortBy === 'status') {
        comparison = ((a.state || '')).localeCompare(b.state || '');
      } else if (sortBy === 'votes') {
        comparison = getTotalVotes(a) - getTotalVotes(b);
      } else if (sortBy === 'endTime') {
        comparison = (a.endTime || 0) - (b.endTime || 0);
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return filtered;
  });

  function formatDate(timestamp: number | null): string {
    if (!timestamp) return '—';
    const date = new Date(timestamp * 1000);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatEndTime(poll: any): string {
    const endTime = poll.endTime;
    if (!endTime || endTime <= 0) return '—';
    return formatDate(endTime);
  }

  const STATUS_ROW_CLASS: Record<string, string> = {
    Template: 'status-template',
    Instance: 'status-instance',
    Closed: 'status-closed'
  };

  function getStatus(poll: any): { text: string; variant: BadgeVariant } {
    const s = (poll.state || '').toUpperCase();
    if (s === 'TEMPLATE') return { text: 'Template', variant: 'info' };
    if (s === 'INSTANCE') return { text: 'Instance', variant: 'success' };
    if (s === 'CLOSED') return { text: 'Closed', variant: 'muted' };
    return { text: 'Unknown', variant: 'muted' };
  }

  function getOwnerName(poll: any): string {
    return poll?.owner?.object_name || poll?.owner?.user_name || poll?.ownerID || 'Unknown';
  }

  function getOwnerAvatar(poll: any): string | null {
    return poll?.owner?.avatar_url || null;
  }

  function getOwnerInitials(poll: any): string {
    const name = getOwnerName(poll);
    const words = name.split(' ');
    if (words.length >= 2) return (words[0][0] + words[words.length - 1][0]).toUpperCase();
    return name[0]?.toUpperCase() || '?';
  }

  function getTotalVotes(poll: any): number {
    const choices = poll?.choices;
    if (!choices || typeof choices !== 'object') return 0;
    const seen = new Set<string>();
    for (const c of Object.values(choices) as any[]) {
      if (c?.voterIds && Array.isArray(c.voterIds)) {
        c.voterIds.forEach((id: string) => seen.add(id));
      }
    }
    return seen.size;
  }

  function getPollId(poll: any): string {
    return poll?.snowflakeID ?? poll?.id ?? poll?.object_id ?? '';
  }

  function viewPoll(pollId: string) {
    goto(`${basePath}/${pollId}`);
  }

  function canEditPoll(poll: any): boolean {
    if (!data.currentUserDiscordId) return false;
    return (
      poll.ownerID === data.currentUserDiscordId ||
      poll?.owner?.object_id === data.currentUserDiscordId ||
      (data.server as any)?.ownerId === data.currentUserDiscordId ||
      data.canManagePoll
    );
  }

  function toggleSort(column: 'date' | 'name' | 'status' | 'votes' | 'endTime') {
    if (sortBy === column) {
      sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      sortBy = column;
      sortDirection = 'desc';
    }
  }

  function handleDelete(poll: any) {
    pollToDelete = poll;
    deleteError = '';
    showDeleteConfirm = true;
  }

  async function confirmDelete() {
    if (!pollToDelete) return;
    const pollId = getPollId(pollToDelete);

    deleteError = '';
    isDeleting = true;

    try {
      const response = await fetch(`/api/poll?pollId=${pollId}`, { method: 'DELETE' });
      const result = await response.json();

      if (response.ok && result?.success) {
        await pollStore.invalidatePoll(pollId);
        showDeleteConfirm = false;
        pollToDelete = null;
        await loadPollsData();
      } else {
        deleteError = result?.error || 'Failed to delete poll';
      }
    } catch (error) {
      console.error('Delete error:', error);
      deleteError = 'Failed to delete poll';
    } finally {
      isDeleting = false;
    }
  }
</script>

<svelte:head>
  <title>Polls - {(data.server as any)?.object_name || (data.server as any)?.name}</title>
</svelte:head>

<Page>
  <Dialog.Root bind:open={showDeleteConfirm}>
    <Dialog.Content class="!max-w-md w-auto">
      <Dialog.Header>
        <Dialog.Title>Delete Poll?</Dialog.Title>
        <Dialog.Description>
          Are you sure you want to permanently delete "<strong>{pollToDelete?.name}</strong>"? This action cannot be undone.
        </Dialog.Description>
      </Dialog.Header>
      {#if deleteError}
        <Callout variant="danger">{deleteError}</Callout>
      {/if}
      <Dialog.Footer>
        <Button variant="destructive" onclick={confirmDelete} disabled={isDeleting}>
          {isDeleting ? 'Deleting...' : 'Yes, Delete'}
        </Button>
        <Button variant="outline" onclick={() => showDeleteConfirm = false} disabled={isDeleting}>
          Cancel
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>

  <PageToolbar>
    <div data-guide="filters" class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <Input
        type="text"
        placeholder="Search by name, description, or owner..."
        bind:value={searchTerm}
        class="h-8 w-72 max-w-full"
      />
      <Button
        variant={statusFilter === 'all' ? 'default' : 'outline'}
        size="sm"
        onclick={() => (statusFilter = 'all')}
      >
        All
      </Button>
      {#if data.canManagePoll || data.canCreatePoll}
        <Button
          variant={statusFilter === 'template' ? 'default' : 'outline'}
          size="sm"
          onclick={() => (statusFilter = 'template')}
        >
          Templates
        </Button>
      {/if}
      <Button
        variant={statusFilter === 'instance' ? 'default' : 'outline'}
        size="sm"
        onclick={() => (statusFilter = 'instance')}
      >
        Instances
      </Button>
      <Button
        variant={statusFilter === 'closed' ? 'default' : 'outline'}
        size="sm"
        onclick={() => (statusFilter = 'closed')}
      >
        Closed
      </Button>
    </div>
    {#snippet actions()}
      {#if data.canCreatePoll}
        <Button size="sm" onclick={() => goto(`${basePath}/create`)}>+ Create Poll</Button>
      {/if}
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if loading}
      <PageState variant="loading" skeleton="table" />
    {:else if filteredPolls.length === 0}
      <PageState variant="empty" title="No polls found">
        {#if searchTerm || statusFilter !== 'all'}
          <Button
            variant="outline"
            size="sm"
            onclick={() => {
              searchTerm = '';
              statusFilter = 'all';
            }}
          >
            Clear filters
          </Button>
        {:else if data.canCreatePoll}
          <Button onclick={() => goto(`${basePath}/create`)}>Create your first poll</Button>
        {/if}
      </PageState>
    {:else}
      <!-- Native table: Table.Root wraps in an overflow container which would break the sticky header. -->
      <table class="w-full caption-bottom text-sm" data-guide="poll-list">
        <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
          <Table.Row>
            <Table.Head class="h-10 cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('name')}>
              Name {sortBy === 'name' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
            </Table.Head>
            <Table.Head class="h-10 cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('status')}>
              Status {sortBy === 'status' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
            </Table.Head>
            <Table.Head class="h-10 cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('endTime')}>
              End Time {sortBy === 'endTime' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
            </Table.Head>
            <Table.Head class="h-10 cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('votes')}>
              Votes {sortBy === 'votes' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
            </Table.Head>
            <Table.Head class="h-10 w-[140px]">Owner</Table.Head>
            <Table.Head class="h-10 w-[420px]">Actions</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each filteredPolls as poll (getPollId(poll))}
            {@const status = getStatus(poll)}
            <Table.Row class="cursor-pointer hover:bg-muted/50 {STATUS_ROW_CLASS[status.text] ?? ''}" onclick={() => viewPoll(getPollId(poll))}>
              <Table.Cell>
                <div class="flex flex-col gap-1">
                  <span class="font-semibold">{poll.name}</span>
                  {#if poll.description}
                    <span class="text-sm text-muted-foreground line-clamp-1">{poll.description}</span>
                  {/if}
                </div>
              </Table.Cell>
              <Table.Cell>
                <Badge variant={status.variant}>{status.text}</Badge>
              </Table.Cell>
              <Table.Cell class="tabular-nums">{formatEndTime(poll)}</Table.Cell>
              <Table.Cell class="tabular-nums">{getTotalVotes(poll)}</Table.Cell>
              <Table.Cell class="max-w-[140px]">
                <div class="flex items-center gap-2 min-w-0">
                  <Avatar class="h-8 w-8 flex-shrink-0">
                    {#if getOwnerAvatar(poll)}
                      <AvatarImage src={getOwnerAvatar(poll)} alt={getOwnerName(poll)} />
                    {/if}
                    <AvatarFallback>{getOwnerInitials(poll)}</AvatarFallback>
                  </Avatar>
                  <span class="text-sm truncate" title={getOwnerName(poll)}>{getOwnerName(poll)}</span>
                </div>
              </Table.Cell>
              <Table.Cell onclick={(e) => e.stopPropagation()}>
                <div class="flex gap-2 flex-wrap">
                  {#if poll.state === 'TEMPLATE'}
                    <Button
                      variant="outline"
                      size="sm"
                      onclick={(e) => copyLinkCommand(getPollId(poll), e)}
                      title="Copy /poll link command"
                      class={linkCopiedId === getPollId(poll) ? 'text-success border-success' : ''}
                    >
                      {#if linkCopiedId === getPollId(poll)}
                        <Check class="h-4 w-4 mr-1 transition-all" />
                        Copied!
                      {:else}
                        <Link2 class="h-4 w-4 mr-1" />
                        Link
                      {/if}
                    </Button>
                  {/if}
                  {#if canEditPoll(poll)}
                    {#if poll.state === 'INSTANCE'}
                      <Button
                        variant="outline"
                        size="sm"
                        onclick={async (e) => {
                          e.stopPropagation();
                          try {
                            const r = await fetch(`/api/poll-close`, {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ pollId: getPollId(poll) })
                            });
                            if (r.ok) await loadPollsData();
                          } catch (err) {
                            console.error('Close error:', err);
                          }
                        }}
                      >
                        Close
                      </Button>
                    {/if}
                    {#if poll.state !== 'CLOSED'}
                      <Button variant="outline" size="sm" onclick={() => goto(`${basePath}/${getPollId(poll)}/edit`)}>
                        Edit
                      </Button>
                    {/if}
                    {#if poll.state === 'TEMPLATE' || poll.state === 'CLOSED'}
                      <Button
                        variant="destructive"
                        size="sm"
                        onclick={() => handleDelete(poll)}
                        title="Delete"
                      >
                        <Trash2 class="h-4 w-4" />
                      </Button>
                    {/if}
                  {/if}
                  {#if poll.state === 'CLOSED'}
                    <Button
                      variant="outline"
                      size="sm"
                      onclick={(e) => {
                        e.stopPropagation();
                        window.open(`/api/poll-export?pollId=${getPollId(poll)}&format=csv`, '_blank');
                      }}
                    >
                      CSV
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onclick={(e) => {
                        e.stopPropagation();
                        window.open(`/api/poll-export?pollId=${getPollId(poll)}&format=json`, '_blank');
                      }}
                    >
                      JSON
                    </Button>
                  {/if}
                </div>
              </Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </table>
    {/if}
  </PageBody>
</Page>
