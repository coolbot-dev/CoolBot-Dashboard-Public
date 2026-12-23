<script lang="ts">
  import { enhance } from '$app/forms';
  import { goto } from '$app/navigation';
  import { Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import * as Table from '$lib/components/ui/table';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Input } from '$lib/components/ui/input';
  import { Upload, Trash2, ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-svelte';
  import type { Timeline, SanitizedServer, UserPermissions } from '$lib/types.js';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: any } = $props();

  let { timelines, serverId, server, permissions, error } = $derived(data);
  let basePath = $derived('s');

  type SortColumn = 'name' | 'lastEvent' | 'id' | 'status';
  type SortDir = 'asc' | 'desc';
  let sortColumn = $state<SortColumn>('lastEvent');
  let sortDir = $state<SortDir>('desc');
  let searchTerm = $state('');
  let statusFilter = $state<'all' | 'active' | 'available' | 'deleted'>('available');

  let filteredTimelines = $derived.by(() => {
    let list = [...timelines];

    if (searchTerm.trim()) {
      const search = searchTerm.trim().toLowerCase();
      list = list.filter((timeline) =>
        (timeline.name ?? '').toLowerCase().includes(search) ||
        (timeline.snowflakeID ?? '').toLowerCase().includes(search)
      );
    }

    if (statusFilter !== 'all') {
      list = list.filter((timeline) => {
        if (statusFilter === 'active') return !timeline.deleted && !timeline.readOnly;
        if (statusFilter === 'available') return !timeline.deleted;
        if (statusFilter === 'deleted') return Boolean(timeline.deleted);
        return true;
      });
    }

    return list;
  });

  let sortedTimelines = $derived.by(() => {
    const list = [...filteredTimelines];
    const col = sortColumn;
    const dir = sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (col === 'name') {
        cmp = (a.name ?? '').localeCompare(b.name ?? '');
      } else if (col === 'id') {
        cmp = (a.snowflakeID ?? '').localeCompare(b.snowflakeID ?? '');
      } else if (col === 'lastEvent') {
        const ta = parseComplexTimestamp(a.lastEventTime ?? '')?.getTime() ?? 0;
        const tb = parseComplexTimestamp(b.lastEventTime ?? '')?.getTime() ?? 0;
        cmp = ta - tb;
      } else {
        // status: active (0) < readOnly (1) < deleted (2)
        const va = a.deleted ? 2 : a.readOnly ? 1 : 0;
        const vb = b.deleted ? 2 : b.readOnly ? 1 : 0;
        cmp = va - vb;
      }
      return cmp * dir;
    });
    return list;
  });

  function toggleSort(column: SortColumn) {
    if (sortColumn === column) {
      sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      sortColumn = column;
      sortDir = column === 'lastEvent' ? 'desc' : 'asc';
    }
  }
  
  function parseComplexTimestamp(timestamp: string): Date | null {
    try {
      const mainPart = timestamp.split('[')[0];
      const date = new Date(mainPart);
      if (isNaN(date.getTime())) {
        return null;
      }
      return date;
    } catch {
      return null;
    }
  }
  
  function formatDate(timestamp: string): string {
    try {
      const date = parseComplexTimestamp(timestamp);
      if (!date) return 'Invalid date';
      
      const now = new Date();
      const isToday = date.toDateString() === now.toDateString();
      
      if (isToday) {
        return date.toLocaleTimeString();
      } else {
        return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
      }
    } catch {
      return 'Invalid date';
    }
  }

  async function deleteTimeline(timelineId: string, event: Event) {
    event.preventDefault();
    event.stopPropagation();
    
    // TODO(ConfirmDialog): replace native confirm()
    if (!confirm('Are you sure you want to delete this timeline? This action cannot be undone.')) {
      return;
    }

    try {
      const formData = new FormData();
      formData.append('timelineId', timelineId);
      
      const response = await fetch(`?/delete`, {
        method: 'POST',
        body: formData
      });

      if (response.ok) {
        window.location.reload();
      } else {
        const result = await response.json();
        toast.error(`Failed to delete timeline: ${result.error || 'Unknown error'}`);
      }
    } catch (error) {
      toast.fail(error, 'Failed to delete timeline. Please try again.');
    }
  }
</script>

