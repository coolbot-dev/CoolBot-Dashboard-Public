<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
  } from '$lib/components/ui/dropdown-menu';
  import ThemePicker from '$lib/components/ThemePicker.svelte';
  import WebSocketStatus from '$lib/components/WebSocketStatus.svelte';
  import { ChevronDown, PanelLeft, PanelLeftOpen, Shield, UserRound } from 'lucide-svelte';
  import type { DashboardResolvedRoute } from './nav';
  import { formatBuildDisplay } from '$lib/config/buildDisplay';

  interface Props {
    servers?: any[];
    currentServer?: any;
    currentServerId?: string | null;
    isOwner?: boolean;
    gitRef?: string | null;
    gitSha?: string | null;
    resolvedRoute?: DashboardResolvedRoute | null;
    sidebarCollapsed?: boolean;
    onToggleSidebar?: () => void;
  }

  let {
    servers = [],
    currentServer = null,
    currentServerId = null,
    isOwner = false,
    gitRef = null,
    gitSha = null,
    resolvedRoute = null,
    sidebarCollapsed = false,
    onToggleSidebar = () => {}
  }: Props = $props();

  let switching = $state(false);
  const currentPath = $derived(page.url.pathname);
  const isSelfRoute = $derived(currentPath.startsWith('/u/user'));
  const isOwnerRoute = $derived(currentPath.startsWith('/u/owner'));
  const serverName = $derived(currentServer?.object_name || currentServer?.name || 'Select server');
  const site = $derived(page.data.site);
  const gitShaShort = $derived(
    gitSha && gitSha.length > 7 ? gitSha.slice(0, 7) : gitSha || 'local'
  );
  const gitShaDisplay = $derived(formatBuildDisplay(gitShaShort, site?.buildLabel));

  function getInitials(value: string | null | undefined): string {
    if (!value) return 'S';
    const words = value.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'S';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }

  async function navigateTo(target: string) {
    if (switching) return;
    switching = true;

    try {
      await goto(target);
    } finally {
      switching = false;
    }
  }

  async function selectServer(serverId: string) {
    if (!serverId || serverId === currentServerId) return;
    await navigateTo(`/u/${serverId}`);
  }
</script>

<header class="sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
  <div class="flex h-16 items-center gap-3 px-3 md:px-5">
    <button
      type="button"
      class="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border/70 bg-card text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
      aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      onclick={onToggleSidebar}
    >
      {#if sidebarCollapsed}
        <PanelLeftOpen class="h-4 w-4" />
      {:else}
        <PanelLeft class="h-4 w-4" />
      {/if}
    </button>

    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-3">
        <DropdownMenu>
          <DropdownMenuTrigger class="flex min-w-0 items-center gap-3 rounded-2xl border border-border/70 bg-card px-3 py-2 text-left transition-colors hover:bg-accent/60">
            {#if isOwnerRoute}
              <div class="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                <Shield class="h-4 w-4" />
              </div>
            {:else if isSelfRoute}
              <div class="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <UserRound class="h-4 w-4" />
              </div>
            {:else if currentServer?.icon_url}
              <Avatar class="h-9 w-9 rounded-xl">
                <AvatarImage src={currentServer.icon_url} alt={serverName} />
                <AvatarFallback class="rounded-xl text-xs font-semibold">
                  {getInitials(serverName)}
                </AvatarFallback>
              </Avatar>
            {:else}
              <div class="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary text-xs font-semibold">
                {getInitials(serverName)}
              </div>
            {/if}

            <div class="min-w-0">
              <div class="truncate text-sm font-semibold text-foreground">
                {#if isOwnerRoute}
                  Owner
                {:else if isSelfRoute}
                  Self
                {:else}
                  {serverName}
                {/if}
              </div>
              <div class="truncate text-xs text-muted-foreground">
                {resolvedRoute?.page.title || 'Server operations'}
              </div>
            </div>

            <ChevronDown class="ml-1 h-4 w-4 flex-shrink-0 text-muted-foreground" />
          </DropdownMenuTrigger>

          <DropdownMenuContent class="w-72">
            <DropdownMenuLabel>Switch workspace</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onclick={() => navigateTo('/u/user/compboards')}>
              <div class="flex items-center gap-3">
                <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <UserRound class="h-4 w-4" />
                </div>
                <div class="min-w-0">
                  <div class="text-sm font-medium">Self</div>
                  <div class="text-xs text-muted-foreground">Personal tools and views</div>
                </div>
              </div>
            </DropdownMenuItem>

            {#if isOwner}
              <DropdownMenuItem onclick={() => navigateTo('/u/owner/dashboard')}>
                <div class="flex items-center gap-3">
                  <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600">
                    <Shield class="h-4 w-4" />
                  </div>
                  <div class="min-w-0">
                    <div class="text-sm font-medium">Owner</div>
                    <div class="text-xs text-muted-foreground">Platform-wide diagnostics</div>
                  </div>
                </div>
              </DropdownMenuItem>
            {/if}

            {#if servers.length > 0}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Servers</DropdownMenuLabel>
              {#each servers as server (server.object_id)}
                <DropdownMenuItem onclick={() => selectServer(server.object_id)}>
                  <div class="flex items-center gap-3">
                    {#if server.icon_url}
                      <Avatar class="h-8 w-8">
                        <AvatarImage src={server.icon_url} alt={server.object_name} />
                        <AvatarFallback class="text-xs">
                          {getInitials(server.object_name)}
                        </AvatarFallback>
                      </Avatar>
                    {:else}
                      <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-xs font-semibold text-muted-foreground">
                        {getInitials(server.object_name)}
                      </div>
                    {/if}

                    <div class="min-w-0 flex-1">
                      <div class="truncate text-sm font-medium">
                        {server.object_name}
                      </div>
                      <div class="truncate text-xs text-muted-foreground">
                        {server.object_id}
                      </div>
                    </div>
                  </div>
                </DropdownMenuItem>
              {/each}
            {/if}
          </DropdownMenuContent>
        </DropdownMenu>

        <div class="hidden min-w-0 md:block">
          <div class="truncate text-xs uppercase tracking-[0.18em] text-muted-foreground/80">
            {resolvedRoute?.section.label || 'Overview'}
          </div>
          <div class="truncate text-sm text-muted-foreground">
            {resolvedRoute?.page.subtitle || 'Client-heavy server operations shell'}
          </div>
        </div>
      </div>
    </div>

    <div class="flex items-center gap-2">
      <div class="hidden xl:block">
        <WebSocketStatus />
      </div>

      <ThemePicker />

      {#if gitRef || gitSha}
        <div class="hidden min-w-[5rem] rounded-xl border border-border/70 bg-card px-3 py-2 text-right md:block">
          <div class="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Build
          </div>
          <div class="text-xs text-foreground">
            {gitShaDisplay}
          </div>
          {#if gitRef}
            <div class="truncate text-[11px] text-muted-foreground" title={gitRef}>
              {gitRef}
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </div>
</header>
