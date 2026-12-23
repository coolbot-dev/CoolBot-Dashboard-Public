<script lang="ts">
    import { AlertTriangle, CheckCircle2, Info, Loader2, OctagonAlert, Pin, PinOff, X } from 'lucide-svelte';
  import { toastManager, type ToastItem, type ToastType } from '$lib/toast/toast.svelte';

  let { item }: { item: ToastItem } = $props();

  interface TypeStyle {
    icon: typeof Info;
    stripe: string;
    iconClass: string;
    role: 'alert' | 'status';
  }

  const STYLES: Record<ToastType, TypeStyle> = {
    success: { icon: CheckCircle2, stripe: 'bg-success', iconClass: 'text-success', role: 'status' },
    info: { icon: Info, stripe: 'bg-info', iconClass: 'text-info', role: 'status' },
    warning: { icon: AlertTriangle, stripe: 'bg-warning', iconClass: 'text-warning', role: 'status' },
    error: { icon: OctagonAlert, stripe: 'bg-danger', iconClass: 'text-danger', role: 'alert' },
    loading: {
      icon: Loader2,
      stripe: 'bg-muted-foreground',
      iconClass: 'text-muted-foreground animate-spin',
      role: 'status'
    }
  };

  const style = $derived(STYLES[item.type]);
  const Icon = $derived(style.icon);
  const duration = $derived(toastManager.effectiveDuration(item));

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') toastManager.dismiss(item.id);
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  role={style.role}
  class="relative overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-lg"
  onmouseenter={() => toastManager.pause(item.id)}
  onmouseleave={() => toastManager.resume(item.id)}
  onfocusin={() => toastManager.pause(item.id)}
  onfocusout={() => toastManager.resume(item.id)}
  onkeydown={handleKeydown}
>
  <span class="absolute inset-y-0 left-0 w-[3px] {style.stripe}" aria-hidden="true"></span>

  <div class="flex items-start gap-3 py-3 pl-4 pr-2">
    <Icon class="mt-0.5 size-4 shrink-0 {style.iconClass}" />

    <div class="min-w-0 flex-1">
      <p class="break-words text-sm font-medium leading-5">
        {item.message}
        {#if item.count > 1}
          <span class="ml-1 rounded bg-muted px-1 text-xs font-normal text-muted-foreground tabular-nums">
            x{item.count}
          </span>
        {/if}
      </p>
      {#if item.description}
        <p class="mt-0.5 break-words text-xs text-muted-foreground">{item.description}</p>
      {/if}
      {#if item.action}
        <button
          type="button"
          class="mt-1.5 text-xs font-medium underline underline-offset-2 hover:text-foreground"
          onclick={() => {
            item.action?.onClick();
            toastManager.dismiss(item.id);
          }}
        >
          {item.action.label}
        </button>
      {/if}
    </div>

    <div class="flex shrink-0 items-center">
      {#if item.type !== 'loading'}
        <button
          type="button"
          class="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground {item.pinned
            ? 'text-foreground'
            : ''}"
          aria-label={item.pinned ? 'Unpin notification' : 'Keep notification until dismissed'}
          aria-pressed={item.pinned}
          onclick={() => toastManager.togglePin(item.id)}
        >
          {#if item.pinned}<PinOff class="size-3.5" />{:else}<Pin class="size-3.5" />{/if}
        </button>
      {/if}
      <button
        type="button"
        class="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        aria-label="Dismiss notification"
        onclick={() => toastManager.dismiss(item.id)}
      >
        <X class="size-3.5" />
      </button>
    </div>
  </div>

  {#if duration > 0}
    {#key item.epoch}
      <span
        class="toast-progress absolute bottom-0 left-0 h-0.5 bg-foreground/20"
        style:animation-duration="{duration}ms"
        style:animation-play-state={item.paused ? 'paused' : 'running'}
        aria-hidden="true"
      ></span>
    {/key}
  {/if}
</div>

<style>
  .toast-progress {
    width: 100%;
    animation-name: toast-shrink;
    animation-timing-function: linear;
    animation-fill-mode: forwards;
  }

  @keyframes toast-shrink {
    from {
      width: 100%;
    }
    to {
      width: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .toast-progress {
      animation: none;
      display: none;
    }
  }
</style>
