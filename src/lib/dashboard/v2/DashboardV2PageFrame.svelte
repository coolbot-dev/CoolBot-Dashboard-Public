<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '$lib/utils';
  import type { DashboardResolvedRoute } from './nav';

  interface Props {
    currentServer?: { object_name?: string; name?: string } | null;
    resolvedRoute?: DashboardResolvedRoute | null;
    children?: Snippet;
  }

  let {
    currentServer = null,
    resolvedRoute = null,
    children
  }: Props = $props();

  const serverName = $derived(
    currentServer?.object_name || currentServer?.name || 'Server'
  );

  const breadcrumbs = $derived.by(() => {
    const items = [serverName];

    if (!resolvedRoute) {
      return items;
    }

    if (resolvedRoute.section.label !== 'Overview') {
      items.push(resolvedRoute.section.label);
    }

    const leafLabel = resolvedRoute.child?.label ?? resolvedRoute.node.label;
    if (leafLabel !== items[items.length - 1]) {
      items.push(leafLabel);
    }

    return items;
  });

  const mode = $derived(resolvedRoute?.page.mode ?? 'detail');
  const showHeader = $derived(
    mode !== 'overview' && resolvedRoute?.page.showHeader !== false
  );

  const bodyClassName = $derived(
    cn(
      'min-h-0 min-w-0 flex-1',
      mode === 'workspace'
        ? 'flex flex-col overflow-hidden px-4 md:px-6'
        : 'overflow-y-auto px-4 py-4 md:px-6 md:py-5'
    )
  );
</script>

<div class="flex h-full min-h-0 min-w-0 flex-col bg-background">
  {#if showHeader && resolvedRoute}
    <header class="border-b border-border/70 bg-background/95 px-4 py-4 backdrop-blur md:px-6">
      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted-foreground/80">
          {#each breadcrumbs as item, index (item + index)}
            <span>{item}</span>
            {#if index < breadcrumbs.length - 1}
              <span class="text-border">/</span>
            {/if}
          {/each}
        </div>

        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-semibold tracking-tight text-foreground">
            {resolvedRoute.page.title}
          </h1>
          <p class="max-w-3xl text-sm text-muted-foreground">
            {resolvedRoute.page.subtitle}
          </p>
        </div>
      </div>
    </header>
  {/if}

  <div class={bodyClassName}>
    {#if children}
      {@render children()}
    {/if}
  </div>
</div>
