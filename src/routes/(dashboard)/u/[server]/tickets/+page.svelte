<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent } from '$lib/components/ui/card';
  import { Input } from '$lib/components/ui/input';
  import StatusBadge from '$lib/components/ui/status-badge.svelte';
  import * as Table from '$lib/components/ui/table';
  import { Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import ResponsiveBrowseSection from '$lib/components/dashboard/ResponsiveBrowseSection.svelte';
  import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
  import { ticketsStore, type TicketItem } from '$lib/stores/ticketsStore';
  import { RefreshCw, TicketCheck } from 'lucide-svelte';

  let { data = {} }: { data?: any } = $props();

  const serverId = $derived($page.params.server || data?.serverId || '');
  const basePath = $derived(`/u/${serverId}/tickets`);

  let active = $state<TicketItem[]>([]);
  let loading = $state(false);
  let revalidating = $state(false);
  let error = $state<string | null>(null);
  let actionTicketId = $state<string | null>(null);

  let search = $state('');
  let categoryFilter = $state('all');
  let statusFilter = $state('all');
  let handlerFilter = $state('all');

  onMount(() => {
    const unsub = ticketsStore.subscribe((state) => {
      active = state.active;
      loading = state.loading;
      revalidating = state.revalidating;
      error = state.error;
      actionTicketId = state.actionTicketId;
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
    Array.from(new Set(active.map((ticket) => ticket.categoryName || ticket.categorySlug).filter(Boolean))).sort()
  );

  const handlerOptions = $derived(
    Array.from(new Set(active.map((ticket) => ticket.handlerName).filter(Boolean))).sort()
  );

  const filteredTickets = $derived(
    active.filter((ticket) => {
      const haystack = `${ticket.initiatorName ?? ''} ${ticket.subject ?? ''} ${ticket.categoryName ?? ''} ${ticket.handlerName ?? ''}`.toLowerCase();
      const matchesSearch = !search.trim() || haystack.includes(search.trim().toLowerCase());
      const matchesCategory = categoryFilter === 'all' || (ticket.categoryName ?? ticket.categorySlug) === categoryFilter;
      const matchesStatus = statusFilter === 'all' || ticket.status === statusFilter;
      const matchesHandler =
        handlerFilter === 'all' ||
        (handlerFilter === 'unassigned' ? !ticket.handlerID : ticket.handlerName === handlerFilter);
      return matchesSearch && matchesCategory && matchesStatus && matchesHandler;
    })
  );

  const STATUS_LABEL: Record<string, string> = {
    WAITING_FIRST_RESPONSE: 'Awaiting first message',
    WAITING_USER_RESPONSE: 'Waiting on user',
    WAITING_STAFF_RESPONSE: 'Waiting on staff'
  };

  function statusLabel(status: string | undefined): string {
    return (status && STATUS_LABEL[status]) || status || '-';
  }

  function formatRelativeTime(ms: number | null | undefined): string {
    if (!ms) return 'No activity';
    const diff = Math.max(0, Date.now() - ms);
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }

  function isStale(ticket: TicketItem): boolean {
    return (Date.now() - (ticket.lastActivityAt ?? 0)) > 24 * 60 * 60 * 1000;
  }

  function openTicket(ticketId: string) {
    goto(`${basePath}/${ticketId}`);
  }

  async function takeTicket(event: MouseEvent, ticketId: string) {
    event.stopPropagation();
    if (!serverId) return;
    try {
      await ticketsStore.takeTicket(serverId, ticketId);
    } catch (error) {
      console.error(error);
    }
  }

  function reload() {
    if (serverId) void ticketsStore.loadTickets(serverId);
  }

  const selectClass = 'h-8 rounded-md border border-input bg-background px-2 text-sm';
</script>

<svelte:head>
  <title>Active tickets</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Input bind:value={search} class="h-8 w-64" placeholder="Search requester, subject, handler..." />
    <select bind:value={categoryFilter} class={selectClass} aria-label="Category">
      <option value="all">All categories</option>
      {#each categoryOptions as option}
        <option value={option}>{option}</option>
      {/each}
    </select>
    <select bind:value={statusFilter} class={selectClass} aria-label="Status">
      <option value="all">All statuses</option>
      <option value="WAITING_FIRST_RESPONSE">Awaiting first message</option>
      <option value="WAITING_STAFF_RESPONSE">Waiting on staff</option>
      <option value="WAITING_USER_RESPONSE">Waiting on user</option>
    </select>
    <select bind:value={handlerFilter} class={selectClass} aria-label="Handler">
      <option value="all">All handlers</option>
      <option value="unassigned">Unassigned</option>
      {#each handlerOptions as option}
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
    {#if loading && active.length === 0}
      <PageState variant="loading" skeleton="table" />
    {:else if error}
      <PageState variant="error" title="Ticket loading failed" message={error} onRetry={reload} />
    {:else if filteredTickets.length === 0}
      <PageState
        variant="empty"
        title={active.length === 0 ? 'No active tickets' : 'No tickets match the current filters'}
      />
    {:else}
      <ResponsiveBrowseSection>
        {#snippet cards()}
          <div class="space-y-3 p-4">
            {#each filteredTickets as ticket (ticket.snowflakeID)}
              <Card
                class="shadow-none overflow-hidden cursor-pointer hover:bg-muted/50"
                onclick={() => openTicket(ticket.snowflakeID)}
              >
                <CardContent class="p-4">
                  <div class="flex items-start justify-between gap-2 mb-2">
                    <span class="font-mono text-[0.8125rem] text-muted-foreground">#{ticket.number}</span>
                    <StatusBadge status={ticket.status} label={statusLabel(ticket.status)} />
                  </div>
                  <div class="font-medium line-clamp-2"><DiscordMentionText content={ticket.subject ?? '-'} tag="span" /></div>
                  <div class="mt-2 text-sm space-y-1 text-muted-foreground">
                    <div><span class="text-muted-foreground">Category: </span>{ticket.categoryName ?? ticket.categorySlug ?? '—'}</div>
                    <div><span class="text-muted-foreground">Requester: </span><span class="text-foreground">{ticket.initiatorName ?? '—'}</span></div>
                    <div class="flex flex-wrap items-center gap-2">
                      <span><span class="text-muted-foreground">Handler: </span>{ticket.handlerName ?? 'Unassigned'}</span>
                      {#if isStale(ticket)}
                        <Badge variant="warning">Stale</Badge>
                      {/if}
                    </div>
                    <div>Last activity: {formatRelativeTime(ticket.lastActivityAt)}</div>
                  </div>
                  <div class="flex flex-wrap justify-end gap-2 mt-3 pt-3 border-t border-border" onclick={(e) => e.stopPropagation()}>
                    {#if data?.canManageTickets && ticket.handlerID !== data?.currentUserDiscordId}
                      <Button
                        variant="outline"
                        size="sm"
                        onclick={(event) => takeTicket(event, ticket.snowflakeID)}
                        disabled={actionTicketId === ticket.snowflakeID}
                      >
                        <TicketCheck class="mr-2 h-4 w-4" />
                        Take
                      </Button>
                    {/if}
                    <Button variant="secondary" size="sm" onclick={() => openTicket(ticket.snowflakeID)}>
                      Open
                    </Button>
                  </div>
                </CardContent>
              </Card>
            {/each}
          </div>
        {/snippet}
        {#snippet table()}
          <table class="w-full caption-bottom text-sm">
            <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
              <Table.Row>
                <Table.Head class="h-9">#</Table.Head>
                <Table.Head class="h-9">Category</Table.Head>
                <Table.Head class="h-9">Requester</Table.Head>
                <Table.Head class="h-9">Subject</Table.Head>
                <Table.Head class="h-9">Status</Table.Head>
                <Table.Head class="h-9">Handler</Table.Head>
                <Table.Head class="h-9">Last activity</Table.Head>
                <Table.Head class="h-9 w-[180px] text-right">Actions</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each filteredTickets as ticket (ticket.snowflakeID)}
                <Table.Row class="cursor-pointer hover:bg-muted/50" onclick={() => openTicket(ticket.snowflakeID)}>
                  <Table.Cell class="font-mono text-[0.8125rem] tabular-nums text-muted-foreground">{ticket.number}</Table.Cell>
                  <Table.Cell>{ticket.categoryName ?? ticket.categorySlug ?? '-'}</Table.Cell>
                  <Table.Cell>{ticket.initiatorName ?? '-'}</Table.Cell>
                  <Table.Cell class="max-w-[240px] truncate"><DiscordMentionText content={ticket.subject ?? '-'} tag="span" class="truncate" /></Table.Cell>
                  <Table.Cell>
                    <StatusBadge status={ticket.status} label={statusLabel(ticket.status)} />
                  </Table.Cell>
                  <Table.Cell>
                    <div class="flex items-center gap-2">
                      <span>{ticket.handlerName ?? 'Unassigned'}</span>
                      {#if isStale(ticket)}
                        <Badge variant="warning">Stale</Badge>
                      {/if}
                    </div>
                  </Table.Cell>
                  <Table.Cell class="text-sm tabular-nums text-muted-foreground">
                    {formatRelativeTime(ticket.lastActivityAt)}
                  </Table.Cell>
                  <Table.Cell class="text-right">
                    <div class="flex justify-end gap-2">
                      {#if data?.canManageTickets && ticket.handlerID !== data?.currentUserDiscordId}
                        <Button
                          variant="outline"
                          size="sm"
                          onclick={(event) => takeTicket(event, ticket.snowflakeID)}
                          disabled={actionTicketId === ticket.snowflakeID}
                        >
                          <TicketCheck class="mr-2 h-4 w-4" />
                          Take
                        </Button>
                      {/if}
                      <Button variant="secondary" size="sm" onclick={(event) => { event.stopPropagation(); openTicket(ticket.snowflakeID); }}>
                        Open
                      </Button>
                    </div>
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </table>
        {/snippet}
      </ResponsiveBrowseSection>
    {/if}
  </PageBody>
</Page>
