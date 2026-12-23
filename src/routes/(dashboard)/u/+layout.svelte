<script lang="ts">
  import { page, navigating } from '$app/state';
  import { onMount } from 'svelte';
  import { theme } from '$lib/stores/theme';
  import { checkRsiExtension } from '$lib/stores/rsiExtension';
  import { liveGuildPermissionsStore } from '$lib/stores/liveGuildPermissionsStore';
  import { serverStore } from '$lib/stores/serverStore';
  import { setCurrentGuildMentionServer } from '$lib/stores/discordMentionStore';
  import DashboardHeader from './[server]/DashboardHeader.svelte';
  import DashboardSidebar from './[server]/DashboardSidebar.svelte';
  import * as Sidebar from '$lib/components/ui/sidebar';
  import FireworksOverlay from '$lib/components/FireworksOverlay.svelte';
  import DonationBanner from '$lib/components/DonationBanner.svelte';
  import DashboardTraceCollector from '$lib/components/DashboardTraceCollector.svelte';

  let { data, children } = $props();
  const user = data.session?.user;
  const servers = data.servers || [];

  const isOwner = data.isOwner || false;
  const ownerNavItems = data.ownerNavItems || null;
  const gitRef = $derived(data.git?.ref ?? 'local');
  const gitSha = $derived(data.git?.sha ?? 'local');
  
  let currentTheme = $state('dark');
  theme.subscribe((t) => {
    currentTheme = t;
  });

  // Check if fireworks should be active based on date
  function isFireworksActive(): boolean {
    return false; // Fireworks disabled
  }

  let showFireworks = $derived(currentTheme === 'league' && isFireworksActive());

  // Get current server permissions
  function getCurrentServerId(pathname: string): string | null {
    if (!pathname) return null;
    const match = pathname.match(/\/(?:s|u|o)\/([^\/]+)/);
    if (!match) return null;

    const candidate = match[1];
    if (
      candidate === 'self' ||
      candidate === 'user' ||
      candidate === 'owner' ||
      candidate === 'select-server' ||
      candidate === 'federation'
    ) {
      return null;
    }

    return candidate;
  }

  let currentServerId = $derived(getCurrentServerId(page.url.pathname));
  // Server routes render as full-viewport workspaces (pages own their scrolling).
  const fillMode = $derived(!!currentServerId);

  // Layout-derived permissions (from initial load)
  let layoutServerPermissions = $derived.by(() => {
    if (!currentServerId) return null;
    // The guild layout adds feature-scoped access such as Comms. The server
    // picker only contains the bulk membership permission summary.
    if (page.data?.serverId === currentServerId && page.data?.permissions) {
      return page.data.permissions;
    }
    return servers.find((server) => server.object_id === currentServerId)?.permissions ?? null;
  });
  let layoutRosterPermissions = $derived(page.data?.rosterPermissions || null);
  let layoutPollPermissions = $derived(page.data?.pollPermissions || null);
  let layoutRosterShowcaseEnabled = $derived(page.data?.rosterShowcaseEnabled ?? false);
  let layoutRosterVotingEnabled = $derived(page.data?.rosterVotingEnabled ?? false);

  // Use live WebSocket-updated permissions when available for current server (no full reload)
  let currentServerPermissions = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && currentServerId && live.guildId === currentServerId) return live.permissions;
    return layoutServerPermissions;
  });
  let rosterPermissions = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && currentServerId && live.guildId === currentServerId) return live.rosterPermissions;
    return layoutRosterPermissions;
  });
  let pollPermissions = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && currentServerId && live.guildId === currentServerId) return live.pollPermissions;
    return layoutPollPermissions;
  });
  let rosterShowcaseEnabled = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && currentServerId && live.guildId === currentServerId) return live.rosterShowcaseEnabled;
    return layoutRosterShowcaseEnabled;
  });
  let rosterVotingEnabled = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && currentServerId && live.guildId === currentServerId) return live.rosterVotingEnabled ?? false;
    return layoutRosterVotingEnabled;
  });

  // Get current server data from page data
  let currentServer = $derived(
    currentServerId && servers.length > 0
      ? servers.find((s) => s.object_id === currentServerId) || null
      : null
  );

  $effect(() => {
    if (currentServerId) return;
    liveGuildPermissionsStore.clear();
    serverStore.clear();
    setCurrentGuildMentionServer('');
  });

  let canSeeRsiCompare = $derived(!!currentServerPermissions?.rsiCompare);

  let sidebarOpen = $state(true);
  
  // Check if we're on a fullscreen editor page (workflow edit, KB edit, or compare section)
  const isFullscreenEditorPage = $derived(
    (page.url.pathname.includes('/workflow/') &&
      (page.url.pathname.endsWith('/edit') || page.url.pathname.endsWith('/new/edit'))) ||
    (page.url.pathname.includes('/kb/') && page.url.pathname.endsWith('/edit')) ||
    /\/u\/[^/]+\/compare(\/|$)/.test(page.url.pathname)
  );

  const isOpsRoute = $derived(/^\/u\/[^/]+\/ops\/?$/.test(page.url.pathname));
  const isOpsFocusMode = $derived(isOpsRoute);
  
  onMount(() => {
    // Detect CoolBot RSI extension: content script posts COOLBOT_RSI_EXTENSION_READY on load,
    // or we get COOLBOT_RSI_LAST_RUN / COOLBOT_RSI_PONG from a probe (see rsiExtension store).
    checkRsiExtension();

    return () => {
    };
  });
