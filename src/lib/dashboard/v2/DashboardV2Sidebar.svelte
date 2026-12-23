<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { signOut } from '@auth/sveltekit/client';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Button } from '$lib/components/ui/button';
  import SidebarSettings from '$lib/components/SidebarSettings.svelte';
  import { cn } from '$lib/utils';
  import {
    ChevronDown,
    LogOut,
    PanelLeftClose,
    PanelLeftOpen,
    Settings2,
    Shield,
    X
  } from 'lucide-svelte';
  import type {
    DashboardNavNode,
    DashboardResolvedRoute,
    DashboardSection
  } from './nav';

  interface Props {
    user?: { name?: string; image?: string } | null;
    currentServer?: any;
    currentServerId?: string | null;
    navGroups?: Array<{ section: DashboardSection; items: DashboardNavNode[] }>;
    resolvedRoute?: DashboardResolvedRoute | null;
    collapsed?: boolean;
    mobileOpen?: boolean;
    isOwner?: boolean;
    serverLabels?: string[];
    onToggleCollapsed?: () => void;
    onCloseMobile?: () => void;
  }

  let {
    user = null,
    currentServer = null,
    currentServerId = null,
    navGroups = [],
    resolvedRoute = null,
    collapsed = false,
    mobileOpen = false,
    isOwner = false,
    serverLabels = [],
    onToggleCollapsed = () => {},
    onCloseMobile = () => {}
  }: Props = $props();

  let settingsOpen = $state(false);
  let expandedNodes = $state<Record<string, boolean>>({});

  const serverName = $derived(
    currentServer?.object_name || currentServer?.name || 'Server'
  );
  const userInitial = $derived(user?.name?.charAt(0).toUpperCase() || 'U');

  $effect(() => {
    const activeNodeId = resolvedRoute?.node.id;
    if (!activeNodeId) return;

    const node = navGroups
      .flatMap((group) => group.items)
      .find((candidate) => candidate.id === activeNodeId);

    if (node?.children?.length) {
      expandedNodes = { ...expandedNodes, [activeNodeId]: true };
    }
  });

  function toggleNode(nodeId: string) {
    expandedNodes = {
      ...expandedNodes,
      [nodeId]: !expandedNodes[nodeId]
    };
  }

  function isNodeActive(node: DashboardNavNode): boolean {
    return resolvedRoute?.node.id === node.id;
  }

  function isChildActive(node: DashboardNavNode, childId: string): boolean {
    return resolvedRoute?.node.id === node.id && resolvedRoute?.child?.id === childId;
  }

  function isNodeExpanded(node: DashboardNavNode): boolean {
    if (!node.children?.length) return false;
    if (collapsed) return false;
    return expandedNodes[node.id] ?? isNodeActive(node);
  }

  function getInitials(value: string | null | undefined): string {
    if (!value) return 'S';
    const words = value.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'S';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }

  async function handleSignOut() {
    await signOut();
  }
</script>

<div
  class={cn(
    'fixed inset-0 z-30 bg-background/70 backdrop-blur-sm transition-opacity md:hidden',
    mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
  )}
  aria-hidden="true"
  onclick={onCloseMobile}
></div>

<aside
  class={cn(
    'fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-border/70 bg-card/96 backdrop-blur transition-transform md:static md:z-auto md:translate-x-0',
    mobileOpen ? 'translate-x-0' : '-translate-x-full',
    collapsed ? 'md:w-20' : 'md:w-80'
  )}
