<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Callout, Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import { ticketCategoriesStore } from '$lib/stores/ticketCategoriesStore';
  import * as Table from '$lib/components/ui/table';
  import { Edit, Layers3, MessageSquareText, Plus, ShieldCheck } from 'lucide-svelte';

  let { data = {} }: { data?: { serverId?: string; server?: any } } = $props();

  const serverId = $derived($page.params.server || data?.serverId || '');

  let categories = $state<any[]>([]);
  let loading = $state(false);
  let revalidating = $state(false);
  let error = $state<string | null>(null);
  /** Ticket category IDs used for Lifecycle → Config application flows only (not gate or general categories). */
  let lifecycleApplicationTicketCategoryIds = $state<Set<string>>(new Set());

  onMount(() => {
    const unsubscribe = ticketCategoriesStore.subscribe((state) => {
      categories = state.categories;
      loading = state.loading;
      revalidating = state.revalidating;
      error = state.error;
    });

    if (serverId) {
      void ticketCategoriesStore.loadCategories(serverId);
      void loadLifecycleApplicationTicketCategories();
    }

    return unsubscribe;
  });

  function normalizeCategoryId(raw: unknown): string | null {
    const s = String(raw ?? '').trim();
    return s || null;
  }

  async function loadLifecycleApplicationTicketCategories() {
    if (!serverId) return;
    try {
      const res = await fetch(
        `/api/lifecycle?path=${encodeURIComponent(`/guilds/${serverId}/lifecycle`)}`
      );
      if (!res.ok) return;
      const body = await res.json();
      const data = body?.data ?? body;
      const cfg = data?.config ?? {};
      const next = new Set<string>();

      const appIds: unknown[] = Array.isArray(cfg.applicationCategoryIds) ? cfg.applicationCategoryIds : [];
      for (const id of appIds) {
        const n = normalizeCategoryId(id);
        if (n) next.add(n);
      }

      lifecycleApplicationTicketCategoryIds = next;
    } catch {
      lifecycleApplicationTicketCategoryIds = new Set();
    }
  }

  const roleLookup = $derived.by((): Map<string, string> => {
    const map = new Map<string, string>();
    const entries = Array.isArray(data?.server?.roles) ? data.server.roles : [];
    for (const role of entries) {
      const id = String(role.id ?? role.object_id ?? '');
      const name = String(role.name ?? role.object_name ?? '');
      if (id && name) {
        map.set(id, name);
      }
    }
    return map;
  });

  const textChannelLookup = $derived.by((): Map<string, string> => {
    const map = new Map<string, string>();
    const entries = Array.isArray(data?.server?.textChannels) ? data.server.textChannels : [];
    for (const channel of entries) {
      const id = String(channel.id ?? channel.object_id ?? '');
      const name = String(channel.name ?? channel.object_name ?? '');
      if (id && name) {
        map.set(id, name);
      }
    }
    return map;
  });

  const categoryChannelLookup = $derived.by((): Map<string, string> => {
    const map = new Map<string, string>();
    const entries = Array.isArray(data?.server?.categoryChannels) ? data.server.categoryChannels : [];
    for (const channel of entries) {
      const id = String(channel.id ?? channel.object_id ?? '');
      const name = String(channel.name ?? channel.object_name ?? '');
      if (id && name) {
        map.set(id, name);
      }
    }
    return map;
  });

  /** Match lifecycle list entries whether the API exposes snowflakeID or id (same logical category). */
  function ticketCategoryIdCandidates(category: any): string[] {
    const out = new Set<string>();
    for (const key of ['snowflakeID', 'id'] as const) {
      const n = normalizeCategoryId(category?.[key]);
      if (n) out.add(n);
    }
    return [...out];
  }

  /** Hide only categories registered as lifecycle application flows (includes per-track flows). */
  const visibleCategories = $derived(
    categories.filter((category) => {
      const hidden = lifecycleApplicationTicketCategoryIds;
      return !ticketCategoryIdCandidates(category).some((id) => hidden.has(id));
    })
  );
  const hiddenLifecycleCount = $derived(categories.length - visibleCategories.length);

  const configuredCount = $derived(visibleCategories.filter((category) => isReady(category)).length);
  const livePanelCount = $derived(visibleCategories.filter((category) => !!category.creationMessageId).length);
  const needsPanelCount = $derived(
    visibleCategories.filter((category) => isReady(category) && !category.creationMessageId).length
  );

  function catId(category: any): string {
    return String(category?.snowflakeID ?? category?.id ?? '');
  }

  function isReady(category: any): boolean {
    return !!String(category?.name ?? '').trim() && !!category?.discordCategoryId;
  }

  function roleName(roleId: string | null | undefined): string {
    if (!roleId) return 'Uses global manager role';
    return roleLookup.get(String(roleId)) ?? `Role ${roleId}`;
  }

  function textChannelName(channelId: string | null | undefined): string {
    if (!channelId) return 'Uses global transcript channel';
    return textChannelLookup.get(String(channelId)) ?? `Channel ${channelId}`;
  }

  function categoryChannelName(channelId: string | null | undefined): string {
    if (!channelId) return 'Not set';
    return categoryChannelLookup.get(String(channelId)) ?? `Category ${channelId}`;
  }

  function openEdit(id: string) {
    goto(`/u/${serverId}/tickets/categories/${id}/edit`);
  }

  function openNew() {
    goto(`/u/${serverId}/tickets/categories/new/edit`);
  }
