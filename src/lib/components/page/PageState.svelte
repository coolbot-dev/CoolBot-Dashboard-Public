<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import { Button } from '$lib/components/ui/button';

  type Variant = 'loading' | 'empty' | 'error';
  type SkeletonKind = 'table' | 'cards' | 'form';

  let {
    variant,
    title,
    message,
    skeleton = 'table',
    onRetry,
    children
  }: {
    variant: Variant;
    title?: string;
    message?: string;
    skeleton?: SkeletonKind;
    onRetry?: () => void;
    children?: Snippet;
  } = $props();
</script>

{#if variant === 'loading'}
  <div class="w-full space-y-2 p-4 md:p-6" aria-busy="true" aria-live="polite">
    <span class="sr-only">Loading</span>
    {#if skeleton === 'table'}
      <Skeleton class="h-9 w-full" />
      {#each Array(8) as _, i (i)}
        <Skeleton class="h-10 w-full opacity-70" />
      {/each}
    {:else if skeleton === 'cards'}
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {#each Array(6) as _, i (i)}
          <Skeleton class="h-28 w-full" />
        {/each}
      </div>
    {:else}
      <div class="mx-auto max-w-3xl space-y-8">
        {#each Array(4) as _, i (i)}
          <div class="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-10">
            <Skeleton class="h-5 w-32" />
            <Skeleton class="h-24 w-full" />
          </div>
        {/each}
      </div>
    {/if}
  </div>
{:else}
  <div
    class="flex h-full min-h-[16rem] flex-col items-center justify-center gap-3 p-6 text-center"
    role={variant === 'error' ? 'alert' : 'status'}
  >
    <h2 class="font-serif text-lg font-semibold {variant === 'error' ? 'text-danger' : ''}">
      {title ?? (variant === 'error' ? 'Something went wrong' : 'Nothing here yet')}
    </h2>
    {#if message}
      <p class="max-w-md text-sm text-muted-foreground">{message}</p>
    {/if}
    {#if variant === 'error' && onRetry}
      <Button variant="outline" size="sm" onclick={onRetry}>Retry</Button>
    {/if}
    {@render children?.()}
  </div>
{/if}