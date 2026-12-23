<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import * as Table from '$lib/components/ui/table';
  import { Input } from '$lib/components/ui/input';
  import { page } from '$app/stores';
  import { Plus, Pencil, FileText, ArrowUp, ArrowDown, GripVertical, Trash2, RotateCcw, FolderOpen, List, SlidersHorizontal } from 'lucide-svelte';
  import * as Popover from '$lib/components/ui/popover/index.js';
  import type { PageData } from './$types';
  import { Page, PageToolbar, PageBody, PageState } from '$lib/components/page';
  let { data }: { data: PageData } = $props();
  const serverId = $derived(data.serverId);
  const canEdit = $derived(data.canEdit);
  const categoryFromUrl = $derived.by(() => $page.url.searchParams.get('category') ?? '');
  const tagFromUrl = $derived.by(() => $page.url.searchParams.get('tag') ?? '');

  let articles = $state<Array<{
    id: string;
    slug: string;
    title: string;
    category?: string;
    order: number;
    published?: boolean;
    deletedAt?: number;
    ownerId?: string;
    owner?: { id: string; displayName?: string; avatarUrl?: string };
    tags?: string[];
  }>>([]);
  let loading = $state(true);
  let error = $state('');
  let searchTerm = $state('');
  let reorderMode = $state(false);
  let reorderSaving = $state(false);
  let trashMode = $state(false);
  let statusFilter = $state<'all' | 'published' | 'draft'>('all');
  let tagFilter = $state('');
  let searchMode = $state<'keyword' | 'vector' | 'both'>('both');
  let searchDebounceId = $state<ReturnType<typeof setTimeout> | null>(null);
  let restoring = $state(false);
  let purging = $state(false);
  let listViewMode = $state<'table' | 'folder'>('table');
  let categoriesList = $state<string[]>([]);

  async function loadArticles() {
    if (!serverId) return;
    loading = true;
    error = '';
    try {
      const query = searchTerm.trim();
      if (!trashMode && query) {
        const res = await fetch(
          `/api/guild-kb/search?guild=${serverId}&q=${encodeURIComponent(query)}&searchMode=${searchMode}&limit=50`
        );
        const json = await res.json();
        if (!res.ok) {
          error = json.message || 'Search failed';
          articles = [];
          return;
        }
        const raw = json.data ?? json;
        articles = Array.isArray(raw) ? raw : [];
      } else {
        let url = trashMode ? `/api/guild-kb?guild=${serverId}&trash=1` : `/api/guild-kb?guild=${serverId}`;
        if (!trashMode && (tagFromUrl || tagFilter)) {
          const tag = tagFromUrl || tagFilter;
          if (tag) url += `&tag=${encodeURIComponent(tag)}`;
        }
        const res = await fetch(url);
        const json = await res.json();
        if (!res.ok) {
          error = json.message || 'Failed to load articles';
          articles = [];
          return;
        }
        const raw = json.data ?? json;
        articles = Array.isArray(raw) ? raw : [];
        if (!trashMode) {
          try {
            const catRes = await fetch(`/api/guild-kb/categories?guild=${serverId}`);
            const catJson = await catRes.json();
            if (catRes.ok && Array.isArray(catJson.data)) categoriesList = catJson.data;
            else if (catRes.ok && Array.isArray(catJson)) categoriesList = catJson;
          } catch (_) {}
        }
      }
    } catch (e) {
      error = e instanceof Error ? e.message : 'Failed to load';
      articles = [];
    } finally {
      loading = false;
    }
  }

  function scheduleSearch() {
    if (searchDebounceId) clearTimeout(searchDebounceId);
    searchDebounceId = setTimeout(() => {
      loadArticles();
      searchDebounceId = null;
    }, 400);
  }

  onMount(() => {
    loadArticles();
  });

  const filteredArticles = $derived.by(() => {
    let list = articles;
    if (!trashMode && statusFilter !== 'all') {
      if (statusFilter === 'published') list = list.filter((a) => a.published !== false);
      else list = list.filter((a) => a.published === false);
    }
    if (categoryFromUrl) {
      list = list.filter((a) => (a.category ?? '') === categoryFromUrl);
    }
    if (tagFromUrl || tagFilter) {
      const tag = tagFromUrl || tagFilter;
      list = list.filter((a) => (a.tags ?? []).includes(tag));
    }
    return list;
  });

  const groupedByCategory = $derived.by(() => {
    const map = new Map<string, typeof filteredArticles>();
    for (const a of filteredArticles) {
      const cat = a.category?.trim() ?? '';
      const label = cat || 'Uncategorized';
      if (!map.has(label)) map.set(label, []);
      map.get(label)!.push(a);
    }
    const keys = [...map.keys()].sort((x, y) => (x === 'Uncategorized' ? 1 : y === 'Uncategorized' ? -1 : x.localeCompare(y)));
    return keys.map((k) => ({ category: k, articles: map.get(k)! }));
  });

  const hasActiveFilters = $derived(
    (!trashMode && statusFilter !== 'all') || !!categoryFromUrl || !!(tagFromUrl || tagFilter)
  );
  let filterPopoverOpen = $state(false);

  function setCategoryFilter(cat: string) {
    const params = new URLSearchParams($page.url.searchParams);
    if (cat) params.set('category', cat);
    else params.delete('category');
    goto(`/u/${serverId}/kb?${params.toString()}`, { replaceState: true });
  }

  function viewArticle(slug: string) {
    goto(`/u/${serverId}/kb/${encodeURIComponent(slug)}`);
  }

  function editArticle(slug: string, e: MouseEvent) {
    e.stopPropagation();
    goto(`/u/${serverId}/kb/${encodeURIComponent(slug)}/edit`);
  }

  async function moveOrder(index: number, direction: 'up' | 'down') {
    if (!canEdit || reorderSaving) return;
    const list = filteredArticles;
    const otherIndex = direction === 'up' ? index - 1 : index + 1;
    if (otherIndex < 0 || otherIndex >= list.length) return;
    const a = list[index];
    const b = list[otherIndex];
    // Use display index as order so reorder works even when all articles have order=0
    const aNewOrder = otherIndex;
    const bNewOrder = index;
    reorderSaving = true;
    try {
      const [resA, resB] = await Promise.all([
        fetch(`/api/guild-kb/${encodeURIComponent(a.slug)}?guild=${serverId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order: aNewOrder }),
        }),
        fetch(`/api/guild-kb/${encodeURIComponent(b.slug)}?guild=${serverId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order: bNewOrder }),
        }),
      ]);
      if (resA.ok && resB.ok) await loadArticles();
    } catch (_) {}
    reorderSaving = false;
  }

  async function restoreArticle(slug: string, e: MouseEvent) {
    e.stopPropagation();
    if (!canEdit || restoring) return;
    restoring = true;
    try {
      const res = await fetch(`/api/guild-kb/${encodeURIComponent(slug)}/restore?guild=${serverId}`, { method: 'POST' });
      if (res.ok) await loadArticles();
    } catch (_) {}
    restoring = false;
  }

  async function purgeArticle(slug: string, e: MouseEvent) {
    e.stopPropagation();
    if (!canEdit || purging) return;
    // TODO(ConfirmDialog)
    if (!confirm('Permanently delete this article? This cannot be undone.')) return;
    purging = true;
    try {
      const res = await fetch(`/api/guild-kb/${encodeURIComponent(slug)}?guild=${serverId}&purge=1`, { method: 'DELETE' });
      if (res.ok) await loadArticles();
    } catch (_) {}
    purging = false;
  }
