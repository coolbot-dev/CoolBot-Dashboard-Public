<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '$lib/components/ui/button';
  import { cn, formatNumber } from '$lib/utils';
  import type { DashboardQuickAction, DashboardWidgetDefinition } from './widgets';
  import type {
    DashboardWidgetLayoutItem,
    DashboardWidgetSize
  } from './layoutStore';
  import type { DashboardNavContext } from './nav';
  import {
    formatRelativeTimestamp,
    loadDashboardWidgetData
  } from './widgetData';
  import {
    AlertCircle,
    ArrowDown,
    ArrowUp,
    ExternalLink,
    GripVertical,
    Loader2,
    Minus,
    Pin,
    PinOff,
    Plus,
    RefreshCcw
  } from 'lucide-svelte';

  interface Props {
    item: DashboardWidgetLayoutItem;
    definition: DashboardWidgetDefinition;
    context: DashboardNavContext;
    quickActions?: DashboardQuickAction[];
    editing?: boolean;
    onMove?: (direction: -1 | 1) => void;
    onPinToggle?: () => void;
    onCollapseToggle?: () => void;
    onHide?: () => void;
    onResize?: (size: DashboardWidgetSize) => void;
  }

  let {
    item,
    definition,
    context,
    quickActions = [],
    editing = false,
    onMove = () => {},
    onPinToggle = () => {},
    onCollapseToggle = () => {},
    onHide = () => {},
    onResize = () => {}
  }: Props = $props();

  let rootElement = $state<HTMLDivElement | null>(null);
  let data = $state<any>(null);
  let error = $state<string | null>(null);
  let loading = $state(false);
  let hasLoaded = $state(definition.id === 'quick-actions');
  let canHydrate = $state(definition.id === 'quick-actions');
  let lastServerId = $state(context.serverId);

  async function refresh() {
    if (definition.id === 'quick-actions') return;

    loading = true;
    error = null;

    try {
      data = await loadDashboardWidgetData(definition.id, context);
      hasLoaded = true;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to load widget';
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    if (context.serverId === lastServerId) return;
    lastServerId = context.serverId;
    data = null;
    error = null;
    hasLoaded = definition.id === 'quick-actions';
    canHydrate = definition.id === 'quick-actions';
  });

  $effect(() => {
    if (definition.id === 'quick-actions') return;
    if (!canHydrate || loading || hasLoaded) return;
    void refresh();
  });

  onMount(() => {
    if (definition.id === 'quick-actions' || !rootElement) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            canHydrate = true;
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: '220px 0px' }
    );

    observer.observe(rootElement);

    return () => observer.disconnect();
  });

  const sizeOptions: DashboardWidgetSize[] = ['compact', 'standard', 'wide', 'full'];
  const staleActivityCopy = $derived(data?.stale ? `${data.stale} stale` : 'No stale items');
</script>

<div
  bind:this={rootElement}
  class={cn(
    'group flex h-full min-h-[16rem] flex-col rounded-3xl border border-border/70 bg-card/90 shadow-sm backdrop-blur-sm',
    item.pinned && 'ring-1 ring-primary/15'
  )}
