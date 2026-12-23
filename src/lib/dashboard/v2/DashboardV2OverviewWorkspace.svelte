<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '$lib/components/ui/button';
  import {
    Dialog,
    DialogContent,
    DialogTitle
  } from '$lib/components/ui/dialog';
  import { cn } from '$lib/utils';
  import {
    dashboardLayouts,
    type DashboardWidgetLayoutItem,
    type DashboardWidgetSize
  } from './layoutStore';
  import type { DashboardNavContext } from './nav';
  import { getVisibleServerNavNodes, groupServerNavNodes } from './nav';
  import {
    DASHBOARD_WIDGET_DEFINITIONS,
    getQuickActions,
    getWidgetDefinition,
    mergeWidgetLayout
  } from './widgets';
  import DashboardV2OverviewWidget from './DashboardV2OverviewWidget.svelte';
  import { LayoutGrid, Plus, RotateCcw, Settings2 } from 'lucide-svelte';

  interface Props {
    context: DashboardNavContext;
    currentServerName?: string;
  }

  let {
    context,
    currentServerName = 'Server'
  }: Props = $props();

  let editing = $state(false);
  let pickerOpen = $state(false);

  onMount(() => {
    void dashboardLayouts.hydrate();
  });

  const scopeKey = $derived(`server:${context.serverId}`);
  const savedScope = $derived($dashboardLayouts[scopeKey] ?? null);
  const layout = $derived(mergeWidgetLayout(context, savedScope?.items));
  const visibleItems = $derived(layout.filter((item) => !item.hidden));
  const hiddenDefinitions = $derived(
    DASHBOARD_WIDGET_DEFINITIONS.filter((definition) => definition.available(context))
      .filter((definition) => layout.some((item) => item.widgetId === definition.id && item.hidden))
  );
  const navGroups = $derived(
    groupServerNavNodes(getVisibleServerNavNodes(context))
  );
  const quickActions = $derived(getQuickActions(context));
  const actionableNavCount = $derived(
    navGroups.reduce((count, group) => count + group.items.length, 0)
  );
  const hasActionableAccess = $derived(actionableNavCount > 0);

  function persist(items: DashboardWidgetLayoutItem[]) {
    dashboardLayouts.saveScope(scopeKey, items);
  }

  function updateWidget(
    widgetId: DashboardWidgetLayoutItem['widgetId'],
    updater: (item: DashboardWidgetLayoutItem) => DashboardWidgetLayoutItem
  ) {
    persist(
      layout.map((item) =>
        item.widgetId === widgetId ? updater({ ...item }) : { ...item }
      )
    );
  }

  function moveWidget(widgetId: DashboardWidgetLayoutItem['widgetId'], direction: -1 | 1) {
    const visible = visibleItems.map((item) => ({ ...item }));
    const hidden = layout.filter((item) => item.hidden).map((item) => ({ ...item }));
    const index = visible.findIndex((item) => item.widgetId === widgetId);
    const targetIndex = index + direction;

    if (index === -1 || targetIndex < 0 || targetIndex >= visible.length) {
      return;
    }

    const nextVisible = [...visible];
    const [moved] = nextVisible.splice(index, 1);
    nextVisible.splice(targetIndex, 0, moved);

    persist([
      ...nextVisible.map((item, nextIndex) => ({ ...item, order: nextIndex })),
      ...hidden.map((item, hiddenIndex) => ({
        ...item,
        order: nextVisible.length + hiddenIndex
      }))
    ]);
  }

  function hideWidget(widgetId: DashboardWidgetLayoutItem['widgetId']) {
    updateWidget(widgetId, (item) => ({ ...item, hidden: true }));
  }

  function restoreWidget(widgetId: DashboardWidgetLayoutItem['widgetId']) {
    updateWidget(widgetId, (item) => ({ ...item, hidden: false, collapsed: false }));
    pickerOpen = false;
  }

  function resizeWidget(
    widgetId: DashboardWidgetLayoutItem['widgetId'],
    size: DashboardWidgetSize
  ) {
    updateWidget(widgetId, (item) => ({ ...item, size }));
  }

  function getSizeClass(item: DashboardWidgetLayoutItem): string {
    switch (item.size) {
      case 'compact':
        return 'xl:col-span-3';
      case 'wide':
        return 'xl:col-span-8';
      case 'full':
        return 'xl:col-span-12';
      case 'standard':
      default:
        return 'xl:col-span-4';
    }
  }
</script>

