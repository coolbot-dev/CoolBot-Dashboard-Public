<script lang="ts">
  import { ArrowLeft } from 'lucide-svelte';
  import { renderRichContent } from '$lib/utils/markdown';
  /* Tiptap/Edra content styles so article matches editor output (owner KB now uses GuildKbEditor) */
  import '$lib/components/edra/editor.css';

  let { data } = $props();
  const article = data?.article;

  const html = $derived.by(() => {
    const raw = article?.content ?? '';
    return renderRichContent(raw, { allowImages: true });
  });
</script>

<svelte:head>
  <title>{article?.title ?? 'Article'} - Knowledge Base</title>
</svelte:head>

<div class="container mx-auto p-6 max-w-7xl">
  <a
    href="/kb"
    class="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6"
  >
    <ArrowLeft class="h-4 w-4" />
    Back to Knowledge Base
  </a>

  {#if !article}
    <p class="text-muted-foreground">Article not found.</p>
  {:else}
    <article>
      <h1 class="text-3xl font-bold mb-6">{article.title}</h1>
      <div
        class="kb-article-content kb-article-content--edra tiptap ProseMirror prose prose-sm max-w-none text-foreground"
      >
        {@html html || '<p></p>'}
      </div>
    </article>
  {/if}
</div>

<style>
  /* Match guild KB article view: images, links, task lists (Tiptap output) */
  :global(.kb-article-content--edra img) {
    max-width: 100%;
    height: auto;
    vertical-align: middle;
  }
  :global(.kb-article-content--edra a) {
    color: var(--color-primary, var(--primary));
    text-decoration: underline;
  }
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