>
  <div class="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-4">
    <div class="min-w-0">
      <div class="flex items-center gap-2">
        <h2 class="truncate text-base font-semibold text-foreground">
          {definition.title}
        </h2>
        {#if item.pinned}
          <span class="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
            Pinned
          </span>
        {/if}
      </div>
      <p class="mt-1 text-sm text-muted-foreground">
        {definition.description}
      </p>
    </div>

    <div class="flex items-center gap-1">
      {#if !editing && definition.id !== 'quick-actions'}
        <button
          type="button"
          class="inline-flex h-8 w-8 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          aria-label={`Refresh ${definition.title}`}
          onclick={refresh}
        >
          <RefreshCcw class="h-4 w-4" />
        </button>
      {/if}

      {#if editing}
        <GripVertical class="mt-2 h-4 w-4 flex-shrink-0 text-muted-foreground" />
      {/if}
    </div>
  </div>

  {#if editing}
    <div class="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-3 text-xs">
      <label class="flex items-center gap-2 text-muted-foreground">
        <span>Size</span>
        <select
          value={item.size}
          class="rounded-xl border border-border bg-background px-2 py-1 text-foreground"
          onchange={(event) => onResize((event.currentTarget as HTMLSelectElement).value as DashboardWidgetSize)}
        >
          {#each sizeOptions as size}
            <option value={size}>{size}</option>
          {/each}
        </select>
      </label>

      <Button variant="outline" size="sm" class="rounded-xl" onclick={onPinToggle}>
        {#if item.pinned}
          <PinOff class="mr-1 h-4 w-4" />
          Unpin
        {:else}
          <Pin class="mr-1 h-4 w-4" />
          Pin
        {/if}
      </Button>

      <Button variant="outline" size="sm" class="rounded-xl" onclick={() => onMove(-1)}>
        <ArrowUp class="mr-1 h-4 w-4" />
        Up
      </Button>

      <Button variant="outline" size="sm" class="rounded-xl" onclick={() => onMove(1)}>
        <ArrowDown class="mr-1 h-4 w-4" />
        Down
      </Button>

      <Button variant="outline" size="sm" class="rounded-xl" onclick={onCollapseToggle}>
        {#if item.collapsed}
          <Plus class="mr-1 h-4 w-4" />
          Expand
        {:else}
          <Minus class="mr-1 h-4 w-4" />
          Collapse
        {/if}
      </Button>

      <Button variant="ghost" size="sm" class="rounded-xl text-destructive hover:text-destructive" onclick={onHide}>
        Remove
      </Button>
    </div>
  {/if}

  {#if item.collapsed && !editing}
    <div class="px-4 py-4 text-sm text-muted-foreground">
      Widget collapsed. Expand it in customize mode to show details again.
    </div>
  {:else}
    <div class="flex-1 px-4 py-4">
      {#if definition.id === 'quick-actions'}
        <div class="grid gap-3 sm:grid-cols-2">
          {#each quickActions as action (action.id)}
            <a
              href={action.href}
              class="flex items-center justify-between rounded-2xl border border-border/70 bg-background/70 px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              data-sveltekit-preload-code="hover"
            >
              <span>{action.label}</span>
              <ExternalLink class="h-4 w-4 text-muted-foreground" />
            </a>
          {/each}

          {#if quickActions.length === 0}
            <div class="rounded-2xl border border-dashed border-border/70 px-4 py-6 text-sm text-muted-foreground">
              More features will appear here as permissions become available.
            </div>
          {/if}
        </div>
      {:else if loading}
        <div class="flex h-full items-center justify-center gap-3 text-sm text-muted-foreground">
          <Loader2 class="h-4 w-4 animate-spin" />
          Loading {definition.title.toLowerCase()}...
        </div>
      {:else if error}
        <div class="flex h-full flex-col items-start justify-center gap-3 rounded-2xl border border-dashed border-destructive/30 bg-destructive/5 px-4 py-5 text-sm">
          <div class="flex items-center gap-2 text-destructive">
            <AlertCircle class="h-4 w-4" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" class="rounded-xl" onclick={refresh}>
            Retry
          </Button>
        </div>
      {:else if definition.id === 'health'}
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">API</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">
              {data?.apiOnline ? 'Online' : 'Attention'}
            </div>
            <div class="mt-1 text-sm text-muted-foreground">
              {data?.apiStatus || 'unknown'}
            </div>
          </div>

          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Realtime</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">
              {data?.wsState || 'unknown'}
            </div>
            <div class="mt-1 text-sm text-muted-foreground">
              {data?.wsError || 'WebSocket stream healthy'}
            </div>
          </div>

          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Visible features</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">
              {formatNumber(data?.visiblePermissions ?? 0)}
            </div>
            <div class="mt-1 text-sm text-muted-foreground">
              Available under current permissions
            </div>
          </div>
        </div>
      {:else if definition.id === 'activity'}
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Active</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.active ?? 0)}</div>
            <div class="mt-1 text-sm text-muted-foreground">Healthy within cutoff</div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Warning</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.warning ?? 0)}</div>
            <div class="mt-1 text-sm text-muted-foreground">Close to the inactivity threshold</div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Inactive</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.inactive ?? 0)}</div>
            <div class="mt-1 text-sm text-muted-foreground">Based on a {data?.cutoffDays ?? 7}-day cutoff</div>
          </div>
        </div>
      {:else if definition.id === 'rosters'}
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Linked</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.linked ?? 0)}</div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Drafts</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.draft ?? 0)}</div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Templates</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.template ?? 0)}</div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Archived</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.archived ?? 0)}</div>
          </div>
        </div>
      {:else if definition.id === 'tickets'}
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Active</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.active ?? 0)}</div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Archived</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.archived ?? 0)}</div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Unassigned</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.unassigned ?? 0)}</div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Stale</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.stale ?? 0)}</div>
            <div class="mt-1 text-sm text-muted-foreground">{staleActivityCopy}</div>
          </div>
        </div>
      {:else if definition.id === 'analytics'}
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Members</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.memberCount ?? 0)}</div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Active 30d</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">{formatNumber(data?.activeMembers30d ?? 0)}</div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Joins / Leaves</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">
              {formatNumber(data?.totalJoins30d ?? 0)} / {formatNumber(data?.totalLeaves30d ?? 0)}
            </div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Churn 30d</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">
              {Number(data?.churnRate30d ?? 0).toFixed(1)}%
            </div>
          </div>
        </div>
      {:else if definition.id === 'compare'}
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Configuration</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">
              {data?.configured ? 'Ready' : 'Needs setup'}
            </div>
            <div class="mt-1 text-sm text-muted-foreground">
              {data?.orgSlug ? `Org: ${data.orgSlug}` : 'No org linked yet'}
            </div>
          </div>

          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Stored syncs</div>
            <div class="mt-2 space-y-2 text-sm text-foreground">
              <div class="flex items-center justify-between">
                <span>Roster data</span>
                <span class="text-muted-foreground">
                  {formatRelativeTimestamp(data?.storedRosterAt)}
                </span>
              </div>
              <div class="flex items-center justify-between">
                <span>HTML capture</span>
                <span class="text-muted-foreground">
                  {formatRelativeTimestamp(data?.storedHtmlAt)}
                </span>
              </div>
              <div class="flex items-center justify-between">
                <span>Role mappings</span>
                <span class="text-muted-foreground">
                  {formatNumber(data?.roleMappings ?? 0)}
                </span>
              </div>
            </div>
          </div>
        </div>
      {:else if definition.id === 'automation'}
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Workflows</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">
              {formatNumber(data?.workflowCount ?? 0)}
            </div>
            <div class="mt-1 text-sm text-muted-foreground">
              {formatNumber(data?.enabledWorkflowCount ?? 0)} enabled
            </div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">AI</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">
              {data?.aiEnabled ? 'Enabled' : 'Off'}
            </div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Models</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">
              {formatNumber(data?.aiModelCount ?? 0)}
            </div>
          </div>
          <div class="rounded-2xl bg-background/70 p-4">
            <div class="text-xs uppercase tracking-[0.16em] text-muted-foreground">Prompts</div>
            <div class="mt-2 text-2xl font-semibold text-foreground">
              {formatNumber(data?.promptCount ?? 0)}
            </div>
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>
