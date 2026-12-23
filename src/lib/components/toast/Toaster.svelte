<script lang="ts">
  import { flip } from 'svelte/animate';
  import { fade, fly } from 'svelte/transition';
  import { toastManager } from '$lib/toast/toast.svelte';
  import ToastCard from './ToastCard.svelte';

  const reduceMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

<div
  role="region"
  aria-label="Notifications"
  class="pointer-events-none fixed right-4 top-[4.5rem] z-[100] flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col gap-2"
>
  {#each toastManager.items as item (item.id)}
    <div
      class="pointer-events-auto"
      animate:flip={{ duration: reduceMotion ? 0 : 200 }}
      in:fly={{ x: reduceMotion ? 0 : 24, duration: reduceMotion ? 0 : 180 }}
      out:fade={{ duration: reduceMotion ? 0 : 120 }}
    >
      <ToastCard {item} />
    </div>
  {/each}

  {#if toastManager.items.length > 0}
    <div
      class="pointer-events-auto flex items-center justify-between rounded-md border border-border bg-popover/95 px-3 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur"
    >
      <label class="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          class="size-3.5 accent-primary"
          checked={toastManager.keepUntilDismissed}
          onchange={(event) => toastManager.setKeepUntilDismissed(event.currentTarget.checked)}
        />
        Keep until dismissed
      </label>
      <button type="button" class="hover:text-foreground" onclick={() => toastManager.dismissAll()}>
        Clear all
      </button>
    </div>
  {/if}
</div>
