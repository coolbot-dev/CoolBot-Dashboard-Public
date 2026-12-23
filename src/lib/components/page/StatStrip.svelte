<script lang="ts">
  import type { Snippet } from 'svelte';

  type Columns = 2 | 3 | 4;
  const COLS: Record<Columns, string> = {
    2: 'md:grid-cols-2',
    3: 'md:grid-cols-3',
    4: 'md:grid-cols-4'
  };

  let { columns = 4, children }: { columns?: Columns; children?: Snippet } = $props();
</script>

<div
  class="grid grid-cols-2 gap-px overflow-hidden border-y border-border bg-border {COLS[columns]}"
>
  {@render children?.()}
</div>