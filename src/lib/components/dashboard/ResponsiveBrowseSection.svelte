<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '$lib/utils.js';

  /** Narrow viewports: stacked cards or custom layout. */
  let {
    cards,
    table,
    class: className,
    /** When true, only the table snippet is shown (e.g. reorder mode). */
    forceTableOnly = false
  }: {
    cards: Snippet;
    table: Snippet;
    class?: string;
    forceTableOnly?: boolean;
  } = $props();
</script>

<div class={cn('responsive-browse-section', className)}>
  {#if forceTableOnly}
    {@render table()}
  {:else}
    <div class="md:hidden">{@render cards()}</div>
    <div class="hidden md:block">{@render table()}</div>
  {/if}
</div>