>
  <div class="flex items-center justify-between border-b border-border/70 px-4 py-4">
    <div class="min-w-0">
      <div class={cn('text-xs uppercase tracking-[0.18em] text-muted-foreground', collapsed ? 'md:hidden' : '')}>
        Server shell
      </div>
      <div class={cn('truncate text-sm font-semibold text-foreground', collapsed ? 'md:hidden' : '')}>
        {serverName}
      </div>
    </div>

    <button
      type="button"
      class="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border/70 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground md:hidden"
      aria-label="Close navigation"
      onclick={onCloseMobile}
    >
      <X class="h-4 w-4" />
    </button>
  </div>

  <div class="min-h-0 flex-1 overflow-y-auto px-3 py-4">
    {#if currentServer}
      <div
        class={cn(
          'mb-4 rounded-2xl border border-border/70 bg-background/70 p-3',
          collapsed && 'md:flex md:justify-center md:px-2'
        )}
      >
        <div class={cn('flex items-center gap-3', collapsed && 'md:flex-col')}>
          {#if currentServer.icon_url}
            <Avatar class="h-10 w-10 rounded-xl">
              <AvatarImage src={currentServer.icon_url} alt={serverName} />
              <AvatarFallback class="rounded-xl text-xs font-semibold">
                {getInitials(serverName)}
              </AvatarFallback>
            </Avatar>
          {:else}
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-xs font-semibold text-primary">
              {getInitials(serverName)}
            </div>
          {/if}

          <div class={cn('min-w-0', collapsed ? 'md:hidden' : '')}>
            <div class="truncate text-sm font-semibold text-foreground">{serverName}</div>
            <div class="truncate text-xs text-muted-foreground">
              {currentServerId}
            </div>
          </div>
        </div>
      </div>
    {/if}

    <nav class="space-y-5">
      {#if navGroups.length === 0}
        <div class="rounded-2xl border border-dashed border-border/70 bg-background/50 px-4 py-6 text-sm text-muted-foreground">
          No server features are available for this account on the current server.
        </div>
      {/if}

      {#each navGroups as group (group.section.id)}
        <section>
          <div class={cn('mb-2 px-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/80', collapsed ? 'md:hidden' : '')}>
            {group.section.label}
          </div>

          <div class="space-y-1">
            {#each group.items as node (node.id)}
              {@const Icon = node.icon}
              {@const expanded = isNodeExpanded(node)}
              {@const active = isNodeActive(node)}

              <div class="rounded-2xl">
                <div
                  class={cn(
                    'flex items-center gap-2 rounded-2xl border transition-colors',
                    active
                      ? 'border-primary/20 bg-primary/10 text-primary'
                      : 'border-transparent text-muted-foreground hover:border-border/70 hover:bg-accent/70 hover:text-foreground',
                    collapsed ? 'md:justify-center md:px-0' : 'px-2'
                  )}
                >
                  <a
                    href={node.href(currentServerId || '')}
                    class={cn(
                      'flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-2.5',
                      collapsed ? 'md:flex-none md:justify-center md:px-3' : 'px-2'
                    )}
                    data-sveltekit-preload-code="hover"
                    onclick={() => onCloseMobile()}
                  >
                    <Icon class="h-4 w-4 flex-shrink-0" />
                    <span class={cn('truncate text-sm font-medium', collapsed ? 'md:hidden' : '')}>
                      {node.label}
                    </span>
                  </a>

                  {#if node.children?.length && !collapsed}
                    <button
                      type="button"
                      class="mr-1 inline-flex h-8 w-8 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground"
                      aria-label={expanded ? `Collapse ${node.label}` : `Expand ${node.label}`}
                      onclick={() => toggleNode(node.id)}
                    >
                      <ChevronDown class={cn('h-4 w-4 transition-transform', expanded ? 'rotate-180' : '')} />
                    </button>
                  {/if}
                </div>

                {#if node.children?.length && expanded && !collapsed}
                  <div class="mt-1 space-y-1 pl-5">
                    {#each node.children as child (child.id)}
                      <a
                        href={child.href(currentServerId || '')}
                        class={cn(
                          'flex items-center rounded-xl px-3 py-2 text-sm transition-colors',
                          isChildActive(node, child.id)
                            ? 'bg-background text-foreground shadow-sm ring-1 ring-border/70'
                            : 'text-muted-foreground hover:bg-background/70 hover:text-foreground'
                        )}
                        data-sveltekit-preload-code="hover"
                        onclick={() => onCloseMobile()}
                      >
                        <span class="truncate">{child.label}</span>
                      </a>
                    {/each}
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        </section>
      {/each}
    </nav>
  </div>

  <div class="border-t border-border/70 p-3">
    <div
      class={cn(
        'rounded-2xl border border-border/70 bg-background/70 p-3',
        collapsed && 'md:flex md:justify-center md:p-2'
      )}
    >
      <div class={cn('flex items-center gap-3', collapsed && 'md:flex-col')}>
        <Avatar class="h-9 w-9">
          <AvatarImage src={user?.image} alt={user?.name || 'User'} />
          <AvatarFallback>{userInitial}</AvatarFallback>
        </Avatar>

        <div class={cn('min-w-0 flex-1', collapsed ? 'md:hidden' : '')}>
          <div class="truncate text-sm font-medium text-foreground">
            {user?.name || 'User'}
          </div>
          <div class="truncate text-xs text-muted-foreground">
            Dashboard preferences and session
          </div>
        </div>
      </div>

      <div class={cn('mt-3 grid gap-2', collapsed ? 'md:mt-2 md:grid-cols-1' : 'grid-cols-2')}>
        <Button
          variant="outline"
          size="sm"
          class={cn('justify-start rounded-xl', collapsed && 'md:justify-center')}
          onclick={() => { settingsOpen = true; }}
        >
          <Settings2 class="mr-2 h-4 w-4" />
          <span class={collapsed ? 'md:hidden' : ''}>Settings</span>
        </Button>

        <Button
          variant="outline"
          size="sm"
          class={cn('justify-start rounded-xl', collapsed && 'md:justify-center')}
          onclick={onToggleCollapsed}
        >
          {#if collapsed}
            <PanelLeftOpen class="mr-2 h-4 w-4" />
          {:else}
            <PanelLeftClose class="mr-2 h-4 w-4" />
          {/if}
          <span class={collapsed ? 'md:hidden' : ''}>
            {collapsed ? 'Expand' : 'Collapse'}
          </span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          class={cn('col-span-full justify-start rounded-xl text-destructive hover:text-destructive', collapsed && 'md:col-span-1 md:justify-center')}
          onclick={handleSignOut}
        >
          <LogOut class="mr-2 h-4 w-4" />
          <span class={collapsed ? 'md:hidden' : ''}>Log out</span>
        </Button>
      </div>
    </div>
  </div>
</aside>

<SidebarSettings
  bind:open={settingsOpen}
  serverLabels={serverLabels}
  selfLabels={['Todos', 'Economy', 'Compboards', 'Feedback']}
  serverId={currentServerId}
  user={user}
/>
