<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import * as Table from '$lib/components/ui/table';
  import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
  import { ticketsStore, type TicketItem } from '$lib/stores/ticketsStore';
  import { RefreshCw } from 'lucide-svelte';

  let { data = {} }: { data?: any } = $props();

  const serverId = $derived($page.params.server || data?.serverId || '');
  const basePath = $derived(`/u/${serverId}/tickets`);

  let archived = $state<TicketItem[]>([]);
  let loading = $state(false);
  let revalidating = $state(false);
  let error = $state<string | null>(null);
  let search = $state('');
  let categoryFilter = $state('all');

  onMount(() => {
    const unsub = ticketsStore.subscribe((state) => {
      archived = state.archived;
      loading = state.loading;
      revalidating = state.revalidating;
      error = state.error;
    });
    if (serverId) void ticketsStore.loadTickets(serverId);
    return unsub;
  });

  $effect(() => {
    if (serverId) {
      void ticketsStore.loadTickets(serverId);
    }
  });

  const categoryOptions = $derived(
    Array.from(new Set(archived.map((ticket) => ticket.categoryName || ticket.categorySlug).filter(Boolean))).sort()
  );

  const filteredTickets = $derived(
    archived.filter((ticket) => {
      const haystack = `${ticket.initiatorName ?? ''} ${ticket.subject ?? ''} ${ticket.closeReason ?? ''}`.toLowerCase();
      const matchesSearch = !search.trim() || haystack.includes(search.trim().toLowerCase());
      const matchesCategory = categoryFilter === 'all' || (ticket.categoryName ?? ticket.categorySlug) === categoryFilter;
      return matchesSearch && matchesCategory;
    })
  );

  function reload() {
    if (serverId) void ticketsStore.loadTickets(serverId);
  }

  function formatDate(ms: number | null | undefined): string {
    if (!ms) return '-';
    return new Date(ms).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatRelativeTime(ms: number | null | undefined): string {
    if (!ms) return '-';
    const diff = Math.max(0, Date.now() - ms);
    const hours = Math.floor(diff / 3600000);
    if (hours < 1) return 'Just now';
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }
</script>

<svelte:head>
  <title>Archived tickets</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Input bind:value={search} class="h-8 w-64" placeholder="Search requester, subject, reason..." />
    <select bind:value={categoryFilter} class="h-8 rounded-md border border-input bg-background px-2 text-sm" aria-label="Category">
      <option value="all">All categories</option>
      {#each categoryOptions as option}
        <option value={option}>{option}</option>
      {/each}
    </select>
    {#snippet actions()}
      {#if revalidating}
        <span class="text-xs text-muted-foreground">Refreshing live ticket data...</span>
      {/if}
      <Button variant="outline" size="sm" onclick={reload} disabled={loading}>
        <RefreshCw class="mr-2 h-4 w-4" />
        Refresh
      </Button>
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if loading && archived.length === 0}
      <PageState variant="loading" skeleton="table" />
    {:else if error}
      <PageState variant="error" title="Ticket loading failed" message={error} onRetry={reload} />
    {:else if filteredTickets.length === 0}
      <PageState
        variant="empty"
        title={archived.length === 0 ? 'No archived tickets' : 'No archived tickets match the current filters'}
      />
    {:else}
      <table class="w-full caption-bottom text-sm">
        <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
          <Table.Row>
            <Table.Head class="h-9">#</Table.Head>
            <Table.Head class="h-9">Category</Table.Head>
            <Table.Head class="h-9">Requester</Table.Head>
            <Table.Head class="h-9">Handler</Table.Head>
            <Table.Head class="h-9">Last activity</Table.Head>
            <Table.Head class="h-9">Closed</Table.Head>
            <Table.Head class="h-9">Reason</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each filteredTickets as ticket (ticket.snowflakeID)}
            <Table.Row class="cursor-pointer hover:bg-muted/50" onclick={() => goto(`${basePath}/${ticket.snowflakeID}`)}>
              <Table.Cell class="font-mono text-[0.8125rem] tabular-nums text-muted-foreground">{ticket.number}</Table.Cell>
              <Table.Cell>{ticket.categoryName ?? ticket.categorySlug ?? '-'}</Table.Cell>
              <Table.Cell>{ticket.initiatorName ?? '-'}</Table.Cell>
              <Table.Cell>{ticket.handlerName ?? 'Unassigned'}</Table.Cell>
              <Table.Cell class="text-sm tabular-nums text-muted-foreground">{formatRelativeTime(ticket.lastActivityAt)}</Table.Cell>
              <Table.Cell class="text-sm tabular-nums text-muted-foreground">{formatDate(ticket.closedAt)}</Table.Cell>
              <Table.Cell class="max-w-[280px] truncate"><DiscordMentionText content={ticket.closeReason ?? ticket.subject ?? '-'} tag="span" class="truncate" /></Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </table>
    {/if}
  </PageBody>
</Page>