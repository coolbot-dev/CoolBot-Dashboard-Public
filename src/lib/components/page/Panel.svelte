<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '$lib/utils';

  let {
    title,
    boxed = true,
    class: className = '',
    bodyClass = '',
    actions,
    children
  }: {
    title?: string;
    /** Bordered card surface (default). Set false for a flat section with a hairline header. */
    boxed?: boolean;
    class?: string;
    bodyClass?: string;
    actions?: Snippet;
    children?: Snippet;
  } = $props();
</script>

<section class={cn('min-w-0', boxed && 'rounded-lg border border-border bg-card', className)}>
  {#if title || actions}
    <div
      class={cn(
        'flex items-center justify-between gap-2 border-b border-border py-2.5',
        boxed && 'px-4'
      )}
    >
      {#if title}<h3 class="text-sm font-medium">{title}</h3>{/if}
      {#if actions}<div class="flex items-center gap-2">{@render actions()}</div>{/if}
    </div>
  {/if}
  <div class={cn(boxed ? 'p-4' : 'pt-4', bodyClass)}>{@render children?.()}</div>
</section>