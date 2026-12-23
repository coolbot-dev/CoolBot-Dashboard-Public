<script lang="ts">
  import type { Snippet } from 'svelte';
  import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from 'lucide-svelte';
  import { cn } from '$lib/utils';

  type Variant = 'info' | 'success' | 'warning' | 'danger';

  const STYLE: Record<Variant, string> = {
    info: 'border-info/30 bg-info/10',
    success: 'border-success/30 bg-success/10',
    warning: 'border-warning/30 bg-warning/10',
    danger: 'border-danger/30 bg-danger/10'
  };
  const ICON: Record<Variant, typeof Info> = {
    info: Info,
    success: CheckCircle2,
    warning: AlertTriangle,
    danger: OctagonAlert
  };
  const ICON_COLOR: Record<Variant, string> = {
    info: 'text-info',
    success: 'text-success',
    warning: 'text-warning',
    danger: 'text-danger'
  };

  let {
    variant = 'info',
    class: className = '',
    children,
    action
  }: { variant?: Variant; class?: string; children?: Snippet; action?: Snippet } = $props();

  const Icon = $derived(ICON[variant]);
</script>

<div
  role={variant === 'danger' ? 'alert' : 'status'}
  class={cn('flex items-start gap-3 rounded-md border px-3 py-2 text-sm', STYLE[variant], className)}
>
  <Icon class={cn('mt-0.5 size-4 shrink-0', ICON_COLOR[variant])} />
  <div class="min-w-0 flex-1">{@render children?.()}</div>
  {#if action}<div class="shrink-0">{@render action()}</div>{/if}
</div>