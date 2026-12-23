<script lang="ts">
  import type { PageData } from './$types';
  import { page } from '$app/state';
  import { DEFAULT_BRAND_NAME } from '$lib/config/brandConstants';
  import { renderRichContent } from '$lib/utils/markdown';
  /* Match dashboard article view styling for HTML content */
  import '$lib/components/edra/editor.css';
  import '$lib/components/edra/shadcn/style.css';

  let { data }: { data: PageData } = $props();
  const article = $derived(data.article);
  const guild = $derived(data.guild);
  const error = $derived(data.error);
  const guildId = $derived(data.guildId ?? '');
  const slugOrId = $derived(data.slugOrId ?? '');
  const theme = $derived(data.theme ?? 'light');
  const meta = $derived(data.meta ?? null);
  const articleHtml = $derived.by(() => renderRichContent(article?.content ?? '', { allowImages: true }));
  const brandName = $derived(page.data.site?.brandName ?? DEFAULT_BRAND_NAME);
</script>

<svelte:head>
  {#if meta}
    <title>{meta.title}</title>
    <meta name="description" content={meta.description} />
    <meta property="og:type" content="article" />
    <meta property="og:url" content={meta.url} />
    <meta property="og:site_name" content={brandName} />
    <meta property="og:title" content={meta.title} />
    <meta property="og:description" content={meta.description} />
    <meta property="og:image" content={meta.image} />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    {#if meta.publishedTime}
      <meta property="article:published_time" content={meta.publishedTime} />
    {/if}
    {#if meta.modifiedTime}
      <meta property="article:modified_time" content={meta.modifiedTime} />
    {/if}
  {:else}
    <title>{article?.title ?? 'Article'} — {guild?.name ?? 'KB'}</title>
  {/if}
</svelte:head>

<div class="embed-article-page">
  {#if error && !article}
    <p class="embed-message embed-error">{error}</p>
  {:else if article}
    <nav class="embed-breadcrumb" aria-label="Breadcrumb">
      <a href="/embed/{theme}/kb/{guildId}">{guild?.name ?? 'Knowledge Base'}</a>
      <span aria-hidden="true">/</span>
      <span class="embed-breadcrumb-current">{article.title}</span>
    </nav>

    <article class="embed-article-body">
      <h1 class="embed-article-title">{article.title}</h1>
      {#if article.category || (article.tags?.length ?? 0) > 0}
        <div class="embed-meta">
          {#if article.category}
            <span class="embed-badge">{article.category}</span>
          {/if}
          {#each article.tags ?? [] as tag (tag)}
            <span class="embed-badge embed-badge-outline">{tag}</span>
          {/each}
        </div>
      {/if}
      {#if article.summary}
        <div class="embed-summary">
          <p class="embed-summary-text">{article.summary}</p>
        </div>
      {/if}
      <div
        class="kb-article-content kb-article-content--edra tiptap ProseMirror embed-article-content"
      >
        {@html articleHtml || '<p></p>'}
      </div>
      {#if (article.relatedArticles?.length ?? 0) > 0}
        <div class="embed-related">
          <h3 class="embed-related-title">Related articles</h3>
          <ul class="embed-related-list">
            {#each article.relatedArticles ?? [] as ra (ra.slug)}
              <li>
                <a href="/embed/{theme}/kb/{guildId}/{encodeURIComponent(ra.slug)}" class="embed-related-link">{ra.title}</a>
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    </article>
  {/if}
</div>

<style>
  .embed-article-page {
    padding: 1rem 1.25rem;
    max-width: 48rem;
    margin: 0 auto;
  }
  .embed-message {
    padding: 1rem 0;
    font-size: 0.875rem;
  }
  .embed-error {
    color: hsl(var(--destructive));
  }
  .embed-breadcrumb {
    font-size: 0.875rem;
    color: hsl(var(--muted-foreground));
    margin-bottom: 1rem;
  }
  .embed-breadcrumb a {
    color: hsl(var(--muted-foreground));
    text-decoration: none;
  }
  .embed-breadcrumb a:hover {
    color: hsl(var(--primary));
    text-decoration: underline;
  }
  .embed-breadcrumb-current {
    color: hsl(var(--foreground));
    font-weight: 500;
  }
  .embed-article-body {
    padding-bottom: 2rem;
  }
  .embed-article-title {
    font-size: 1.5rem;
    font-weight: 600;
    margin-bottom: 0.75rem;
  }
  .embed-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }
  .embed-badge {
    font-size: 0.75rem;
    padding: 0.2rem 0.5rem;
    border-radius: 0.25rem;
    background: hsl(var(--muted));
    color: hsl(var(--muted-foreground));
  }
  .embed-badge-outline {
    background: transparent;
    border: 1px solid hsl(var(--border));
  }
  .embed-summary {
    padding: 0.75rem 1rem;
    background: hsl(var(--muted) / 0.4);
    border-radius: 0.5rem;
    margin-bottom: 1rem;
  }
  .embed-summary-text {
    font-size: 0.875rem;
    margin: 0;
    color: hsl(var(--muted-foreground));
  }
  .embed-article-content {
    max-width: none;
    color: hsl(var(--foreground));
  }
  .embed-related {
    margin-top: 2rem;
    padding-top: 1rem;
    border-top: 1px solid hsl(var(--border));
  }
  .embed-related-title {
    font-size: 0.875rem;
    font-weight: 600;
    margin-bottom: 0.5rem;
  }
  .embed-related-list {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .embed-related-link {
    color: hsl(var(--primary));
    text-decoration: underline;
    font-size: 0.875rem;
  }
  .embed-related-link:hover {
    text-decoration: none;
  }
  :global(.embed-article-content img) {
    max-width: 100%;
    height: auto;
    vertical-align: middle;
  }
  :global(.embed-article-content a) {
    color: hsl(var(--primary));
    text-decoration: underline;
  }
</style>
