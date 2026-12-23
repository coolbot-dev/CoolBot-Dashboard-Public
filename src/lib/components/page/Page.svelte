<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '$lib/utils';

  let { class: className = '', children }: { class?: string; children?: Snippet } = $props();
</script>

<div class={cn('flex h-full min-h-0 min-w-0 flex-col bg-background', className)}>
  {@render children?.()}
</div>