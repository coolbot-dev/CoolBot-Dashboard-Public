<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Page, PageToolbar, PageBody, PageState } from '$lib/components/page';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { renderRichContent } from '$lib/utils/markdown';
  import { ArrowLeft, Pencil, Eye, Star } from 'lucide-svelte';
  import type { PageData } from './$types';
  /* Edra/Tiptap content styles so article view matches editor */
  import '$lib/components/edra/editor.css';
  import '$lib/components/edra/shadcn/style.css';

  interface TocEntry {
    id: string;
    text: string;
    level: number;
  }

  let { data }: { data: PageData } = $props();
  const serverId = $derived(data.serverId);
  const slugOrId = $derived(data.slugOrId);
  const canEdit = $derived(data.canEdit);
  const serverName = $derived((data as any).server?.object_name ?? (data as any).server?.name ?? 'KB');

  let article = $state<{
    id: string;
    slug: string;
    title: string;
    content: string;
    category?: string;
    order: number;
    viewCount?: number;
    averageRating?: number;
    ratingCount?: number;
    userRating?: number;
    ownerId?: string;
    owner?: { id: string; displayName?: string; avatarUrl?: string };
    tags?: string[];
    summary?: string;
    relatedArticleIds?: string[];
    relatedArticles?: { id?: string; slug: string; title: string }[];
  } | null>(null);
  let relatedSuggested = $state<{ id?: string; slug: string; title: string }[]>([]);
  let loading = $state(true);
  let error = $state('');
  let viewRecorded = $state(false);
  let ratingSubmitting = $state(false);
  let contentRef = $state<HTMLDivElement | null>(null);
  let toc = $state<TocEntry[]>([]);
  const articleHtml = $derived.by(() => renderRichContent(article?.content ?? '', { allowImages: true }));

  function slugifyHeading(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'section';
  }

  $effect(() => {
    if (!article?.content || !contentRef) return;
    tick().then(() => {
      const el = contentRef;
      if (!el) return;
      const headings = el.querySelectorAll('h1, h2, h3');
      const entries: TocEntry[] = [];
      const used = new Set<string>();
      headings.forEach((h, i) => {
        const text = (h.textContent || '').trim();
        if (!text) return;
        let id = slugifyHeading(text);
        while (used.has(id)) {
          id = id + '-' + (i + 1);
        }
        used.add(id);
        ;(h as HTMLElement).id = id;
        const level = h.tagName === 'H1' ? 1 : h.tagName === 'H2' ? 2 : 3;
        entries.push({ id, text, level });
      });
      toc = entries;
    });
  });

  async function loadArticle() {
    if (!serverId || !slugOrId) return;
    loading = true;
    error = '';
    try {
      const res = await fetch(`/api/guild-kb/${encodeURIComponent(slugOrId)}?guild=${serverId}`);
      const json = await res.json();
      if (!res.ok) {
        error = json.message || 'Article not found';
        article = null;
        return;
      }
      const d = json.data ?? json;
      article = {
        id: d.id,
        slug: d.slug,
        title: d.title ?? '',
        content: d.content ?? '',
        category: d.category,
        order: d.order ?? 0,
        viewCount: typeof d.viewCount === 'number' ? d.viewCount : 0,
        averageRating: d.averageRating,
        ratingCount: d.ratingCount ?? 0,
        userRating: d.userRating,
        ownerId: d.ownerId,
        owner: d.owner,
        tags: Array.isArray(d.tags) ? d.tags : undefined,
        summary: typeof d.summary === 'string' ? d.summary : undefined,
        relatedArticleIds: Array.isArray(d.relatedArticleIds) ? d.relatedArticleIds : undefined,
        relatedArticles: Array.isArray(d.relatedArticles) ? d.relatedArticles : undefined,
      };
      if (article && !viewRecorded) {
        try {
          await fetch(`/api/guild-kb/${encodeURIComponent(slugOrId)}/view?guild=${serverId}`, { method: 'POST' });
          viewRecorded = true;
          if (typeof article.viewCount === 'number') article = { ...article, viewCount: article.viewCount + 1 };
        } catch (_) {}
      }
      if (article) {
        try {
          const relRes = await fetch(`/api/guild-kb/${encodeURIComponent(slugOrId)}/related?guild=${serverId}&limit=5`);
          const relJson = await relRes.json();
          if (relRes.ok) relatedSuggested = Array.isArray(relJson.data) ? relJson.data : Array.isArray(relJson) ? relJson : [];
          else relatedSuggested = [];
        } catch (_) {
          relatedSuggested = [];
        }
      }
    } catch (e) {
      error = e instanceof Error ? e.message : 'Failed to load';
      article = null;
    } finally {
      loading = false;
    }
  }

  async function rate(r: number) {
    if (!article || ratingSubmitting) return;
    ratingSubmitting = true;
    try {
      const res = await fetch(`/api/guild-kb/${encodeURIComponent(slugOrId)}/rate?guild=${serverId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: r }),
      });
      const json = await res.json();
      if (res.ok) {
        const d = json.data ?? json;
        article = {
          ...article,
          userRating: r,
          averageRating: d.averageRating ?? article.averageRating,
          ratingCount: d.ratingCount ?? article.ratingCount ?? 0,
        };
      }
    } catch (_) {}
    finally {
      ratingSubmitting = false;
    }
  }

  onMount(() => {
    loadArticle();
  });
</script>

<svelte:head>
  <title>{article?.title ?? 'Article'} - Guild KB</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Button variant="ghost" size="icon" class="size-8" href="/u/{serverId}/kb" aria-label="Back to articles">
      <ArrowLeft class="h-4 w-4" />
    </Button>
    <nav class="flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-muted-foreground" aria-label="Breadcrumb">
      <a href="/u/{serverId}/kb" class="hover:text-foreground transition-colors">{serverName}</a>
      {#if article?.category}
        <span aria-hidden="true">/</span>
        <a href="/u/{serverId}/kb?category={encodeURIComponent(article.category)}" class="hover:text-foreground transition-colors">{article.category}</a>
      {/if}
      {#if article}
        <span aria-hidden="true">/</span>
        <span class="text-foreground font-medium truncate max-w-[200px] sm:max-w-none" title={article.title}>{article.title}</span>
      {/if}
    </nav>
    {#snippet actions()}
      {#if article && canEdit}
        <Button variant="outline" size="sm" onclick={() => goto(`/u/${serverId}/kb/${encodeURIComponent(slugOrId)}/edit`)}>
          <Pencil class="h-4 w-4 mr-2" />
          Edit
        </Button>
      {/if}
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if loading}
      <PageState variant="loading" skeleton="form" />
    {:else if error && !article}
      <PageState variant="error" title="Article unavailable" message={error} onRetry={loadArticle} />
    {:else if article}
      <article class="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 md:px-6">
        <div class="flex flex-wrap items-center gap-2">
          {#if article.category}
            <Badge variant="secondary">{article.category}</Badge>
          {/if}
          {#each article.tags ?? [] as tag (tag)}
            <Badge variant="outline">{tag}</Badge>
          {/each}
        </div>
        <div class="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
          {#if article.owner?.displayName || article.ownerId}
            <span class="flex items-center gap-2">
              <Avatar class="h-6 w-6">
                {#if article.owner?.avatarUrl}
                  <AvatarImage src={article.owner.avatarUrl} alt={article.owner.displayName ?? 'Owner'} />
                {/if}
                <AvatarFallback class="text-xs">
                  {(article.owner?.displayName ?? article.ownerId ?? '?')[0]?.toUpperCase() ?? '?'}
                </AvatarFallback>
              </Avatar>
              Owner: {article.owner?.displayName ?? article.ownerId}
            </span>
          {/if}
          {#if typeof article.viewCount === 'number'}
            <span class="flex items-center gap-1 tabular-nums">
              <Eye class="h-4 w-4" />
              {article.viewCount} view{article.viewCount === 1 ? '' : 's'}
            </span>
          {/if}
          <div class="flex items-center gap-2">
            <span class="flex items-center gap-0.5" role="group" aria-label="Rate this article">
              {#each [1, 2, 3, 4, 5] as star (star)}
                <button
                  type="button"
                  class="p-0.5 rounded hover:bg-muted disabled:opacity-50"
                  title="Rate {star} star(s)"
                  disabled={ratingSubmitting}
                  onclick={() => rate(star)}
                >
                  <Star
                    class="h-5 w-5 transition-colors {(article.userRating ?? 0) >= star ? 'fill-warning text-warning' : 'text-muted-foreground'}"
                  />
                </button>
              {/each}
            </span>
            {#if (article.ratingCount ?? 0) > 0}
              <span class="tabular-nums">
                {article.averageRating != null ? article.averageRating.toFixed(1) : '—'} ({(article.ratingCount ?? 0)} rating{(article.ratingCount ?? 0) === 1 ? '' : 's'})
              </span>
            {:else}
              <span>Rate this article</span>
            {/if}
          </div>
        </div>
        {#if article.summary}
          <div class="rounded-lg border border-border bg-muted/40 p-4">
            <p class="text-sm font-medium text-muted-foreground mb-1">Summary</p>
            <p class="text-sm">{article.summary}</p>
          </div>
        {/if}
        <div
          class="kb-article-content kb-article-content--edra tiptap ProseMirror max-w-none font-serif text-foreground"
          bind:this={contentRef}
        >
          {@html articleHtml || '<p></p>'}
        </div>
        {#if (article.relatedArticles?.length ?? 0) > 0 || relatedSuggested.length > 0}
          <div class="border-t border-border pt-6">
            <h3 class="mb-2 font-serif text-lg font-semibold">Related articles</h3>
            {#if (article.relatedArticles?.length ?? 0) > 0}
              <ul class="list-none space-y-1 mb-4">
                {#each article.relatedArticles ?? [] as ra (ra.slug)}
                  <li>
                    <a href="/u/{serverId}/kb/{encodeURIComponent(ra.slug)}" class="text-primary hover:underline">{ra.title}</a>
                  </li>
                {/each}
              </ul>
            {/if}
            {#if relatedSuggested.length > 0}
              <p class="text-sm text-muted-foreground mb-2">You might also like</p>
              <ul class="list-none space-y-1">
                {#each relatedSuggested as s (s.slug)}
                  <li>
                    <a href="/u/{serverId}/kb/{encodeURIComponent(s.slug)}" class="text-primary hover:underline">{s.title}</a>
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        {/if}
      </article>
    {/if}
  </PageBody>
</Page>

<style>
  /* Use only Edra/tiptap styles (no prose) so view matches editor. */
  :global(.kb-article-content--edra img) {
    max-width: 100%;
    height: auto;
    vertical-align: middle;
  }
  :global(.kb-article-content--edra a) {
    color: var(--color-primary, var(--primary));
    text-decoration: underline;
  }
  /* Task list checkboxes (read-only) */
  :global(.kb-article-content--edra input[type='checkbox']) {
    position: relative;
    top: 0;
    display: grid;
    place-content: center;
    width: 1.25rem;
    height: 1.25rem;
    margin: 0;
    appearance: none;
    cursor: default;
    pointer-events: none;
    background-color: transparent;
    border: 1px solid var(--border);
    border-radius: 0.25rem;
  }
  :global(.kb-article-content--edra input[type='checkbox']:checked) {
    background-color: var(--secondary-foreground);
  }
  :global(.kb-article-content--edra input[type='checkbox']::before) {
    width: 0.75rem;
    height: 0.75rem;
    padding: 0.25rem;
    color: var(--secondary);
    content: '';
    box-shadow: inset 1em 1em;
    clip-path: polygon(14% 44%, 0 65%, 50% 100%, 100% 16%, 80% 0%, 43% 62%);
    transform: scale(0);
    transform-origin: center;
  }
  :global(.kb-article-content--edra input[type='checkbox']:checked::before) {
    transform: scale(1);
  }
</style>
