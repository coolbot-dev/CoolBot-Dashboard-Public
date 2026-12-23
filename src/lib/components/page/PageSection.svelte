<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title,
    description,
    children
  }: { title: string; description?: string; children?: Snippet } = $props();
</script>

<section
  class="grid gap-4 border-b border-border py-6 first:pt-0 last:border-b-0 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-10"
>
  <div>
    <h2 class="font-serif text-base font-semibold">{title}</h2>
    {#if description}
      <p class="mt-1 text-xs text-muted-foreground">{description}</p>
    {/if}
  </div>
  <div class="min-w-0 space-y-4">{@render children?.()}</div>
</section>