</script>

<DashboardTraceCollector {gitRef} {gitSha} />

<div class="dashboard-shell flex h-screen flex-col overflow-hidden">
  {#if !isOpsFocusMode}
    <DashboardHeader
      {user}
      {gitRef}
      {gitSha}
      {servers}
      {currentServer}
      {currentServerId}
      {isOwner}
      {canSeeRsiCompare}
      currentServerPermissions={currentServerPermissions}
      {rosterPermissions}
      pollPermissions={pollPermissions}
      {rosterShowcaseEnabled}
      {rosterVotingEnabled}
    />
  {/if}

  {#if showFireworks}
    <FireworksOverlay />
  {/if}

  <Sidebar.Provider
    class="sidebar-with-header flex-1 min-h-0 {isOpsFocusMode ? 'ops-no-sidebar-gutter' : ''}"
    bind:open={sidebarOpen}
  >
    {#if !isOpsFocusMode}
      <DashboardSidebar {user} {servers} {currentServerPermissions} {currentServer} {currentServerId} {rosterPermissions} pollPermissions={pollPermissions} {rosterShowcaseEnabled} {rosterVotingEnabled} {isOwner} {ownerNavItems} />
    {/if}
    
    <!-- Main content area (not the sidebar). p-2 = 8px on top/left/right; bottom space is a spacer so it's inside the scroll flow. -->
    <Sidebar.Inset
      class="dashboard-main-shell relative flex flex-col min-h-0 {fillMode || isFullscreenEditorPage || isOpsFocusMode ? 'p-0 overflow-hidden' : 'overflow-y-auto p-2 pb-0'}"
      style="max-width: 100%; box-sizing: border-box;"
    >
      {#if navigating.to !== null}
        <div class="nav-bar absolute inset-x-0 top-0 z-30 h-0.5" aria-hidden="true"></div>
      {/if}
      <div class="inset-content flex-1 min-h-0 flex flex-col min-w-0 {fillMode || isFullscreenEditorPage || isOpsFocusMode ? 'h-full' : ''}">
        <div
          class="{fillMode
            ? 'flex h-full min-h-0 flex-1 flex-col overflow-y-auto'
            : isFullscreenEditorPage
              ? 'flex-1 min-h-full'
              : isOpsFocusMode
                ? 'flex min-h-0 flex-1 flex-col'
                : 'min-h-full'}">
          {#if children}{@render children()}{/if}
          {#if !fillMode && !isFullscreenEditorPage && !isOpsFocusMode}
            <div class="h-2 shrink-0" aria-hidden="true"></div>
          {/if}
        </div>
      </div>
    </Sidebar.Inset>
  </Sidebar.Provider>

  {#if !isOpsFocusMode}
    <DonationBanner donateUrl={data.site?.donateUrl} />
  {/if}
</div>

<style>
  .nav-bar {
    background: linear-gradient(90deg, transparent, hsl(var(--primary)), transparent);
    background-size: 40% 100%;
    background-repeat: no-repeat;
    animation: nav-slide 1s linear infinite;
  }
  @keyframes nav-slide {
    from {
      background-position: -40% 0;
    }
    to {
      background-position: 140% 0;
    }
  }
</style>