</script>

<svelte:head>
  <title>Guild KB - Articles</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Input
      type="text"
      placeholder="Search by title or category..."
      bind:value={searchTerm}
      oninput={() => scheduleSearch()}
      class="h-8 w-full max-w-xs"
    />
    {#if !trashMode}
      <Popover.Root bind:open={filterPopoverOpen}>
        <Popover.Trigger>
          <Button
            variant={hasActiveFilters ? 'secondary' : 'outline'}
            size="sm"
            class="relative"
          >
            <SlidersHorizontal class="h-4 w-4 mr-2" />
            Filters
            {#if hasActiveFilters}
              <span class="ml-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-medium text-primary-foreground">
                *
              </span>
            {/if}
          </Button>
        </Popover.Trigger>
        <Popover.Content class="w-72 p-3" align="end">
          <div class="space-y-4">
            <div class="space-y-2">
              <span class="text-sm font-medium text-muted-foreground">Search mode</span>
              <select
                class="w-full border rounded-md px-3 py-2 text-sm bg-background"
                bind:value={searchMode}
                onchange={() => { if (searchTerm.trim()) loadArticles(); }}
              >
                <option value="both">Keyword + Semantic</option>
                <option value="keyword">Keyword only</option>
                <option value="vector">Semantic only</option>
              </select>
            </div>
            {#if canEdit}
              <div class="space-y-2">
                <span class="text-sm font-medium text-muted-foreground">Status</span>
                <div class="flex gap-2 flex-wrap">
                  <Button variant={statusFilter === 'all' ? 'default' : 'outline'} size="sm" onclick={() => (statusFilter = 'all')}>All</Button>
                  <Button variant={statusFilter === 'published' ? 'default' : 'outline'} size="sm" onclick={() => (statusFilter = 'published')}>Published</Button>
                  <Button variant={statusFilter === 'draft' ? 'default' : 'outline'} size="sm" onclick={() => (statusFilter = 'draft')}>Drafts</Button>
                </div>
              </div>
            {/if}
            {#if categoriesList.length > 0}
              <div class="space-y-2">
                <span class="text-sm font-medium text-muted-foreground">Category</span>
                <div class="flex gap-2 flex-wrap max-h-32 overflow-y-auto">
                  <Button variant={!categoryFromUrl ? 'default' : 'outline'} size="sm" onclick={() => setCategoryFilter('')}>All</Button>
                  {#each categoriesList as cat (cat)}
                    <Button variant={categoryFromUrl === cat ? 'default' : 'outline'} size="sm" onclick={() => setCategoryFilter(cat)}>{cat}</Button>
                  {/each}
                </div>
              </div>
            {/if}
            {#if hasActiveFilters}
              <Button variant="ghost" size="sm" class="w-full text-muted-foreground" onclick={() => { statusFilter = 'all'; setCategoryFilter(''); filterPopoverOpen = false; }}>
                Clear filters
              </Button>
            {/if}
          </div>
        </Popover.Content>
      </Popover.Root>
    {/if}
    {#if !trashMode && filteredArticles.length > 0}
      <div class="flex gap-1 border border-border rounded-md p-0.5" role="group" aria-label="View">
        <Button variant={listViewMode === 'table' ? 'secondary' : 'ghost'} size="sm" class="h-7 px-2" onclick={() => (listViewMode = 'table')} title="Table view">
          <List class="h-4 w-4" />
        </Button>
        <Button variant={listViewMode === 'folder' ? 'secondary' : 'ghost'} size="sm" class="h-7 px-2" onclick={() => (listViewMode = 'folder')} title="By folder">
          <FolderOpen class="h-4 w-4" />
        </Button>
      </div>
    {/if}
    {#snippet actions()}
      {#if canEdit}
        <Button variant={trashMode ? 'outline' : 'secondary'} size="sm" onclick={() => { trashMode = false; loadArticles(); }}>
          Articles
        </Button>
        <Button variant={trashMode ? 'secondary' : 'outline'} size="sm" onclick={() => { trashMode = true; loadArticles(); }}>
          <Trash2 class="h-4 w-4 mr-2" />
          Trash
        </Button>
        {#if !trashMode}
          <Button variant={reorderMode ? 'secondary' : 'outline'} size="sm" onclick={() => (reorderMode = !reorderMode)}>
            <GripVertical class="h-4 w-4 mr-2" />
            Reorder
          </Button>
        {/if}
        <Button size="sm" onclick={() => goto(`/u/${serverId}/kb/new/edit`)} disabled={trashMode}>
          <Plus class="h-4 w-4 mr-2" />
          New article
        </Button>
      {/if}
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if loading}
      <PageState variant="loading" skeleton="table" />
    {:else if error}
      <PageState variant="error" title="Could not load articles" message={error} onRetry={loadArticles} />
    {:else if filteredArticles.length === 0}
      <PageState
        variant="empty"
        title={searchTerm ? 'No articles match your search' : trashMode ? 'No articles in trash' : 'No articles yet'}
      >
        {#if searchTerm}
          <Button variant="outline" size="sm" onclick={() => (searchTerm = '')}>Clear search</Button>
        {:else if canEdit && !trashMode}
          <Button size="sm" onclick={() => goto(`/u/${serverId}/kb/new/edit`)}>
            <Plus class="h-4 w-4 mr-2" />
            Create first article
          </Button>
        {/if}
      </PageState>
    {:else if listViewMode === 'folder'}
      <div class="space-y-6 p-4 md:p-6">
        {#each groupedByCategory as { category, articles: groupArticles }}
          <section>
            <h2 class="mb-2 flex items-center gap-2 border-b border-border pb-2 font-serif text-base font-semibold">
              <FolderOpen class="h-4 w-4 text-muted-foreground" />
              {category}
            </h2>
            <ul class="space-y-1">
              {#each groupArticles as article (article.id)}
                <li>
                  <button
                    type="button"
                    class="flex items-center gap-2 w-full text-left rounded-md px-3 py-2 hover:bg-muted/50"
                    onclick={() => viewArticle(article.slug)}
                  >
                    <FileText class="h-4 w-4 text-muted-foreground shrink-0" />
                    <span class="font-medium">{article.title}</span>
                    {#if canEdit}
                      <span class="ml-auto flex gap-2">
                        <Button variant="ghost" size="sm" class="h-7" onclick={(e) => { e.stopPropagation(); editArticle(article.slug, e); }}>Edit</Button>
                      </span>
                    {/if}
                  </button>
                </li>
              {/each}
            </ul>
          </section>
        {/each}
      </div>
    {:else}
      <Table.Root>
        <Table.Header class="sticky top-0 z-10 bg-background">
          <Table.Row>
            {#if canEdit && reorderMode && !trashMode}
              <Table.Head class="w-[80px]">Order</Table.Head>
            {/if}
            <Table.Head>Title</Table.Head>
            <Table.Head>Category</Table.Head>
            <Table.Head>Tags</Table.Head>
            {#if canEdit && !trashMode}
              <Table.Head>Status</Table.Head>
            {/if}
            {#if canEdit}
              <Table.Head>Owner</Table.Head>
            {/if}
            {#if canEdit}
              <Table.Head class="w-[180px]">Actions</Table.Head>
            {/if}
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each filteredArticles as article, index (article.id)}
            <Table.Row
              class="cursor-pointer hover:bg-muted/50"
              onclick={() => !reorderMode && !trashMode && viewArticle(article.slug)}
            >
              {#if canEdit && reorderMode && !trashMode}
                <Table.Cell onclick={(e) => e.stopPropagation()} class="text-muted-foreground">
                  <div class="flex items-center gap-1">
                    <Button variant="ghost" size="icon" class="h-8 w-8" disabled={reorderSaving || index === 0} onclick={() => moveOrder(index, 'up')}>
                      <ArrowUp class="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" class="h-8 w-8" disabled={reorderSaving || index === filteredArticles.length - 1} onclick={() => moveOrder(index, 'down')}>
                      <ArrowDown class="h-4 w-4" />
                    </Button>
                    <span class="w-6 text-xs tabular-nums">{article.order}</span>
                  </div>
                </Table.Cell>
              {/if}
              <Table.Cell>
                <div class="flex items-center gap-2">
                  <FileText class="h-4 w-4 text-muted-foreground shrink-0" />
                  <span class="font-medium">{article.title}</span>
                </div>
              </Table.Cell>
              <Table.Cell>
                {#if article.category}
                  <Badge variant="secondary">{article.category}</Badge>
                {:else}
                  <span class="text-muted-foreground italic">—</span>
                {/if}
              </Table.Cell>
              <Table.Cell>
                {#if article.tags?.length}
                  <div class="flex flex-wrap gap-1">
                    {#each article.tags.slice(0, 3) as tag (tag)}
                      <Badge variant="outline" class="text-xs font-normal">{tag}</Badge>
                    {/each}
                    {#if (article.tags?.length ?? 0) > 3}
                      <span class="text-muted-foreground text-xs tabular-nums">+{(article.tags?.length ?? 0) - 3}</span>
                    {/if}
                  </div>
                {:else}
                  <span class="text-muted-foreground italic">—</span>
                {/if}
              </Table.Cell>
              {#if canEdit && !trashMode}
                <Table.Cell>
                  {#if article.published === false}
                    <Badge variant="muted">Draft</Badge>
                  {:else}
                    <Badge variant="success">Published</Badge>
                  {/if}
                </Table.Cell>
              {/if}
              {#if canEdit}
                <Table.Cell>
                  {#if article.owner?.displayName || article.ownerId}
                    <div class="flex items-center gap-2">
                      <Avatar class="h-7 w-7">
                        {#if article.owner?.avatarUrl}
                          <AvatarImage src={article.owner.avatarUrl} alt={article.owner.displayName ?? 'Owner'} />
                        {/if}
                        <AvatarFallback class="text-xs">
                          {(article.owner?.displayName ?? article.ownerId ?? '?')[0]?.toUpperCase() ?? '?'}
                        </AvatarFallback>
                      </Avatar>
                      {#if article.owner?.displayName}
                        <span class="text-sm">{article.owner.displayName}</span>
                      {:else}
                        <span class="font-mono text-[0.8125rem] text-muted-foreground">{article.ownerId}</span>
                      {/if}
                    </div>
                  {:else}
                    <span class="text-muted-foreground italic">—</span>
                  {/if}
                </Table.Cell>
              {/if}
              {#if canEdit}
                <Table.Cell onclick={(e) => e.stopPropagation()}>
                  {#if trashMode}
                    <div class="flex gap-2">
                      <Button variant="outline" size="sm" disabled={restoring} onclick={(e) => restoreArticle(article.slug, e)}>
                        <RotateCcw class="h-4 w-4 mr-1" />
                        Restore
                      </Button>
                      <Button variant="destructive" size="sm" disabled={purging} onclick={(e) => purgeArticle(article.slug, e)}>
                        Delete permanently
                      </Button>
                    </div>
                  {:else}
                    <div class="flex gap-2">
                      <Button variant="outline" size="sm" onclick={() => viewArticle(article.slug)}>View</Button>
                      <Button variant="outline" size="sm" onclick={(e) => editArticle(article.slug, e)}>
                        <Pencil class="h-4 w-4 mr-1" />
                        Edit
                      </Button>
                    </div>
                  {/if}
                </Table.Cell>
              {/if}
            </Table.Row>
          {/each}
        </Table.Body>
      </Table.Root>
    {/if}
  </PageBody>
</Page>
