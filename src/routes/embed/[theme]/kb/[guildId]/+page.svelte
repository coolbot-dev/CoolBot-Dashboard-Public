<script lang="ts">
  import type { PageData } from './$types';
  import { page } from '$app/state';
  import { DEFAULT_BRAND_NAME } from '$lib/config/brandConstants';

  let { data }: { data: PageData } = $props();
  const brandName = $derived(page.data.site?.brandName ?? DEFAULT_BRAND_NAME);
  const guild = $derived(data.guild);
  const articles = $derived(data.articles ?? []);
  const error = $derived(data.error);
  const guildId = $derived(data.guildId ?? '');
  const theme = $derived(data.theme ?? 'light');
  const meta = $derived(data.meta ?? null);
</script>

<svelte:head>
  {#if meta}
    <title>{meta.title}</title>
    <meta name="description" content={meta.description} />
    <meta property="og:type" content="website" />
    <meta property="og:url" content={meta.url} />
    <meta property="og:site_name" content={brandName} />
    <meta property="og:title" content={meta.title} />
    <meta property="og:description" content={meta.description} />
    <meta property="og:image" content={meta.image} />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
  {:else}
    <title>{brandName} Knowledge Base</title>
  {/if}
</svelte:head>

<div class="embed-kb-list">
  {#if error && !guild}
    <p class="embed-message embed-error">{error}</p>
  {:else if error}
    <p class="embed-message embed-error">{error}</p>
  {:else if articles.length === 0}
    <p class="embed-message text-muted-foreground">No public articles yet.</p>
  {:else}
    <table class="embed-table">
      <thead>
        <tr>
          <th class="embed-th embed-th-title">Title</th>
          <th class="embed-th embed-th-category">Category</th>
          <th class="embed-th embed-th-tags">Tags</th>
        </tr>
      </thead>
      <tbody>
        {#each articles as art (art.id ?? art.slug)}
          <tr>
            <td class="embed-td">
              <a href="/embed/{theme}/kb/{guildId}/{encodeURIComponent(art.slug ?? art.id)}" class="embed-article-link">{art.title ?? art.slug}</a>
            </td>
            <td class="embed-td embed-td-category">{art.category ?? '—'}</td>
            <td class="embed-td embed-td-tags">{(art.tags && art.tags.length) ? art.tags.join(', ') : '—'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

<style>
  .embed-kb-list {
    padding: 1rem 1.25rem;
    width: 100%;
    max-width: 64rem;
    margin: 0 auto;
  }
  .embed-message {
    padding: 1rem 0;
    font-size: 0.875rem;
  }
  .embed-error {
    color: hsl(var(--destructive));
  }
  .embed-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.875rem;
  }
  .embed-th {
    text-align: left;
    padding: 0.5rem 0.75rem;
    font-weight: 600;
    color: hsl(var(--muted-foreground));
    border-bottom: 1px solid hsl(var(--border));
  }
  .embed-th-title {
    min-width: 12rem;
  }
  .embed-th-category {
    width: 8rem;
  }
  .embed-td {
    padding: 0.625rem 0.75rem;
    border-bottom: 1px solid hsl(var(--border));
    vertical-align: top;
  }
  .embed-td-category,
  .embed-td-tags {
    color: hsl(var(--muted-foreground));
    font-size: 0.8125rem;
  }
  .embed-article-link {
    text-decoration: none;
    color: hsl(var(--foreground));
    font-weight: 500;
  }
  .embed-article-link:hover {
    color: hsl(var(--primary));
    text-decoration: underline;
  }
</style>
