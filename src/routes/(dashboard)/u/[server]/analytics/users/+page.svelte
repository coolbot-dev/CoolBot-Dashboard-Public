<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { Page, PageToolbar, PageBody, PageFooter, PageState, Callout } from '$lib/components/page';
  import { Input } from '$lib/components/ui/input';
  import { Button } from '$lib/components/ui/button';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
  import { ChevronLeft, ChevronRight, Search, X } from 'lucide-svelte';
  import ResponsiveBrowseSection from '$lib/components/dashboard/ResponsiveBrowseSection.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  
  // Sorting state
  // When searching, default to 'relevance' to preserve backend match order
  // When not searching, default to 'score'
  let currentSort = $state(data.pagination?.sort || (data.search ? 'relevance' : 'score'));
  let currentOrder = $state(data.pagination?.order || 'desc');
  
  // Search state
  let searchTerm = $state($page.url.searchParams.get('search') || '');
  
  // Update sort to relevance when searching starts
  $effect(() => {
    if (searchTerm && currentSort === 'score') {
      currentSort = 'relevance';
    } else if (!searchTerm && currentSort === 'relevance') {
      currentSort = 'score';
    }
  });
  let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  
  // Loading state
  let isLoading = $state(false);

  // Reset loading state when data is available
  $effect(() => {
    if (data.usersData?.items && data.usersData.items.length > 0) {
      isLoading = false;
    }
  });

  function formatNumber(num: number): string {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  }

  function formatDate(dateString: string): string {
    const date = dateString.endsWith('Z') ? new Date(dateString) : new Date(dateString + 'T00:00:00Z');
    return date.toLocaleDateString();
  }

  function viewUserAnalytics(userId: string) {
    if (userId && data.serverId) {
      goto(`/u/${data.serverId}/members/${encodeURIComponent(userId)}?tab=activity`);
    }
  }

  // Pagination functions
  function goToPage(pageNum: number) {
    if (data.serverId) {
      isLoading = true;
      const url = new URL($page.url);
      url.searchParams.set('page', pageNum.toString());
      goto(url.toString());
    }
  }

  function goToNextPage() {
    if (data.usersData?.hasMore) {
      isLoading = true;
      goToPage((data.pagination?.currentPage || 1) + 1);
    }
  }

  function goToPreviousPage() {
    const currentPage = data.pagination?.currentPage || 1;
    if (currentPage > 1) {
      isLoading = true;
      goToPage(currentPage - 1);
    }
  }

  function updateSortParams(sort: string, order: string) {
    if (data.serverId) {
      isLoading = true;
      const url = new URL($page.url);
      url.searchParams.set('sort', sort);
      url.searchParams.set('order', order);
      url.searchParams.set('page', '1');
      goto(url.toString());
    }
  }

  // Search handling with debounce
  function handleSearchInput(event: Event) {
    const input = event.target as HTMLInputElement;
    searchTerm = input.value;
    
    // Clear existing timer
    if (searchDebounceTimer) {
      clearTimeout(searchDebounceTimer);
    }
    
    // Set new timer to search after 500ms of no typing
    searchDebounceTimer = setTimeout(() => {
      performSearch(searchTerm);
    }, 500);
  }

  async function performSearch(query: string) {
    if (data.serverId) {
      isLoading = true;
      const url = new URL($page.url);
      
      if (query.trim()) {
        url.searchParams.set('search', query.trim());
      } else {
        url.searchParams.delete('search');
      }
      
      // Reset to page 1 when searching
      url.searchParams.set('page', '1');
      
      // Use goto with options to prevent full page reload
      await goto(url.toString(), { 
        keepFocus: true, 
        noScroll: true,
        invalidateAll: true 
      });
    }
  }

  function clearSearch() {
    searchTerm = '';
    performSearch('');
  }

  // Calculate pagination info
  const currentPage = $derived(data.pagination?.currentPage || 1);
  const pageSize = $derived(data.pagination?.pageSize || 50);
  const total = $derived(data.usersData?.total || 0);
  const totalPages = $derived(Math.ceil(total / pageSize));
  const startItem = $derived((currentPage - 1) * pageSize + 1);
  const endItem = $derived(Math.min(currentPage * pageSize, total));
