<script lang="ts">
  import { Button } from '$lib/components/ui/button';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger
  } from '$lib/components/ui/dropdown-menu';
  import { ChevronDownIcon } from '$lib/components/icons';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import ThemePicker from '$lib/components/ThemePicker.svelte';
  import WebSocketStatus from '$lib/components/WebSocketStatus.svelte';
  import { rsiExtensionInstalled, checkRsiExtension } from '$lib/stores/rsiExtension';
  import { CheckCircle2, AlertTriangle, Loader2 } from 'lucide-svelte';
  import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger
  } from '$lib/components/ui/tooltip';
  import { getDefaultServerPage } from '$lib/serverNavDefaults';
  import { liveGuildPermissionsStore } from '$lib/stores/liveGuildPermissionsStore';
  import { serverStore } from '$lib/stores/serverStore';
  import { setCurrentGuildMentionServer } from '$lib/stores/discordMentionStore';
  import { rsiExtensionStoreUrl } from '$lib/config/brandConstants';
  import { formatBuildDisplay } from '$lib/config/buildDisplay';
  import {
    resolveServerDashboardRoute,
    type ServerDashboardContext,
    type ServerDashboardPermissions,
    type ServerDashboardPollPermissions,
    type ServerDashboardRosterPermissions
  } from '$lib/dashboard/serverShell';

  const site = $derived(page.data.site);
  const brandDomain = $derived(site?.brandDomain ?? 'coolbot.dev');
  const rsiStoreUrl = $derived(site?.rsiExtensionStoreUrl ?? rsiExtensionStoreUrl());

  interface Props {
    user?: any;
    gitRef?: string | null;
    gitSha?: string | null;
    servers?: any[];
    currentServer?: any;
    currentServerId?: string | null;
    isOwner?: boolean;
    canSeeRsiCompare?: boolean;
    currentServerPermissions?: ServerDashboardPermissions | null;
    rosterPermissions?: ServerDashboardRosterPermissions | null;
    pollPermissions?: ServerDashboardPollPermissions | null;
    rosterShowcaseEnabled?: boolean;
    rosterVotingEnabled?: boolean;
  }

  let { 
    user, 
    gitRef = null, 
    gitSha = null,
    servers = [],
    currentServer = null,
    currentServerId = null,
    isOwner = false,
    canSeeRsiCompare = false,
    currentServerPermissions = null,
    rosterPermissions = null,
    pollPermissions = null,
    rosterShowcaseEnabled = false,
    rosterVotingEnabled = false
  }: Props = $props();

  let isNavigating = $state(false);
  let basePath = '/u';
  let pathname = $derived(page?.url?.pathname ?? '');
  let isOnUserRoute = $derived(pathname.startsWith('/u/user'));
  let isOnOwnerRoute = $derived(pathname.startsWith('/u/owner'));
  let isServerRoute = $derived(
    Boolean(
      currentServerId &&
        pathname.startsWith(`/u/${currentServerId}`) &&
        !isOnOwnerRoute &&
        !isOnUserRoute
    )
  );

  let dashboardContext = $derived.by<ServerDashboardContext | null>(() => {
    if (!currentServerId) return null;

    return {
      serverId: currentServerId,
      permissions: currentServerPermissions,
      rosterPermissions,
      pollPermissions,
      rosterShowcaseEnabled,
      rosterVotingEnabled
    };
  });

  let resolvedRoute = $derived.by(() =>
    dashboardContext && isServerRoute
      ? resolveServerDashboardRoute(pathname, dashboardContext)
      : null
  );
  let breadcrumbItems = $derived.by(() => {
    if (!resolvedRoute) return [];

    const serverLabel = currentServer?.object_name || currentServer?.name || 'Server';
    const { section, node, breadcrumbPageLabel } = resolvedRoute;
    const items = [
      serverLabel,
      section.label,
      node.label
    ];
    // Add final page label only when it differs from the node (e.g. "List" under "Rosters")
    if (breadcrumbPageLabel && breadcrumbPageLabel !== node.label) {
      items.push(breadcrumbPageLabel);
    }
    return items;
  });

  function getServerInitials(serverName: string): string {
    if (!serverName) return 'S';
    const words = serverName.trim().split(/\s+/);
    if (words.length === 1) {
      return words[0].slice(0, 2).toUpperCase();
    }
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  function clearGuildContext() {
    liveGuildPermissionsStore.clear();
    serverStore.clear();
    setCurrentGuildMentionServer('');
  }

  async function selectServer(serverId: string) {
    if (!serverId || serverId === 'undefined') return;

    const selectedServer = servers.find((s) => s.object_id === serverId);
    const serverPermissions = selectedServer?.permissions || null;

    const targetUrl = getDefaultServerPage(serverId, serverPermissions, basePath);
    isNavigating = true;
    await goto(targetUrl);
    isNavigating = false;
  }

  async function selectSelf() {
    clearGuildContext();
    isNavigating = true;
    await goto('/u/user/compboards');
    isNavigating = false;
  }

  async function selectOwner() {
    clearGuildContext();
    isNavigating = true;
    await goto('/u/owner/dashboard');
    isNavigating = false;
  }

  const gitShaShort = $derived(gitSha && gitSha.length > 7 ? gitSha.slice(0, 7) : gitSha || 'local');
  const gitShaDisplay = $derived(formatBuildDisplay(gitShaShort, site?.buildLabel));
</script>

<header class="dashboard-header-shell sticky top-0 z-50 w-full bg-card">
  <div class="flex h-16 items-center justify-between gap-4 px-4 w-full">
    <div class="flex min-w-0 items-center gap-4">
      {#if servers && servers.length > 0}
        <DropdownMenu>
          <DropdownMenuTrigger
            class="h-auto px-3 py-2 hover:bg-accent flex items-center gap-2 rounded-md transition-colors"
          >
            {#if isOnOwnerRoute}
              <div class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-yellow-500 text-primary-foreground text-xs font-semibold">
                O
              </div>
              <span class="text-base font-semibold text-foreground">Owner</span>
            {:else if isOnUserRoute}
              <div class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-semibold">
                U
              </div>
              <span class="text-base font-semibold text-foreground">Self</span>
            {:else if currentServer}
              {#if currentServer.icon_url}
                <Avatar class="h-6 w-6 flex-shrink-0">
                  <AvatarImage src={currentServer.icon_url} alt={currentServer.object_name} />
                  <AvatarFallback class="text-xs font-semibold">{getServerInitials(currentServer.object_name)}</AvatarFallback>
                </Avatar>
              {:else}
                <div class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-semibold">
                  {getServerInitials(currentServer.object_name)}
                </div>
              {/if}
              <span class="text-base font-semibold text-foreground">{currentServer.object_name || 'Select Server'}</span>
            {:else}
              <span class="text-base font-semibold text-foreground/70">Select Server</span>
            {/if}
            {#if isNavigating}
              <span class="ml-1 flex-shrink-0 animate-spin text-foreground/60">⟳</span>
            {:else}
              <ChevronDownIcon size={16} class="ml-1 flex-shrink-0 text-foreground/60" />
            {/if}
          </DropdownMenuTrigger>
          <DropdownMenuContent class="w-64 z-50">
            <DropdownMenuItem onclick={selectSelf}>
              <div class="flex items-center gap-2 w-full">
                <div class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-semibold">
                  U
                </div>
                <span class="flex-1 truncate">Self</span>
              </div>
            </DropdownMenuItem>
            {#if isOwner}
              <DropdownMenuItem onclick={selectOwner}>
                <div class="flex items-center gap-2 w-full">
                  <div class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-yellow-500 text-primary-foreground text-xs font-semibold">
                    O
                  </div>
                  <span class="flex-1 truncate">Owner</span>
                </div>
              </DropdownMenuItem>
            {/if}
            {#if servers.length > 0}
              <div class="h-px bg-border my-1"></div>
            {/if}
            {#each servers as server}
              <DropdownMenuItem onclick={() => selectServer(server.object_id)}>
                <div class="flex items-center gap-2 w-full">
                  {#if server.icon_url}
                    <Avatar class="h-6 w-6 flex-shrink-0">
                      <AvatarImage src={server.icon_url} alt={server.object_name} />
                      <AvatarFallback class="text-xs">{getServerInitials(server.object_name)}</AvatarFallback>
                    </Avatar>
                  {:else}
                    <div class="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                      {getServerInitials(server.object_name)}
                    </div>
                  {/if}
                  <span class="flex-1 truncate">{server.object_name}</span>
                </div>
              </DropdownMenuItem>
            {/each}
          </DropdownMenuContent>
        </DropdownMenu>
      {:else}
        <a href="/" class="flex items-center gap-2">
          <h1 class="text-xl font-bold text-primary">{brandDomain}</h1>
        </a>
      {/if}

      {#if resolvedRoute && isServerRoute}
        <nav aria-label="Breadcrumb" class="hidden min-w-0 items-center gap-1.5 text-sm md:flex">
          {#each breadcrumbItems as item, index (item + index)}
            {#if index > 0}<span class="text-muted-foreground/40">/</span>{/if}
            <span class="truncate {index === breadcrumbItems.length - 1 ? 'font-medium text-foreground' : 'text-muted-foreground'}">{item}</span>
          {/each}
        </nav>
      {/if}
    </div>

    <div class="flex items-center gap-4">
      {#if canSeeRsiCompare}
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger>
              <a
                href={rsiStoreUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="flex items-center justify-center gap-1.5 text-xs text-muted-foreground p-1.5 md:px-2 md:py-1 rounded-md border border-border/50 bg-muted/30 hover:bg-muted/50 hover:text-foreground transition-colors"
                aria-label="CoolBot RSI extension – open in Chrome Web Store"
                onclick={(e) => {
                  if ($rsiExtensionInstalled === false) {
                    e.preventDefault();
                    checkRsiExtension();
                  }
                }}
              >
                {#if $rsiExtensionInstalled === true}
                  <CheckCircle2 class="h-3.5 w-3.5 text-success shrink-0" />
                  <span class="hidden md:inline">RSI ext</span>
                {:else if $rsiExtensionInstalled === false}
                  <AlertTriangle class="h-3.5 w-3.5 text-warning shrink-0" />
                  <span class="hidden md:inline">RSI ext</span>
                {:else}
                  <Loader2 class="h-3.5 w-3.5 shrink-0 animate-spin" />
                  <span class="hidden md:inline">RSI ext</span>
                {/if}
              </a>
            </TooltipTrigger>
            <TooltipContent side="bottom" class="text-xs">
              {#if $rsiExtensionInstalled === true}
                CoolBot RSI extension is installed. Use Compare to fetch roster. Click to open extension page.
              {:else if $rsiExtensionInstalled === false}
                Not detected. Click to retry detection (or open in new tab to install from Chrome Web Store).
              {:else}
                Checking for CoolBot RSI extension…
              {/if}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      {/if}
      <WebSocketStatus />
      <ThemePicker />
      
      {#if gitRef || gitSha}
        <div class="hidden md:flex flex-col items-end text-right text-xs text-muted-foreground mr-2" aria-label="Deployment information">
          {#if gitSha}
            <span title={gitSha || ''}>{gitShaDisplay}</span>
          {/if}
          {#if gitRef}
            <span title={gitRef}>{gitRef}</span>
          {/if}
        </div>
      {/if}

      {#if !user}
        <Button href="/auth/signin" variant="default" size="sm">
          Sign in
        </Button>
      {/if}
    </div>
  </div>
</header>

