<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '$lib/utils';

  type Width = 'full' | 'wide' | 'narrow';
  const WIDTH: Record<Width, string> = { full: '', wide: 'max-w-[1600px]', narrow: 'max-w-4xl' };

  let {
    width = 'wide',
    scroll = true,
    flush = false,
    class: className = '',
    children
  }: {
    width?: Width;
    scroll?: boolean;
    flush?: boolean;
    class?: string;
    children?: Snippet;
  } = $props();
</script>

<div
  class={cn(
    'min-h-0 flex-1',
    scroll ? 'overflow-y-auto [scrollbar-gutter:stable]' : 'overflow-hidden'
  )}
>
  <div
    class={cn(
      'mx-auto w-full',
      WIDTH[width],
      !flush && 'space-y-6 p-4 md:p-6',
      !scroll && 'h-full',
      className
    )}
  >
    {@render children?.()}
  </div>
</div>