<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '$lib/utils';

  let {
    side = 'left',
    mobile = 'hide',
    asideClass = '',
    aside,
    children
  }: {
    side?: 'left' | 'right';
    /** 'hide' drops the aside below md; 'stack' shows it above the main pane. */
    mobile?: 'hide' | 'stack';
    asideClass?: string;
    aside?: Snippet;
    children?: Snippet;
  } = $props();
</script>

<div
  class={cn(
    'flex min-h-0 flex-1 flex-col md:flex-row',
    side === 'right' && 'md:flex-row-reverse'
  )}
>
  <aside
    class={cn(
      'w-full shrink-0 overflow-y-auto border-border md:w-72 lg:w-80',
      mobile === 'hide' ? 'hidden md:block' : 'max-h-64 border-b md:max-h-none md:border-b-0',
      side === 'left' ? 'md:border-r' : 'md:border-l',
      asideClass
    )}
  >
    {@render aside?.()}
  </aside>
  <div class="min-h-0 min-w-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
    {@render children?.()}
  </div>
</div>