<svelte:head>
  <title>Timelines - Server {serverId}</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Input
      type="text"
      placeholder="Search by timeline name or ID..."
      bind:value={searchTerm}
      class="h-8 w-72 max-w-full"
      disabled={Boolean(error)}
    />
    <Button
      variant={statusFilter === 'all' ? 'default' : 'outline'}
      size="sm"
      onclick={() => (statusFilter = 'all')}
    >
      All
    </Button>
    <Button
      variant={statusFilter === 'available' ? 'default' : 'outline'}
      size="sm"
      onclick={() => (statusFilter = 'available')}
    >
      Not Deleted
    </Button>
    <Button
      variant={statusFilter === 'active' ? 'default' : 'outline'}
      size="sm"
      onclick={() => (statusFilter = 'active')}
    >
      Active
    </Button>
    <Button
      variant={statusFilter === 'deleted' ? 'default' : 'outline'}
      size="sm"
      onclick={() => (statusFilter = 'deleted')}
    >
      Deleted
    </Button>
    {#snippet actions()}
      <Button size="sm" onclick={() => goto(`/u/${serverId}/timeline/upload`)}>
        <Upload class="h-4 w-4 mr-2" />
        Upload Timelines
      </Button>
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if error}
      <PageState variant="error" title="Error loading timelines" message={error} onRetry={() => window.location.reload()} />
    {:else if filteredTimelines.length === 0}
      <PageState variant="empty" title="No timelines found" />
    {:else}
      <!-- Native table: Table.Root wraps in an overflow container which would break the sticky header. -->
      <table class="w-full caption-bottom text-sm">
        <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
          <Table.Row>
            <Table.Head class="h-10">
              <button
                type="button"
                class="flex items-center gap-1.5 font-medium hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring rounded px-1 -mx-1 cursor-pointer"
                onclick={() => toggleSort('name')}
              >
                Name
                {#if sortColumn === 'name'}
                  {#if sortDir === 'asc'}
                    <ArrowUp class="h-3.5 w-3.5 text-muted-foreground" />
                  {:else}
                    <ArrowDown class="h-3.5 w-3.5 text-muted-foreground" />
                  {/if}
                {:else}
                  <ArrowUpDown class="h-3.5 w-3.5 text-muted-foreground/50" />
                {/if}
              </button>
            </Table.Head>
            <Table.Head class="h-10 w-28">
              <button
                type="button"
                class="flex items-center gap-1.5 font-medium hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring rounded px-1 -mx-1 cursor-pointer"
                onclick={() => toggleSort('status')}
              >
                Status
                {#if sortColumn === 'status'}
                  {#if sortDir === 'asc'}
                    <ArrowUp class="h-3.5 w-3.5 text-muted-foreground" />
                  {:else}
                    <ArrowDown class="h-3.5 w-3.5 text-muted-foreground" />
                  {/if}
                {:else}
                  <ArrowUpDown class="h-3.5 w-3.5 text-muted-foreground/50" />
                {/if}
              </button>
            </Table.Head>
            <Table.Head class="h-10 w-40 hidden sm:table-cell">
              <button
                type="button"
                class="flex items-center gap-1.5 font-medium hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring rounded px-1 -mx-1 cursor-pointer"
                onclick={() => toggleSort('lastEvent')}
              >
                Last Event
                {#if sortColumn === 'lastEvent'}
                  {#if sortDir === 'asc'}
                    <ArrowUp class="h-3.5 w-3.5 text-muted-foreground" />
                  {:else}
                    <ArrowDown class="h-3.5 w-3.5 text-muted-foreground" />
                  {/if}
                {:else}
                  <ArrowUpDown class="h-3.5 w-3.5 text-muted-foreground/50" />
                {/if}
              </button>
            </Table.Head>
            <Table.Head class="h-10 w-32 hidden md:table-cell">
              <button
                type="button"
                class="flex items-center gap-1.5 font-medium hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring rounded px-1 -mx-1 cursor-pointer"
                onclick={() => toggleSort('id')}
              >
                ID
                {#if sortColumn === 'id'}
                  {#if sortDir === 'asc'}
                    <ArrowUp class="h-3.5 w-3.5 text-muted-foreground" />
                  {:else}
                    <ArrowDown class="h-3.5 w-3.5 text-muted-foreground" />
                  {/if}
                {:else}
                  <ArrowUpDown class="h-3.5 w-3.5 text-muted-foreground/50" />
                {/if}
              </button>
            </Table.Head>
            {#if permissions.manage}
              <Table.Head class="h-10 w-20"></Table.Head>
            {/if}
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each sortedTimelines as timeline (timeline.snowflakeID)}
            <Table.Row
              class="cursor-pointer hover:bg-muted/50 {timeline.deleted ? 'opacity-60' : ''}"
              role="button"
              tabindex={0}
              onclick={() => goto(`/u/${serverId}/timeline/${timeline.snowflakeID}`)}
              onkeydown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  goto(`/u/${serverId}/timeline/${timeline.snowflakeID}`);
                }
              }}
            >
              <Table.Cell class="font-medium">{timeline.name}</Table.Cell>
              <Table.Cell>
                <div class="flex flex-wrap gap-1">
                  {#if timeline.readOnly}
                    <Badge variant="muted" class="text-xs">Read Only</Badge>
                  {/if}
                  {#if timeline.deleted}
                    <Badge variant="danger" class="text-xs">DELETED</Badge>
                  {/if}
                  {#if !timeline.readOnly && !timeline.deleted}
                    <span class="text-muted-foreground text-xs">—</span>
                  {/if}
                </div>
              </Table.Cell>
              <Table.Cell class="text-sm tabular-nums hidden sm:table-cell">{formatDate(timeline.lastEventTime)}</Table.Cell>
              <Table.Cell class="font-mono text-[0.8125rem] text-muted-foreground hidden md:table-cell">{timeline.snowflakeID}</Table.Cell>
              {#if permissions.manage}
                <Table.Cell class="text-right" onclick={(e) => e.stopPropagation()}>
                  <Button
                    variant="ghost"
                    size="sm"
                    class="text-destructive hover:text-destructive hover:bg-destructive/10"
                    onclick={(e) => deleteTimeline(timeline.snowflakeID, e)}
                  >
                    <Trash2 class="h-4 w-4" />
                  </Button>
                </Table.Cell>
              {/if}
            </Table.Row>
          {/each}
        </Table.Body>
      </table>
    {/if}
  </PageBody>
</Page>
