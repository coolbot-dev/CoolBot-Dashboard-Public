<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '$lib/utils';

  let { class: className = '', children }: { class?: string; children?: Snippet } = $props();
</script>

<div
  class={cn(
    'flex shrink-0 items-center justify-end gap-2 border-t border-border bg-background px-4 py-2.5',
    className
  )}
>
  {@render children?.()}
</div>