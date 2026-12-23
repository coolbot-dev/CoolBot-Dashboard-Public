<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import { navigating, page } from '$app/state';
  import DonationBanner from '$lib/components/DonationBanner.svelte';
  import { liveGuildPermissionsStore } from '$lib/stores/liveGuildPermissionsStore';
  import { sidebarSettings } from '$lib/stores/sidebarSettingsStore';
  import DashboardV2Header from './DashboardV2Header.svelte';
  import DashboardV2PageFrame from './DashboardV2PageFrame.svelte';
  import DashboardV2Sidebar from './DashboardV2Sidebar.svelte';
  import {
    getServerNavLabels,
    getVisibleServerNavNodes,
    groupServerNavNodes,
    resolveServerRoute,
    type DashboardNavContext
  } from './nav';

  interface Props {
    data: any;
    children?: Snippet;
  }

  let { data, children }: Props = $props();

  let sidebarCollapsed = $state(false);
  let mobileSidebarOpen = $state(false);

  const currentServerId = $derived.by(() => {
    const match = page.url.pathname.match(
      /^\/u\/(?!self(?:\/|$)|owner(?:\/|$)|select-server(?:\/|$)|user(?:\/|$))([^/]+)/
    );
    return match ? match[1] : null;
  });

  const currentServer = $derived.by(() => {
    if (!currentServerId) return null;
    return (
      page.data?.server ??
      data.servers?.find((server: any) => server.object_id === currentServerId) ??
      null
    );
  });

  const serverListPermissions = $derived(
    data.servers?.find((server: any) => server.object_id === currentServerId)?.permissions ?? null
  );
  const contextPermissions = $derived(page.data?.permissions ?? null);
  const layoutRosterPermissions = $derived(page.data?.rosterPermissions ?? null);
  const layoutPollPermissions = $derived(page.data?.pollPermissions ?? null);
  const layoutRosterShowcaseEnabled = $derived(page.data?.rosterShowcaseEnabled ?? false);
  const layoutRosterVotingEnabled = $derived(page.data?.rosterVotingEnabled ?? false);

  const currentServerPermissions = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && currentServerId && live.guildId === currentServerId) return live.permissions;
    return serverListPermissions ?? contextPermissions;
  });

  const rosterPermissions = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && currentServerId && live.guildId === currentServerId) return live.rosterPermissions;
    return layoutRosterPermissions;
  });

  const pollPermissions = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && currentServerId && live.guildId === currentServerId) return live.pollPermissions;
    return layoutPollPermissions;
  });

  const rosterShowcaseEnabled = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && currentServerId && live.guildId === currentServerId) {
      return live.rosterShowcaseEnabled;
    }
    return layoutRosterShowcaseEnabled;
  });

  const rosterVotingEnabled = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && currentServerId && live.guildId === currentServerId) {
      return live.rosterVotingEnabled ?? false;
    }
    return layoutRosterVotingEnabled;
  });

  const navContext = $derived<DashboardNavContext>({
    serverId: currentServerId ?? '',
    permissions: currentServerPermissions,
    rosterPermissions,
    pollPermissions,
    rosterShowcaseEnabled,
    rosterVotingEnabled
  });

  const visibleNavNodes = $derived(
    currentServerId
      ? sidebarSettings.applyToItems(
          getVisibleServerNavNodes(navContext),
          currentServerId,
          $sidebarSettings
        )
      : []
  );

  const navGroups = $derived(groupServerNavNodes(visibleNavNodes));
  const resolvedRoute = $derived(
    currentServerId ? resolveServerRoute(page.url.pathname, navContext) : null
  );
  const serverLabels = $derived(
    currentServerId ? getServerNavLabels(navContext) : []
  );

  $effect(() => {
    page.url.pathname;
    mobileSidebarOpen = false;
  });

  onMount(() => {
    void sidebarSettings.hydrate();

    try {
      sidebarCollapsed = localStorage.getItem('dashboard-v2-sidebar-collapsed') === 'true';
    } catch {
      sidebarCollapsed = false;
    }
  });

  function persistSidebarCollapsed(value: boolean) {
    sidebarCollapsed = value;

    try {
      localStorage.setItem('dashboard-v2-sidebar-collapsed', value ? 'true' : 'false');
    } catch {
      // Non-fatal in private mode or storage-constrained environments.
    }
  }

  function toggleSidebar() {
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
      mobileSidebarOpen = !mobileSidebarOpen;
      return;
    }

    persistSidebarCollapsed(!sidebarCollapsed);
  }
</script>

<div class="flex h-screen flex-col overflow-hidden bg-background">
  <DashboardV2Header
    servers={data.servers || []}
    {currentServer}
    {currentServerId}
    isOwner={data.isOwner || false}
    gitRef={data.git?.ref ?? null}
    gitSha={data.git?.sha ?? null}
    {resolvedRoute}
    {sidebarCollapsed}
    onToggleSidebar={toggleSidebar}
  />

  <div class="flex min-h-0 flex-1">
    <DashboardV2Sidebar
      user={data.session?.user}
      {currentServer}
      {currentServerId}
      {navGroups}
      {resolvedRoute}
      collapsed={sidebarCollapsed}
      mobileOpen={mobileSidebarOpen}
      isOwner={data.isOwner || false}
      {serverLabels}
      onToggleCollapsed={toggleSidebar}
      onCloseMobile={() => {
        mobileSidebarOpen = false;
      }}
    />

    <main class="min-w-0 flex-1 overflow-hidden">
      <div class:navigating={navigating.to !== null} class="flex h-full min-h-0 min-w-0 flex-col transition-opacity duration-150">
        <DashboardV2PageFrame
          {currentServer}
          {resolvedRoute}
        >
          {#if children}
            {@render children()}
          {/if}
        </DashboardV2PageFrame>
      </div>
    </main>
  </div>

  <DonationBanner donateUrl={data.site?.donateUrl} />
</div>

<style>
  .navigating {
    opacity: 0.45;
  }
</style>