</script>

<svelte:head>
  <title>Users - Analytics - {(data.server as any)?.name || (data.server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Page>
  <PageToolbar>
    <div class="relative w-64 max-w-full">
      <Search class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="text"
        placeholder="Search users..."
        aria-label="Search users"
        value={searchTerm}
        oninput={handleSearchInput}
        class="h-8 pl-9 pr-9"
      />
      {#if searchTerm}
        <button
          type="button"
          aria-label="Clear search"
          onclick={clearSearch}
          class="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        >
          <X class="h-4 w-4" />
        </button>
      {/if}
    </div>
    <select
      bind:value={currentSort}
      aria-label="Sort by"
      onchange={() => updateSortParams(currentSort, currentOrder)}
      class="h-8 w-[180px] rounded-md border border-input bg-background px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      {#if searchTerm}
        <option value="relevance">Match Relevance</option>
      {/if}
      <option value="score">Engagement Score</option>
      <option value="messages">Messages/Day</option>
      <option value="voice">Voice Minutes/Day</option>
      <option value="updated">Last Updated</option>
    </select>
    <select
      bind:value={currentOrder}
      aria-label="Sort order"
      onchange={() => updateSortParams(currentSort, currentOrder)}
      class="h-8 w-[140px] rounded-md border border-input bg-background px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      <option value="desc">Descending</option>
      <option value="asc">Ascending</option>
    </select>
    {#if data.usersData?.items?.length}
      <span class="text-sm tabular-nums text-muted-foreground">
        {data.usersData.total || data.usersData.items.length} total{searchTerm ? ' (search results)' : ''}{#if searchTerm && data.usersData?.total >= pageSize}, top {pageSize} fuzzy matches{/if}
      </span>
    {/if}
  </PageToolbar>

  {#if data.usersError}
    <div class="px-4 pt-4 md:px-6">
      <Callout variant="danger">
        <span class="font-medium">Users data error:</span>
        {data.usersError}
      </Callout>
    </div>
  {/if}

  <PageBody width="full" flush>
    {#if isLoading && data.usersData?.items?.length}
      <PageState variant="loading" skeleton="table" />
    {:else if data.usersData?.items && data.usersData.items.length > 0}
      <!-- Users: cards when narrow, table when md+ -->
      <ResponsiveBrowseSection>
        {#snippet cards()}
          <div class="divide-y divide-border">
            {#each data.usersData.items as user (user.userId)}
              <button
                type="button"
                class="block w-full px-4 py-3 text-left transition-colors hover:bg-muted/40"
                onclick={() => viewUserAnalytics(user.userId)}
              >
                <div class="mb-3 flex items-start gap-3">
                  <Avatar class="h-11 w-11 shrink-0">
                    {#if user.member?.avatar_url}
                      <AvatarImage src={user.member.avatar_url} alt={user.member.user_name} />
                    {/if}
                    <AvatarFallback class="bg-primary text-primary-foreground">
                      {(user.member?.user_name || user.userId?.slice(-2) || 'U').slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div class="min-w-0 flex-1">
                    <div class="truncate font-medium text-foreground">
                      {user.member?.user_name || `User ${user.userId?.slice(-4) || 'Unknown'}`}
                    </div>
                    <div class="mt-0.5 text-xs tabular-nums text-muted-foreground">
                      Updated {user.lastUpdated ? formatDate(user.lastUpdated) : 'Never'}
                    </div>
                  </div>
                  <div class="shrink-0 text-right">
                    <span class="text-lg font-semibold tabular-nums">{(user.engagementScore || 0).toFixed(2)}</span>
                    <div class="text-[10px] uppercase tracking-wide text-muted-foreground">Score</div>
                  </div>
                </div>
                <dl class="grid grid-cols-2 gap-2 border-t border-border/60 pt-3 text-sm">
                  <div>
                    <dt class="text-xs text-muted-foreground">Messages/day</dt>
                    <dd class="font-medium tabular-nums">{(user.avgMessagesPerDay || 0).toFixed(2)}</dd>
                  </div>
                  <div>
                    <dt class="text-xs text-muted-foreground">Voice min/day</dt>
                    <dd class="font-medium tabular-nums">{(user.avgVoiceMinutesPerDay || 0).toFixed(1)}m</dd>
                  </div>
                </dl>
              </button>
            {/each}
          </div>
        {/snippet}
        {#snippet table()}
          <div class="[&>div]:overflow-visible">
          <Table>
            <TableHeader class="sticky top-0 z-10 bg-background">
              <TableRow>
                <TableHead class="pl-4">User</TableHead>
                <TableHead class="text-right">Engagement Score</TableHead>
                <TableHead class="text-right">Messages/Day</TableHead>
                <TableHead class="text-right">Voice Min/Day</TableHead>
                <TableHead class="pr-4 text-right">Last Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {#each data.usersData.items as user (user.userId)}
                <TableRow onclick={() => viewUserAnalytics(user.userId)} class="cursor-pointer hover:bg-muted/50">
                  <TableCell class="pl-4">
                    <div class="flex items-center gap-3">
                      <Avatar class="h-8 w-8">
                        {#if user.member?.avatar_url}
                          <AvatarImage src={user.member.avatar_url} alt={user.member.user_name} />
                        {/if}
                        <AvatarFallback class="bg-primary text-primary-foreground">
                          {(user.member?.user_name || user.userId?.slice(-2) || 'U').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div class="font-medium text-foreground">
                        {user.member?.user_name || `User ${user.userId?.slice(-4) || 'Unknown'}`}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell class="text-right font-medium tabular-nums">
                    {(user.engagementScore || 0).toFixed(2)}
                  </TableCell>
                  <TableCell class="text-right tabular-nums">
                    {(user.avgMessagesPerDay || 0).toFixed(2)}
                  </TableCell>
                  <TableCell class="text-right tabular-nums">
                    {(user.avgVoiceMinutesPerDay || 0).toFixed(1)}m
                  </TableCell>
                  <TableCell class="pr-4 text-right tabular-nums text-muted-foreground">
                    {user.lastUpdated ? formatDate(user.lastUpdated) : 'Never'}
                  </TableCell>
                </TableRow>
              {/each}
            </TableBody>
          </Table>
          </div>
        {/snippet}
      </ResponsiveBrowseSection>
    {:else if !data.usersError}
      {#if searchTerm}
        <PageState variant="empty" title="No results found" message={`No users match your search for "${searchTerm}".`}>
          <Button variant="outline" size="sm" onclick={clearSearch}>Clear Search</Button>
        </PageState>
      {:else}
        <PageState
          variant="empty"
          title="No users data"
          message="No user analytics data is available for this server yet."
        />
      {/if}
    {/if}
  </PageBody>

  <!-- Pagination Controls -->
  {#if data.usersData?.total > 0 && totalPages > 1 && !searchTerm}
    <PageFooter class="justify-between">
      <div class="text-sm tabular-nums text-muted-foreground">
        Showing {startItem}-{endItem} of {total} users
      </div>
      <div class="flex items-center gap-2">
        <Button variant="outline" size="sm" onclick={goToPreviousPage} disabled={currentPage <= 1}>
          <ChevronLeft class="mr-1 h-4 w-4" />
          Previous
        </Button>

        <div class="flex gap-1">
          {#each Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
            let startPage = Math.max(1, currentPage - 2);
            let endPage = Math.min(totalPages, startPage + 4);
            if (endPage - startPage < 4) {
              startPage = Math.max(1, endPage - 4);
            }
            return startPage + i;
          }).filter(pageNum => pageNum >= 1 && pageNum <= totalPages) as pageNum (pageNum)}
            <Button
              variant={currentPage === pageNum ? 'default' : 'outline'}
              size="sm"
              onclick={() => goToPage(pageNum)}
              class="min-w-[40px] tabular-nums"
            >
              {pageNum}
            </Button>
          {/each}
        </div>

        <Button
          variant="outline"
          size="sm"
          onclick={goToNextPage}
          disabled={!data.usersData?.hasMore && currentPage >= totalPages}
        >
          Next
          <ChevronRight class="ml-1 h-4 w-4" />
        </Button>
      </div>
    </PageFooter>
  {/if}
</Page>
