<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '$lib/utils';

  let {
    class: className = '',
    children,
    actions
  }: { class?: string; children?: Snippet; actions?: Snippet } = $props();
</script>

<div
  class={cn(
    'flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-2',
    className
  )}
>
  <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">{@render children?.()}</div>
  {#if actions}
    <div class="flex shrink-0 items-center gap-2">{@render actions()}</div>
  {/if}
</div>