<div class="flex min-h-full flex-col gap-5 pb-6">
  <section class="overflow-hidden rounded-[2rem] border border-border/70 bg-gradient-to-br from-card via-card to-primary/5 shadow-sm">
    <div class="grid gap-6 px-5 py-6 md:grid-cols-[1.6fr_1fr] md:px-6">
      <div class="min-w-0">
        <div class="text-xs uppercase tracking-[0.2em] text-muted-foreground/80">
          Server workspace
        </div>
        <h1 class="mt-2 text-3xl font-semibold tracking-tight text-foreground">
          {currentServerName}
        </h1>
        <p class="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
          {#if hasActionableAccess}
            This workspace brings the server's most important activity, queues, and operational shortcuts
            into one place so you can get oriented quickly and jump straight into the right tool.
          {:else}
            You can reach this server, but your account does not currently have access to any operational
            modules here. If that seems wrong, check with a server administrator.
          {/if}
        </p>

        {#if hasActionableAccess}
          <div class="mt-5 flex flex-wrap gap-2">
            {#each navGroups as group (group.section.id)}
              <span class="rounded-full border border-border/70 bg-background/70 px-3 py-1 text-xs font-medium text-muted-foreground">
                {group.section.label}
              </span>
            {/each}
          </div>
        {/if}
      </div>

      <div class="grid gap-3 sm:grid-cols-3 md:grid-cols-1">
        <div class="rounded-2xl border border-border/70 bg-background/70 p-4">
          <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Visible widgets</div>
          <div class="mt-2 text-2xl font-semibold text-foreground">{visibleItems.length}</div>
        </div>
        <div class="rounded-2xl border border-border/70 bg-background/70 p-4">
          <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Quick actions</div>
          <div class="mt-2 text-2xl font-semibold text-foreground">{quickActions.length}</div>
        </div>
        <div class="rounded-2xl border border-border/70 bg-background/70 p-4">
          <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Feature groups</div>
          <div class="mt-2 text-2xl font-semibold text-foreground">{navGroups.length}</div>
        </div>
      </div>
    </div>
  </section>

  {#if hasActionableAccess}
    <section class="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border/70 bg-card/80 px-4 py-3 shadow-sm">
      <div>
        <div class="text-sm font-semibold text-foreground">Workspace layout</div>
        <div class="text-sm text-muted-foreground">
          {editing
            ? 'Reorder, resize, pin, or remove widgets. Hidden widgets stay available to restore.'
            : 'Use customize mode to make this overview fit how your team actually works.'}
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          variant={editing ? 'default' : 'outline'}
          size="sm"
          class="rounded-xl"
          onclick={() => { editing = !editing; }}
        >
          <Settings2 class="mr-2 h-4 w-4" />
          {editing ? 'Done customizing' : 'Customize'}
        </Button>

        <Button
          variant="outline"
          size="sm"
          class="rounded-xl"
          onclick={() => { pickerOpen = true; }}
          disabled={hiddenDefinitions.length === 0}
        >
          <Plus class="mr-2 h-4 w-4" />
          Add widget
        </Button>

        <Button
          variant="outline"
          size="sm"
          class="rounded-xl"
          onclick={() => dashboardLayouts.resetScope(scopeKey)}
        >
          <RotateCcw class="mr-2 h-4 w-4" />
          Reset layout
        </Button>
      </div>
    </section>

    <section class="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {#each visibleItems as item (item.widgetId)}
        {@const definition = getWidgetDefinition(item.widgetId)}
        {#if definition}
          <div class={cn('min-w-0', getSizeClass(item))}>
            <DashboardV2OverviewWidget
              {item}
              {definition}
              {context}
              {quickActions}
              {editing}
              onMove={(direction) => moveWidget(item.widgetId, direction)}
              onPinToggle={() => updateWidget(item.widgetId, (current) => ({ ...current, pinned: !current.pinned }))}
              onCollapseToggle={() => updateWidget(item.widgetId, (current) => ({ ...current, collapsed: !current.collapsed }))}
              onHide={() => hideWidget(item.widgetId)}
              onResize={(size) => resizeWidget(item.widgetId, size)}
            />
          </div>
        {/if}
      {/each}
    </section>
  {:else}
    <section class="rounded-3xl border border-border/70 bg-card/80 px-5 py-5 shadow-sm">
      <div class="text-lg font-semibold text-foreground">Access on this server is limited</div>
      <p class="mt-2 max-w-2xl text-sm text-muted-foreground">
        The dashboard shell loaded, but there are no server modules available under your current permissions.
        That usually means your role on this server does not include dashboard feature access yet.
      </p>
    </section>
  {/if}
</div>

<Dialog bind:open={pickerOpen}>
  <DialogContent class="max-w-xl gap-0 overflow-hidden p-0">
    <DialogTitle class="sr-only">Add widget</DialogTitle>

    <div class="border-b border-border px-5 py-4">
      <div class="flex items-center gap-3">
        <div class="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <LayoutGrid class="h-5 w-5" />
        </div>
        <div>
          <div class="text-base font-semibold text-foreground">Add a widget</div>
          <div class="text-sm text-muted-foreground">
            Restore any hidden widget without resetting the full layout.
          </div>
        </div>
      </div>
    </div>

    <div class="grid gap-3 px-5 py-5">
      {#if hiddenDefinitions.length === 0}
        <div class="rounded-2xl border border-dashed border-border/70 px-4 py-6 text-sm text-muted-foreground">
          All available widgets are already visible on this server.
        </div>
      {:else}
        {#each hiddenDefinitions as definition (definition.id)}
          <button
            type="button"
            class="rounded-2xl border border-border/70 bg-card px-4 py-4 text-left transition-colors hover:bg-accent/50"
            onclick={() => restoreWidget(definition.id)}
          >
            <div class="text-sm font-semibold text-foreground">{definition.title}</div>
            <div class="mt-1 text-sm text-muted-foreground">{definition.description}</div>
          </button>
        {/each}
      {/if}
    </div>
  </DialogContent>
</Dialog>
