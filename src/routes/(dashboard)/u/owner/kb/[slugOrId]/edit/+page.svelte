<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { Card, CardContent } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { ButtonGroup } from '$lib/components/ui/button-group';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Loader2, Trash2, Check, AlertCircle, PanelRightClose, PanelRight } from 'lucide-svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const slugOrId = $derived(data.slugOrId);
  const isCreate = $derived(data.isCreate === true);

  let article = $state<{
    id: string;
    slug: string;
    title: string;
    content: string;
    order: number;
  } | null>(data?.article ?? null);
  let title = $state(data?.article?.title ?? '');
  let slugOverride = $state(data?.article?.slug ?? '');
  let order = $state(data?.article?.order ?? 0);
  let editorRef = $state<any>(null);
  let GuildKbEditorComponent = $state<any>(null);
  let loading = $state(!(data?.isCreate) && !(data?.article));
  let saving = $state(false);
  let deleting = $state(false);
  let error = $state('');
  let showDeleteDialog = $state(false);
  let sidebarOpen = $state(true);
  let saveStatus: 'saved' | 'not-saved' | 'saving' = $state('saved');
  let lastSaveTime: Date | null = $state(null);
  let isInitialLoad = $state(true);

  const hasChanges = $derived.by(() => {
    if (!article && !isCreate) return false;
    if (isInitialLoad) return false;
    const currentContent = editorRef?.getHTML?.() ?? '';
    const expectedContent = article?.content ?? '';
    const sameContent = currentContent === expectedContent;
    const sameTitle = title === (article?.title ?? '');
    const sameSlug = slugOverride === (article?.slug ?? '');
    const sameOrder = order === (article?.order ?? 0);
    return !(sameContent && sameTitle && sameSlug && sameOrder);
  });

  const saveStatusText = $derived.by(() => {
    if (saveStatus === 'saving') return 'Saving...';
    if (saveStatus === 'saved' && lastSaveTime) return `Saved ${lastSaveTime.toLocaleTimeString()}`;
    if (saveStatus === 'saved') return 'No changes';
    if (saveStatus === 'not-saved') return 'Pending changes';
    return 'No changes';
  });

  $effect(() => {
    if (!article && !isCreate) return;
    if (saving || saveStatus === 'saving') return;
    if (hasChanges) {
      if (saveStatus === 'saved') saveStatus = 'not-saved';
    } else {
      saveStatus = 'saved';
    }
  });

  onMount(() => {
    import('$lib/components/GuildKbEditor.svelte').then((m) => {
      GuildKbEditorComponent = m.default;
    });
    if (isCreate) {
      loading = false;
      isInitialLoad = false;
      if (data.titleFromQuery) {
        try {
          title = decodeURIComponent(data.titleFromQuery);
        } catch (_) {
          title = data.titleFromQuery;
        }
      }
    } else if (article) {
      title = article.title;
      slugOverride = article.slug ?? '';
      order = article.order ?? 0;
      setTimeout(() => { isInitialLoad = false; }, 250);
    }
  });

  async function loadArticle() {
    if (!slugOrId || isCreate) return;
    loading = true;
    error = '';
    try {
      const res = await fetch(`/api/kb/${encodeURIComponent(slugOrId)}`);
      const json = await res.json();
      if (!res.ok) {
        error = json?.error?.message ?? json?.error ?? 'Article not found';
        article = null;
        return;
      }
      const d = json?.data ?? json;
      article = {
        id: d.id,
        slug: d.slug,
        title: d.title ?? '',
        content: d.content ?? '',
        order: d.order ?? 0,
      };
      title = article.title;
      slugOverride = article.slug ?? '';
      order = article.order ?? 0;
      saveStatus = 'saved';
      lastSaveTime = null;
      setTimeout(() => { isInitialLoad = false; }, 250);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Failed to load';
      article = null;
    } finally {
      loading = false;
    }
  }

  async function save() {
    if (!title.trim()) {
      error = 'Title is required';
      return;
    }
    if (!isCreate && !article) return;
    saving = true;
    error = '';
    try {
      const content = editorRef?.getHTML() ?? (article?.content ?? '');
      if (isCreate) {
        const res = await fetch('/api/kb', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            content,
            order: order ?? 0,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          error = json?.error?.message ?? json?.error ?? 'Failed to create article';
          return;
        }
        const newSlug = json?.data?.slug ?? json?.slug ?? json?.data?.id;
        if (newSlug) goto(`/u/owner/kb/${encodeURIComponent(newSlug)}/edit`);
        else goto('/u/owner/kb');
      } else {
        const res = await fetch(`/api/kb/${encodeURIComponent(slugOrId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            content,
            slug: slugOverride.trim() || undefined,
            order: order ?? 0,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          error = json?.error?.message ?? json?.error ?? 'Failed to update';
          return;
        }
        saveStatus = 'saved';
        lastSaveTime = new Date();
        const newSlug = json?.data?.slug ?? json?.slug;
        if (newSlug && newSlug !== slugOrId) goto(`/u/owner/kb/${encodeURIComponent(newSlug)}/edit`);
        else if (article) {
          article = {
            ...article,
            title: title.trim(),
            content,
            slug: newSlug ?? article.slug,
            order: order ?? 0,
          };
        }
      }
    } catch (e) {
      error = e instanceof Error ? e.message : 'Failed to save';
      saveStatus = 'not-saved';
    } finally {
      saving = false;
    }
  }

  async function deleteArticle() {
    if (!article) return;
    deleting = true;
    error = '';
    try {
      const res = await fetch(`/api/kb/${encodeURIComponent(slugOrId)}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json();
        error = json?.error?.message ?? json?.error ?? 'Delete failed';
        return;
      }
      goto('/u/owner/kb');
    } catch (e) {
      error = e instanceof Error ? e.message : 'Failed to delete';
    } finally {
      deleting = false;
    }
  }
</script>

<svelte:head>
  <title>{isCreate ? 'New article' : `Edit: ${article?.title ?? 'Article'}`} - KB - Owner</title>
</svelte:head>

<div class="flex flex-col h-full w-full overflow-hidden bg-background">
  {#if loading}
    <div class="flex items-center justify-center py-12">
      <Loader2 class="h-8 w-8 animate-spin text-muted-foreground" />
    </div>
  {:else if error && !article && !isCreate}
    <Card class="m-4 max-w-xl">
      <CardContent class="pt-6">
        <p class="text-destructive">{error}</p>
      </CardContent>
    </Card>
  {:else if isCreate || article}
    <header class="flex-shrink-0 flex items-center gap-4 border-b border-border bg-background px-4 py-3">
      <div class="flex items-center gap-2 text-sm text-muted-foreground flex-1 min-w-0">
        {#if saveStatus === 'saving'}
          <Loader2 class="h-4 w-4 animate-spin" />
        {:else if saveStatus === 'saved'}
          <Check class="h-4 w-4 text-green-600" />
        {:else if saveStatus === 'not-saved'}
          <AlertCircle class="h-4 w-4 text-amber-500" />
        {/if}
        <span>{saveStatusText}</span>
      </div>
      <Button size="sm" onclick={() => save()} disabled={saving}>
        {#if saving}<Loader2 class="h-4 w-4 mr-1 animate-spin" />{/if}
        Save
      </Button>
      <Button variant="outline" size="sm" onclick={() => goto('/u/owner/kb')}>Cancel</Button>
      <Button variant="ghost" size="sm" onclick={() => (sidebarOpen = !sidebarOpen)} title={sidebarOpen ? 'Close settings' : 'Open settings'}>
        {#if sidebarOpen}
          <PanelRightClose class="h-4 w-4 mr-1" />
          Settings
        {:else}
          <PanelRight class="h-4 w-4 mr-1" />
          Settings
        {/if}
      </Button>
      {#if !isCreate}
        <Button variant="destructive" size="sm" disabled={deleting} onclick={() => (showDeleteDialog = true)}>
          {#if deleting}<Loader2 class="h-4 w-4 mr-1 animate-spin" />{/if}
          <Trash2 class="h-4 w-4 mr-1" />
          Delete
        </Button>
        <Dialog.Root bind:open={showDeleteDialog}>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Delete article?</Dialog.Title>
              <Dialog.Description>This cannot be undone.</Dialog.Description>
            </Dialog.Header>
            <div class="flex justify-end gap-2 mt-4">
              <Button variant="outline" onclick={() => (showDeleteDialog = false)}>Cancel</Button>
              <Button variant="destructive" onclick={async () => { showDeleteDialog = false; await deleteArticle(); }}>Delete</Button>
            </div>
          </Dialog.Content>
        </Dialog.Root>
      {/if}
    </header>

    <div class="flex flex-1 min-h-0">
      <main class="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
        {#if error}
          <p class="text-sm text-destructive">{error}</p>
        {/if}
        <div class="grid gap-2">
          <Label for="title">Title</Label>
          <Input id="title" bind:value={title} placeholder="Article title" />
        </div>
        <div class="grid gap-2">
          <Label>Content</Label>
          {#if GuildKbEditorComponent}
            <GuildKbEditorComponent bind:this={editorRef} value={article?.content ?? ''} disabled={false} />
          {:else}
            <div class="min-h-[200px] rounded-md border border-input bg-muted/20 flex items-center justify-center text-muted-foreground">Loading editor…</div>
          {/if}
        </div>
      </main>

      <aside
        class="flex-shrink-0 border-l border-border bg-muted/20 overflow-y-auto transition-[width] duration-200 ease-out {sidebarOpen ? 'w-[380px]' : 'w-0 overflow-hidden'}"
        aria-hidden={!sidebarOpen}
      >
        <div class="w-[380px] h-full flex flex-col">
          <div class="flex items-center justify-between gap-2 p-3 border-b border-border">
            <span class="font-medium text-sm">Settings</span>
            <Button variant="ghost" size="sm" class="h-8 w-8 p-0" onclick={() => (sidebarOpen = false)} title="Close settings">
              <PanelRightClose class="h-4 w-4" />
            </Button>
          </div>
          <div class="p-4 space-y-6 overflow-y-auto flex-1">
            <section class="space-y-3">
              <h3 class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Article</h3>
              <div class="grid gap-2">
                <Label for="slug">URL slug</Label>
                <Input id="slug" bind:value={slugOverride} placeholder="Auto from title if blank" />
              </div>
              <div class="grid gap-2">
                <Label for="order">Order</Label>
                <Input id="order" type="number" bind:value={order} />
              </div>
            </section>
          </div>
        </div>
      </aside>
    </div>
  {/if}
</div>
