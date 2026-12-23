<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    label,
    value,
    delta,
    children
  }: {
    label: string;
    value: string | number;
    delta?: string;
    children?: Snippet;
  } = $props();
</script>

<div class="bg-background px-1 py-4 md:px-4">
  <p class="text-xs text-muted-foreground">{label}</p>
  <p class="mt-1 font-serif text-2xl tabular-nums">{value}</p>
  {#if delta}<p class="mt-0.5 text-xs text-muted-foreground tabular-nums">{delta}</p>{/if}
  {@render children?.()}
</div>