</script>

<svelte:head>
  <title>Ticket Categories</title>
</svelte:head>

<Page>
  <PageToolbar>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground tabular-nums">
      <span><span class="font-medium text-foreground">{visibleCategories.length}</span> categories</span>
      <span><span class="font-medium text-foreground">{configuredCount}</span> ready to use</span>
      <span>
        <span class="font-medium text-foreground">{livePanelCount}</span> live /
        <span class="font-medium text-foreground">{needsPanelCount}</span> ready to sync
      </span>
      {#if revalidating}
        <span class="text-xs">Refreshing live category updates...</span>
      {/if}
    </div>
    {#snippet actions()}
      <Button size="sm" onclick={openNew}>
        <Plus class="mr-2 h-4 w-4" />
        Add category
      </Button>
    {/snippet}
  </PageToolbar>

  {#if hiddenLifecycleCount > 0}
    <div class="shrink-0 border-b border-border p-3">
      <Callout variant="info">
        {hiddenLifecycleCount} lifecycle application flow categor{hiddenLifecycleCount === 1 ? 'y is' : 'ies are'} not listed here. Manage them under Lifecycle → Config.
      </Callout>
    </div>
  {/if}

  <PageBody width="full" flush>
    {#if loading && categories.length === 0}
      <PageState variant="loading" skeleton="table" />
    {:else if error}
      <PageState variant="error" title="Category loading failed" message={error} />
    {:else if visibleCategories.length === 0}
      <PageState
        variant="empty"
        title={categories.length > 0 && hiddenLifecycleCount === categories.length
          ? 'Every category is a lifecycle application flow'
          : 'No general ticket categories yet'}
        message={categories.length > 0 && hiddenLifecycleCount === categories.length
          ? 'Open Lifecycle → Applications to manage them.'
          : 'Create one to start routing tickets by category.'}
      >
        <Button size="sm" onclick={openNew}>Add category</Button>
      </PageState>
    {:else}
      <table class="w-full caption-bottom text-sm">
        <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
          <Table.Row>
            <Table.Head class="h-9">Category</Table.Head>
            <Table.Head class="h-9">Routing</Table.Head>
            <Table.Head class="h-9">Staff</Table.Head>
            <Table.Head class="h-9">Panel</Table.Head>
            <Table.Head class="h-9">State</Table.Head>
            <Table.Head class="h-9 w-[96px]"></Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each visibleCategories as category (catId(category))}
            <Table.Row>
              <Table.Cell>
                <div class="space-y-2">
                  <div class="font-medium">{category.name ?? 'Untitled category'}</div>
                  <div class="flex flex-wrap gap-1">
                    <Badge variant="outline" class="font-mono text-[0.8125rem] font-normal">{category.slug ?? 'no-slug'}</Badge>
                  </div>
                </div>
              </Table.Cell>
              <Table.Cell>
                <div class="flex items-center gap-2 text-sm">
                  <Layers3 class="h-4 w-4 text-muted-foreground" />
                  <span>{categoryChannelName(category.discordCategoryId)}</span>
                </div>
              </Table.Cell>
              <Table.Cell>
                <div class="space-y-2 text-sm">
                  <div class="flex items-center gap-2">
                    <ShieldCheck class="h-4 w-4 text-muted-foreground" />
                    <span>{roleName(category.managerRoleId)}</span>
                  </div>
                  <div class="text-xs text-muted-foreground">
                    Transcript: {textChannelName(category.transcriptChannelId)}
                  </div>
                </div>
              </Table.Cell>
              <Table.Cell>
                <div class="space-y-2 text-sm">
                  <Badge variant={category.creationMessageId ? 'success' : 'muted'}>
                    {category.creationMessageId ? 'Live panel' : 'Not posted'}
                  </Badge>
                  <div class="flex items-center gap-2 text-xs text-muted-foreground">
                    <MessageSquareText class="h-4 w-4" />
                    <span>
                      {category.creationMessageChannelId ? `#${textChannelName(category.creationMessageChannelId)}` : 'No live panel channel'}
                    </span>
                  </div>
                </div>
              </Table.Cell>
              <Table.Cell>
                <Badge variant={isReady(category) ? 'success' : 'warning'}>
                  {isReady(category) ? 'Ready' : 'Needs setup'}
                </Badge>
              </Table.Cell>
              <Table.Cell>
                <Button variant="ghost" size="sm" aria-label="Edit category" onclick={() => openEdit(catId(category))}>
                  <Edit class="h-4 w-4" />
                </Button>
              </Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </table>
    {/if}
  </PageBody>
</Page>