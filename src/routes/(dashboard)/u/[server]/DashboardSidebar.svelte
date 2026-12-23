<script lang="ts">
  import { page } from '$app/state';
  import { goto, invalidateAll, preloadCode } from '$app/navigation';
  import { onMount } from 'svelte';
  import * as Sidebar from '$lib/components/ui/sidebar';
  import {
    ActivityIcon,
    AnalyticsIcon,
    EditIcon,
    HomeIcon,
    CompboardsIcon,
    LockIcon,
    MoreVerticalIcon,
    RostersIcon,
    SignOutIcon,
    TimelineIcon,
    ToolsIcon
  } from '$lib/components/icons';
  import { Banana, BarChart3, BookOpen, CheckSquare, CreditCard, DollarSign, Download, FileText, Gift, GitCompare, LayoutDashboard, MessageSquare, Package2, PanelLeft, PlayCircle, Receipt, Settings, Sparkles, Store, Ticket, Trophy, Workflow } from 'lucide-svelte';
  import { rsiExtensionStoreUrl } from '$lib/config/brandConstants';
  import SidebarSettings from '$lib/components/SidebarSettings.svelte';
  import { sidebarSettings } from '$lib/stores/sidebarSettingsStore';
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    DropdownMenuCheckboxItem
  } from '$lib/components/ui/dropdown-menu';
  import {
    Popover,
    PopoverContent,
    PopoverTrigger,
    PopoverClose
  } from '$lib/components/ui/popover';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Button } from '$lib/components/ui/button';
  import { signOut } from '@auth/sveltekit/client';
  import { liveGuildPermissionsStore } from '$lib/stores/liveGuildPermissionsStore';
  import { serverStore } from '$lib/stores/serverStore';
  import { setCurrentGuildMentionServer } from '$lib/stores/discordMentionStore';

  async function handleSignOut() {
    await signOut();
    goto('/');
  }
  import { cn } from '$lib/utils';
  import { useSidebar } from '$lib/components/ui/sidebar/context.svelte';
  import { Collapsible } from 'bits-ui';
  import { ChevronRight } from 'lucide-svelte';
  import {
    getGroupedServerDashboardNavLabels,
    getServerDashboardNavLabels,
    getVisibleServerDashboardChildren,
    getVisibleServerDashboardNavNodes,
    groupServerDashboardNavNodes,
    resolveServerDashboardRoute,
    type ServerDashboardContext,
    type ServerDashboardNavNode,
    type ServerDashboardResolvedChild
  } from '$lib/dashboard/serverShell';

  interface Props {
    user?: any;
    servers?: any[];
    currentServerPermissions?: any;
    currentServer?: any;
    currentServerId?: string | null;
    isOwner?: boolean;
    rosterPermissions?: {
      canCreate?: boolean;
      canManage?: boolean;
      canView?: boolean;
    };
    /** When true, Showcase sub-item is shown for managers (requires roster_showcase feature option) */
    rosterShowcaseEnabled?: boolean;
    /** When true, Vote sub-item is shown when roster_voting_enabled is set (requires roster feature role to see Rosters) */
    rosterVotingEnabled?: boolean;
    pollPermissions?: {
      canCreate?: boolean;
      canManage?: boolean;
      canView?: boolean;
    };
    ownerNavItems?: Array<{ label: string; href: string; hasSubItems?: boolean }> | null;
  }

  let {
    user,
    servers = [],
    currentServerPermissions = null,
    currentServer = null,
    currentServerId = null,
    isOwner = false,
    rosterPermissions = undefined,
    rosterShowcaseEnabled = false,
    rosterVotingEnabled = false,
    pollPermissions = undefined,
    ownerNavItems = null
  }: Props = $props();

  let currentPath = $derived(page.url.pathname);
  const sidebar = useSidebar();
  let isCollapsed = $derived(sidebar.state === 'collapsed');
  let popoverOpenStates = $state<Record<string, boolean>>({});
  let settingsOpen = $state(false);

  onMount(() => {
    sidebarSettings.hydrate();
  });
  
  
  // Helper to get/set popover state reactively
  function getPopoverState(key: string): boolean {
    return popoverOpenStates[key] ?? false;
  }
  
  function setPopoverState(key: string, value: boolean) {
    popoverOpenStates[key] = value;
    popoverOpenStates = { ...popoverOpenStates };
  }

  function clearGuildContext() {
    liveGuildPermissionsStore.clear();
    serverStore.clear();
    setCurrentGuildMentionServer('');
  }

  async function navigateToSelfRoute(href: string) {
    clearGuildContext();
    await goto(href);
  }

  let basePath = $derived('/u');

  let serverNavItems = $derived.by(() => {
    if (!currentServerId || !currentServerPermissions) return [];

    const allItems = [
      { label: 'Lifecycle', href: `${basePath}/${currentServerId}/lifecycle`, icon: ActivityIcon, requires: 'lifecycle' },
      { label: 'Timeline', href: `${basePath}/${currentServerId}/timeline`, icon: TimelineIcon, requires: 'timelines' },
      { label: 'RSI Compare', href: `${basePath}/${currentServerId}/compare/v2`, icon: GitCompare, requires: 'rsiCompare', hasSubItems: true },
      { label: 'Rosters', href: `${basePath}/${currentServerId}/roster/list`, icon: RostersIcon, requires: 'rosters', hasSubItems: true },
      { label: 'CCUs', href: `${basePath}/${currentServerId}/ccus`, icon: Store, requires: 'manage' },
      { label: 'Polls', href: `${basePath}/${currentServerId}/poll/list`, icon: BarChart3, requires: 'polls' },
      { label: 'Analytics', href: `${basePath}/${currentServerId}/analytics`, icon: AnalyticsIcon, requires: 'analytics', hasSubItems: true },
      { label: 'Audit', href: `${basePath}/${currentServerId}/audit`, icon: FileText, requires: 'manage' },
      { label: 'Leaderboard', href: `${basePath}/${currentServerId}/analytics/leaderboard`, icon: Trophy, requires: 'analyticsEnabled' }, // Visible when analytics is enabled
      { label: 'Top Earners', href: `${basePath}/${currentServerId}/economy/leaderboard`, icon: Receipt, requires: 'economy' }, // Visible when economy is enabled
      { label: 'AI', href: `${basePath}/${currentServerId}/ai`, icon: Sparkles, requires: 'ai', hasSubItems: true },
      { label: 'Guild KB', href: `${basePath}/${currentServerId}/kb`, icon: BookOpen, requires: 'guildKb' },
      { label: 'Tickets', href: `${basePath}/${currentServerId}/tickets`, icon: Ticket, requires: 'tickets', hasSubItems: true },
      { label: 'Workflows', href: `${basePath}/${currentServerId}/workflow`, icon: Workflow, requires: 'manage', hasSubItems: true },
      { label: 'Misc', href: `${basePath}/${currentServerId}/components/list`, icon: Banana, requires: 'manage', hasSubItems: true },
      { label: 'Edit Server', href: `${basePath}/${currentServerId}/edit`, icon: EditIcon, requires: 'manage' }
    ];

    const available = allItems.filter((item) => item.requires === null || currentServerPermissions[item.requires] === true);

    if (available.length === 0) {
      return [{ label: 'No Access', href: `${basePath}/${currentServerId}/nothing`, icon: LockIcon, isNothing: true }];
    }

    // Sort items alphabetically by label
    const sorted = available.sort((a, b) => a.label.localeCompare(b.label));

    // Apply user's saved order/visibility for this server
    return sidebarSettings.applyToItems(sorted, currentServerId, $sidebarSettings);
  });

  // Full permission-filtered list (before visibility/order customization) — used by settings dialog
  let allServerNavLabels = $derived.by(() => {
    if (!currentServerId || !currentServerPermissions) return [];
    const allItems = [
      { label: 'Lifecycle', requires: 'lifecycle' },
      { label: 'Timeline', requires: 'timelines' },
      { label: 'RSI Compare', requires: 'rsiCompare' },
      { label: 'Rosters', requires: 'rosters' },
      { label: 'CCUs', requires: 'manage' },
      { label: 'Polls', requires: 'polls' },
      { label: 'Analytics', requires: 'analytics' },
      { label: 'Audit', requires: 'manage' },
      { label: 'Leaderboard', requires: 'analyticsEnabled' },
      { label: 'Top Earners', requires: 'economy' },
      { label: 'AI', requires: 'ai' },
      { label: 'Guild KB', requires: 'guildKb' },
      { label: 'Tickets', requires: 'tickets' },
      { label: 'Workflows', requires: 'manage' },
      { label: 'Misc', requires: 'manage' },
      { label: 'Edit Server', requires: 'manage' }
    ];
    return allItems
      .filter(item => item.requires === null || currentServerPermissions[item.requires] === true)
      .sort((a, b) => a.label.localeCompare(b.label))
      .map(item => item.label);
  });

  const RSI_SCRAPER_EXTENSION_URL = rsiExtensionStoreUrl();

  // Generic function to get sub-items for any menu item
  function getSubItems(item: any): Array<{ label: string; href: string; external?: boolean }> {
    if (item.label === 'RSI Compare') {
      const allSubItems = [
        { label: 'Compare', href: `${basePath}/${currentServerId}/compare/v2` },
        { label: 'Reports', href: `${basePath}/${currentServerId}/compare/reports` },
        { label: 'Config', href: `${basePath}/${currentServerId}/compare/config`, requiresManage: true },
        { label: 'Chrome extension', href: RSI_SCRAPER_EXTENSION_URL, external: true }
      ];
      return allSubItems.filter(subItem => !subItem.requiresManage || currentServerPermissions?.manage === true);
    }
    if (item.label === 'Rosters') {
      const allSubItems = [
        { label: 'List', href: `${basePath}/${currentServerId}/roster/list` },
        { label: 'Calendar', href: `${basePath}/${currentServerId}/roster/calendar` },
        { label: 'Vote', href: `${basePath}/${currentServerId}/roster/vote`, requiresVotingEnabled: true },
        { label: 'Archive', href: `${basePath}/${currentServerId}/roster/archive`, requiresCreateOrManage: true },
        { label: 'Showcase', href: `${basePath}/${currentServerId}/roster/showcase`, requiresCreateOrManage: true },
        { label: 'Overview', href: `${basePath}/${currentServerId}/roster/overview`, requiresCreateOrManage: true },
        { label: 'Federation', href: `${basePath}/${currentServerId}/roster/federation` }
      ];

      // Filter based on roster permissions; Showcase only when roster_showcase option enabled and user can manage/create;
      // Vote when roster voting is enabled and user can view rosters or manage/create them
      return allSubItems.filter(subItem => {
        if ((subItem as any).requiresVotingEnabled) {
          return (
            rosterVotingEnabled === true &&
            (rosterPermissions?.canView === true ||
              rosterPermissions?.canCreate === true ||
              rosterPermissions?.canManage === true)
          );
        }
        if (subItem.requiresManage) {
          return rosterPermissions?.canManage === true;
        }
        if (subItem.requiresCreateOrManage) {
          const hasPermission = rosterPermissions?.canManage === true || rosterPermissions?.canCreate === true;
          if (subItem.label === 'Showcase') {
            return rosterShowcaseEnabled && hasPermission;
          }
          return hasPermission;
        }
        return true;
      });
    }
    if (item.label === 'Tickets') {
      const ticketItems = [
        { label: 'Active', href: `${basePath}/${currentServerId}/tickets` },
        { label: 'Archived', href: `${basePath}/${currentServerId}/tickets/archived` }
      ];
      if (currentServerPermissions?.ticketPermissions?.configure === true) {
        ticketItems.push({ label: 'Categories', href: `${basePath}/${currentServerId}/tickets/categories` });
      }
      return ticketItems;
    }
    if (item.label === 'Workflows') {
      return [
        { label: 'All Workflows', href: `${basePath}/${currentServerId}/workflow` },
        { label: 'Global Variables', href: `${basePath}/${currentServerId}/workflow/variables` },
        { label: 'API Keys', href: `${basePath}/${currentServerId}/apikeys` },
        { label: 'Documentation', href: `${basePath}/${currentServerId}/workflow/docs` }
      ];
    }
    if (item.label === 'Analytics') {
      const allSubItems = [
        { label: 'Overview', href: `${basePath}/${currentServerId}/analytics` },
        { label: 'Insights', href: `${basePath}/${currentServerId}/analytics/insights` },
        { label: 'Activities', href: `${basePath}/${currentServerId}/analytics/activities` },
        { label: 'Users', href: `${basePath}/${currentServerId}/analytics/users` },
        { label: 'Channels', href: `${basePath}/${currentServerId}/analytics/channels` },
        { label: 'Patterns', href: `${basePath}/${currentServerId}/analytics/patterns` },
        { label: 'Roles', href: `${basePath}/${currentServerId}/analytics/roles` },
        { label: 'Lifecycle', href: `${basePath}/${currentServerId}/analytics/lifecycle` },
        { label: 'Config', href: `${basePath}/${currentServerId}/analytics/config`, requiresManage: true }
      ];
      return allSubItems.filter(subItem => !subItem.requiresManage || currentServerPermissions?.manage === true);
    }
    if (item.label === 'AI') {
      return [
        { label: 'Config', href: `${basePath}/${currentServerId}/ai` },
        { label: 'Usage', href: `${basePath}/${currentServerId}/ai/usage` }
      ];
    }
    if (item.label === 'Misc') {
      return [
        { label: 'Components', href: `${basePath}/${currentServerId}/components/list` }
      ];
    }
    if (item.label === 'Economy') {
      return [
        { label: 'Overview', href: `${basePath}/self/economy` },
        { label: 'Stock Trading', href: `${basePath}/self/economy/stocks` },
        { label: 'Transactions', href: `${basePath}/self/economy/transactions` },
        { label: 'Actions', href: `${basePath}/self/economy/actions` },
      ];
    }
    if (item.label === 'Metrics') {
      return [
        { label: 'Overview', href: `${basePath}/owner/metrics` },
        { label: 'Requests', href: `${basePath}/owner/metrics/requests` },
        { label: 'Database', href: `${basePath}/owner/metrics/database` },
        { label: 'Commands', href: `${basePath}/owner/metrics/commands` },
        { label: 'Endpoints', href: `${basePath}/owner/metrics/endpoints` },
        { label: 'System', href: `${basePath}/owner/metrics/system` },
        { label: 'Discord Ping', href: `${basePath}/owner/metrics/discord` },
        { label: 'History', href: `${basePath}/owner/metrics/history` },
        { label: 'Histograms', href: `${basePath}/owner/metrics/histograms` },
      ];
    }
    if (item.label === 'Logs') {
      return [
        { label: 'Log files', href: `${basePath}/owner/logs` },
        { label: 'Live Log', href: `${basePath}/owner/live-log` },
      ];
    }
    // Add more sub-item definitions here as needed
    return [];
  }

  // Generic function to check if a parent item with sub-items is expanded
  function isParentExpanded(item: any): boolean {
    if (!item.hasSubItems) {
      return false;
    }
    const subItems = getSubItems(item);
    if (subItems.some(subItem => isSubItemActive(subItem.href, item))) {
      return true;
    }
    
    // Special case for RSI Compare: expand when on compare, reports, report detail, or config
    if (item.label === 'RSI Compare' && currentServerId) {
      if (currentPath.startsWith(`${basePath}/${currentServerId}/compare`)) return true;
    }
    // Special case for Rosters: also expand when on individual roster pages like /roster/[rosterid]
    if (item.label === 'Rosters' && currentServerId) {
      const rosterPattern = new RegExp(`^${basePath}/${currentServerId}/roster/[^/]+$`);
      if (rosterPattern.test(currentPath)) {
        return true;
      }
      // Also match archive roster pages
      const archiveRosterPattern = new RegExp(`^${basePath}/${currentServerId}/roster/archive/[^/]+$`);
      if (archiveRosterPattern.test(currentPath)) {
        return true;
      }
    }
    
    // Special case for Analytics: also expand when on user detail pages, insights, or compatibility
    if (item.label === 'Analytics' && currentServerId) {
      const userDetailPattern = new RegExp(`^${basePath}/${currentServerId}/analytics/users/[^/]+$`);
      if (userDetailPattern.test(currentPath)) {
        return true;
      }
      // Also expand for insights and chat pages
      if (currentPath === `${basePath}/${currentServerId}/analytics/insights`) {
        return true;
      }
    }
    // Special case for Guild KB: expand when on kb, kb/new/edit, or kb/[slugOrId]
    if (item.label === 'Guild KB' && currentServerId) {
      if (currentPath.startsWith(`${basePath}/${currentServerId}/kb`)) return true;
    }
    // Special case for Tickets: expand when on tickets path
    if (item.label === 'Tickets' && currentServerId) {
      if (currentPath.startsWith(`${basePath}/${currentServerId}/tickets`)) return true;
    }
    
    // Special case for Metrics: also expand when on request detail pages
    if (item.label === 'Metrics') {
      const requestDetailPattern = new RegExp(`^${basePath}/owner/metrics/requests/[^/]+$`);
      if (requestDetailPattern.test(currentPath)) {
        return true;
      }
    }
    // Special case for Logs: expand when on log files or live log
    if (item.label === 'Logs') {
      if (currentPath.startsWith(`${basePath}/owner/logs`) || currentPath.startsWith(`${basePath}/owner/live-log`)) {
        return true;
      }
    }

    // Special case for Misc: expand when on any misc sub-item page
    if (item.label === 'Misc') {
      const subItems = getSubItems(item);
      if (subItems.some(subItem => {
        if (subItem.href.includes('/compare/') && currentServerId) {
          return currentPath.includes(`/compare/${currentServerId}`);
        }
        return currentPath.startsWith(subItem.href) || currentPath === subItem.href;
      })) {
        return true;
      }
    }
    
    return false;
  }

  // Generic function to check if a parent item with sub-items is active
  function isParentActive(item: any): boolean {
    if (!item.hasSubItems) return false;
    const subItems = getSubItems(item);
    if (subItems.some(subItem => isSubItemActive(subItem.href, item))) return true;
    
    // Special case for RSI Compare: match compare, reports, config
    if (item.label === 'RSI Compare' && currentServerId) {
      return currentPath.startsWith(`${basePath}/${currentServerId}/compare`);
    }
    // Special case for Rosters: also match individual roster pages like /roster/[rosterid]
    if (item.label === 'Rosters' && currentServerId) {
      const rosterPattern = new RegExp(`^${basePath}/${currentServerId}/roster/[^/]+$`);
      if (rosterPattern.test(currentPath)) return true;
      // Also match archive roster pages
      const archiveRosterPattern = new RegExp(`^${basePath}/${currentServerId}/roster/archive/[^/]+$`);
      if (archiveRosterPattern.test(currentPath)) return true;
    }
    
    // Special case for Analytics: also match user detail pages, insights, and compatibility
    if (item.label === 'Analytics' && currentServerId) {
      const userDetailPattern = new RegExp(`^${basePath}/${currentServerId}/analytics/users/[^/]+$`);
      if (userDetailPattern.test(currentPath)) return true;
      // Also match insights page
      if (currentPath === `${basePath}/${currentServerId}/analytics/insights`) return true;
    }
    // Special case for Guild KB: match any kb path
    if (item.label === 'Guild KB' && currentServerId) {
      return currentPath.startsWith(`${basePath}/${currentServerId}/kb`);
    }
    // Special case for Tickets: match any tickets path
    if (item.label === 'Tickets' && currentServerId) {
      return currentPath.startsWith(`${basePath}/${currentServerId}/tickets`);
    }
    // Special case for Economy: match economy pages
    if (item.label === 'Economy') {
      return currentPath.startsWith(`${basePath}/self/economy`);
    }
    
    // Special case for Metrics: match metrics pages
    if (item.label === 'Metrics') {
      return currentPath.startsWith(`${basePath}/owner/metrics`);
    }
    // Special case for Logs: match log files or live log
    if (item.label === 'Logs') {
      return currentPath.startsWith(`${basePath}/owner/logs`) || currentPath.startsWith(`${basePath}/owner/live-log`);
    }

    // Special case for Workflows: only match exact sub-item pages, not workflow edit pages
    if (item.label === 'Workflows') {
      const subItems = getSubItems(item);
      return subItems.some(subItem => currentPath === subItem.href);
    }
    if (item.label === 'Tickets') {
      const subItems = getSubItems(item);
      return subItems.some(subItem => currentPath === subItem.href) || currentPath.startsWith(`${basePath}/${currentServerId}/tickets/`);
    }
    
    // Special case for Misc: match any of the misc sub-items
    if (item.label === 'Misc') {
      const subItems = getSubItems(item);
      return subItems.some(subItem => {
        if (subItem.href.includes('/compare/') && currentServerId) {
          return currentPath.includes(`/compare/${currentServerId}`);
        }
        return currentPath.startsWith(subItem.href) || currentPath === subItem.href;
      });
    }
    
    return false;
  }

  // Generic function to check if a sub-item is active
  function isSubItemActive(href: string, parentItem: any): boolean {
    // Exact match
    if (currentPath === href) return true;
    
    // Check if current path starts with the sub-item href (but not for individual roster pages)
    // For RSI Compare sub-items
    if (parentItem?.label === 'RSI Compare') {
      // Compare: exact match for /compare/v2 (not /compare/reports or /compare/config)
      if (href === `${basePath}/${currentServerId}/compare/v2`) {
        return currentPath === href;
      }
      // Reports: match /compare/reports and /compare/reports/[id]
      if (href === `${basePath}/${currentServerId}/compare/reports`) {
        return currentPath === href || currentPath.startsWith(href + '/');
      }
      // Config: exact match
      if (href === `${basePath}/${currentServerId}/compare/config`) {
        return currentPath === href;
      }
      return false;
    }
    // For roster sub-items, only match if it's the exact sub-item page, not individual rosters
    if (parentItem?.label === 'Rosters') {
      // Only match exact sub-item pages, not individual roster pages
      return currentPath === href;
    }
    // For workflows sub-items
    if (parentItem?.label === 'Workflows') {
      // Only match exact sub-item pages (All Workflows, Global Variables, Documentation)
      // Don't match workflow edit pages (/workflow/[id]/edit) or other nested paths
      return currentPath === href;
    }
    // For analytics sub-items
    if (parentItem?.label === 'Analytics') {
      // Overview should only match exactly /analytics, not sub-pages
      if (href === `${basePath}/${currentServerId}/analytics`) {
        return currentPath === href;
      }
      // Insights should match exactly
      if (href === `${basePath}/${currentServerId}/analytics/insights`) {
        return currentPath === href;
      }
      // Other analytics sub-items (activities, users, config) can have nested paths
      return currentPath.startsWith(href + '/') || currentPath === href;
    }
    // For economy sub-items (self section, no server ID)
    if (parentItem?.label === 'Economy') {
      // Overview should only match exactly /self/economy, not sub-pages
      if (href === `${basePath}/self/economy`) {
        return currentPath === href || currentPath === `${basePath}/self/economy/`;
      }
      // Other economy sub-items should match exactly
      return currentPath === href;
    }
    // For metrics sub-items (owner section)
    if (parentItem?.label === 'Metrics') {
      // Overview should only match exactly /owner/metrics, not sub-pages
      if (href === `${basePath}/owner/metrics`) {
        return currentPath === href || currentPath === `${basePath}/owner/metrics/`;
      }
      // Other metrics sub-items can have nested paths (like requests/[requestId])
      return currentPath.startsWith(href + '/') || currentPath === href;
    }
    // For Logs sub-items (owner section)
    if (parentItem?.label === 'Logs') {
      // Log files: match /owner/logs and /owner/logs/[filename]
      if (href === `${basePath}/owner/logs`) {
        return currentPath === href || currentPath.startsWith(href + '/');
      }
      // Live Log: exact or with trailing slash
      if (href === `${basePath}/owner/live-log`) {
        return currentPath === href || currentPath.startsWith(href + '/');
      }
      return false;
    }
    // For AI sub-items
    if (parentItem?.label === 'AI') {
      // Config should only match exactly /ai, not /ai/credits
      if (href === `${basePath}/${currentServerId}/ai`) {
        return currentPath === href;
      }
      // Usage should match exactly /ai/usage
      if (href === `${basePath}/${currentServerId}/ai/usage`) {
        return currentPath === href;
      }
      return false;
    }
    // For Tickets sub-items: Active = exact /tickets, Archived = exact /tickets/archived, Categories = /tickets/categories or under
    if (parentItem?.label === 'Tickets' && currentServerId) {
      const ticketsBase = `${basePath}/${currentServerId}/tickets`;
      if (href === ticketsBase) {
        return currentPath === ticketsBase || currentPath === ticketsBase + '/';
      }
      if (href === `${ticketsBase}/archived`) {
        return currentPath === `${ticketsBase}/archived`;
      }
      if (href === `${ticketsBase}/categories`) {
        return currentPath === `${ticketsBase}/categories` || currentPath.startsWith(`${ticketsBase}/categories/`);
      }
      return false;
    }
    // For misc sub-items
    if (parentItem?.label === 'Misc') {
      // Compare has special handling
      if (href.includes('/compare/') && currentServerId) {
        return currentPath.includes(`/compare/${currentServerId}`);
      }
      // Other misc sub-items (Components, Billing) match exactly or with nested paths
      return currentPath.startsWith(href + '/') || currentPath === href;
    }
  // For other sub-items, allow nested paths
  return currentPath.startsWith(href + '/') || currentPath === href;
  }

  let serverRegistryContext = $derived.by<ServerDashboardContext | null>(() => {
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

  let groupedServerNavItems = $derived.by(() => {
    if (!currentServerId || !serverRegistryContext) return [];

    const visibleItems = sidebarSettings.applyToItems(
      getVisibleServerDashboardNavNodes(serverRegistryContext),
      currentServerId,
      $sidebarSettings
    );

    return groupServerDashboardNavNodes(visibleItems);
  });

  let resolvedServerRoute = $derived.by(() => {
    if (!serverRegistryContext) return null;
    return resolveServerDashboardRoute(currentPath, serverRegistryContext);
  });

  let serverRegistryLabels = $derived.by(() => {
    if (!serverRegistryContext) return [];
    return getServerDashboardNavLabels(serverRegistryContext);
  });
  let serverRegistryGroups = $derived.by(() => {
    if (!serverRegistryContext) return [];
    return getGroupedServerDashboardNavLabels(serverRegistryContext).map((entry) => ({
      label: entry.group.label,
      items: entry.labels
    }));
  });

  function getRegistrySubItems(item: ServerDashboardNavNode): ServerDashboardResolvedChild[] {
    if (!serverRegistryContext) return [];
    return getVisibleServerDashboardChildren(item, serverRegistryContext);
  }

  function isRegistryParentActive(item: ServerDashboardNavNode): boolean {
    return resolvedServerRoute?.node.id === item.id;
  }

  function isRegistrySubItemActive(item: ServerDashboardNavNode, child: ServerDashboardResolvedChild): boolean {
    return resolvedServerRoute?.node.id === item.id && resolvedServerRoute?.child?.id === child.id;
  }

  let selfNavItems = $derived(
    sidebarSettings.applyToItems(
      [
        { label: 'Todos', href: `${basePath}/self/todos`, icon: CheckSquare },
        { label: 'My CCUs', href: `${basePath}/self/ccus`, icon: Store },
        { label: 'Economy', href: `${basePath}/self/economy`, icon: DollarSign, hasSubItems: true },
        { label: 'Compboards', href: `${basePath}/user/compboards`, icon: CompboardsIcon },
        { label: 'Feedback', href: `${basePath}/self/feedback`, icon: MessageSquare }
      ],
      'global',
      $sidebarSettings
    )
  );

  // Owner nav items are now passed from server-side (only if user is owner)
  // This prevents information disclosure of owner-only features
  let processedOwnerNavItems = $derived.by(() => {
    if (!ownerNavItems) return [];
    
    // Map server-provided items to include icons
    const iconMap: Record<string, any> = {
      'Dashboard': LayoutDashboard,
      'Metrics': BarChart3,
      'Logs': FileText,
      'Export': Download,
      'Scheduled tasks': PlayCircle,
      'Feedback': MessageSquare,
      'Knowledge Base': FileText
    };
    
    return ownerNavItems.map(item => ({
      ...item,
      href: item.href.startsWith('/') ? item.href : `/${item.href}`, // Ensure href starts with /
      icon: iconMap[item.label] || FileText
    }));
  });

  let isOwnerPath = $derived(currentPath.startsWith(`${basePath}/owner`));

  function preloadOnHover(href: string) {
    preloadCode(href).catch(() => {});
  }

  function isActiveItem(item: any): boolean {
    if (item.isNothing && currentServerId) {
      return currentPath === `${basePath}/${currentServerId}/nothing`;
    }
    if (item.hasSubItems) {
      // For items with sub-items, check if any sub-item is active
      return isParentActive(item);
    }
    // Special case for Polls: highlight when on any poll page (list, create, detail, edit)
    if (item.label === 'Polls' && currentServerId) {
      return currentPath.startsWith(`${basePath}/${currentServerId}/poll`);
    }
    // Special case for Leaderboard: only highlight when on the leaderboard page itself, not other analytics pages
    if (item.label === 'Leaderboard') {
      return currentPath === item.href || currentPath.startsWith(item.href + '/');
    }
    // For other analytics-related items (not leaderboard), check if path includes analytics
    if (item.href.includes('/analytics') && !item.href.includes('/analytics/leaderboard') && currentServerId) {
      return currentPath.includes(`/${currentServerId}/analytics`) && !currentPath.includes('/analytics/leaderboard');
    }
    // For self section items (like API Keys, Economy), match exactly or with trailing slash
    if (item.href.includes('/self/')) {
      return currentPath === item.href || currentPath.startsWith(item.href + '/');
    }
    return currentPath.startsWith(item.href);
  }
</script>

<Sidebar.Root collapsible="icon" variant="sidebar" side="left">
  <Sidebar.Content>
            {#if isOwnerPath && processedOwnerNavItems.length > 0}
              <Sidebar.Group>
                <Sidebar.GroupLabel>Owner Tools</Sidebar.GroupLabel>
                <Sidebar.GroupContent>
                  <Sidebar.Menu>
                    {#each processedOwnerNavItems as item}
                      {@const Icon = item.icon}
                      {@const hasSubItems = 'hasSubItems' in item && item.hasSubItems === true}
                      {@const subItems = hasSubItems ? getSubItems(item) : []}
                      {@const parentIsActive = hasSubItems ? isParentActive(item) : false}
                      {@const parentIsExpanded = hasSubItems ? isParentExpanded(item) : false}
                      {@const defaultSubHref = hasSubItems && subItems.length > 0 ? subItems[0].href : item.href}
                      {#if hasSubItems}
                        {#if isCollapsed}
                          {@const popoverKey = `popover-owner-${item.label}`}
                          {@const getPopoverOpen = () => getPopoverState(popoverKey)}
                          {@const setPopoverOpen = (val: boolean) => setPopoverState(popoverKey, val)}
                          <Sidebar.MenuItem>
                            <Popover 
                              open={getPopoverOpen()} 
                              onOpenChange={(val: boolean | undefined) => {
                                setPopoverOpen(val ?? false);
                              }}
                            >
                              <PopoverTrigger>
                                <Sidebar.MenuButton
                                  isActive={parentIsActive}
                                >
                                  {#snippet child({ props })}
                                    <a
                                      href={defaultSubHref}
                                      {...props}
                                      onclick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        const newState = !getPopoverOpen();
                                        setPopoverOpen(newState);
                                      }}
                                    >
                                      <Icon size={20} class={parentIsActive ? 'sidebar-active-text' : ''} />
                                      <span class="text-base">{item.label}</span>
                                    </a>
                                  {/snippet}
                                </Sidebar.MenuButton>
                              </PopoverTrigger>
                              <PopoverContent side="right" align="start" class="w-48 p-0">
                                <div class="flex flex-col">
                                  <div class="px-3 py-2.5 border-b border-border">
                                    <span class="text-sm font-semibold text-popover-foreground">{item.label}</span>
                                  </div>
                                  <div class="p-1 flex flex-col gap-0.5">
                                    {#each subItems as subItem}
                                      {@const isActive = !subItem.external && isSubItemActive(subItem.href, item)}
                                    <PopoverClose>
                                      <a
                                        href={subItem.href}
                                        target={subItem.external ? '_blank' : undefined}
                                        rel={subItem.external ? 'noopener noreferrer' : undefined}
                                        onclick={(e) => {
                                          if (subItem.external) {
                                            setPopoverOpen(false);
                                            return;
                                          }
                                          e.preventDefault();
                                          setPopoverOpen(false);
                                          goto(subItem.href);
                                        }}
                                        class={cn(
                                          "flex items-center px-3 py-2 text-sm rounded-md transition-colors w-full",
                                          isActive 
                                            ? "bg-sidebar-accent sidebar-active-text font-medium" 
                                            : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                        )}
                                      >
                                        <span>{subItem.label}</span>
                                      </a>
                                    </PopoverClose>
                                    {/each}
                                  </div>
                                </div>
                              </PopoverContent>
                            </Popover>
                          </Sidebar.MenuItem>
                        {:else}
                          <Collapsible.Root open={parentIsExpanded}>
                            <Sidebar.MenuItem>
                              <Sidebar.MenuButton
                                isActive={parentIsActive}
                                class="w-full"
                              >
                                {#snippet child({ props })}
                                  <Collapsible.Trigger class="w-full" {...props}>
                                    <Icon size={20} class={parentIsActive ? 'sidebar-active-text' : ''} />
                                    <span class={cn("text-base", parentIsActive ? 'sidebar-active-text' : '')}>{item.label}</span>
                                    <ChevronRight 
                                      class="ml-auto h-4 w-4 transition-transform duration-200 chevron-rotate" 
                                    />
                                  </Collapsible.Trigger>
                                {/snippet}
                              </Sidebar.MenuButton>
                              <Collapsible.Content>
                                <Sidebar.MenuSub>
                                  {#each subItems as subItem}
                                    {@const isActive = !subItem.external && isSubItemActive(subItem.href, item)}
                                    <Sidebar.MenuSubItem data-active={isActive}>
                                      <Sidebar.MenuSubButton
                                        isActive={isActive}
                                      >
                                        {#snippet child({ props })}
                                          <a href={subItem.href} target={subItem.external ? '_blank' : undefined} rel={subItem.external ? 'noopener noreferrer' : undefined} {...props} class={isActive ? 'sidebar-active-text' : ''}>
                                            <span>{subItem.label}</span>
                                          </a>
                                        {/snippet}
                                      </Sidebar.MenuSubButton>
                                    </Sidebar.MenuSubItem>
                                  {/each}
                                </Sidebar.MenuSub>
                              </Collapsible.Content>
                            </Sidebar.MenuItem>
                          </Collapsible.Root>
                        {/if}
                      {:else}
                        <Sidebar.MenuItem>
                          <Sidebar.MenuButton
                            isActive={isActiveItem(item)}
                          >
                            {#snippet child({ props })}
                              <a href={item.href} {...props} onmouseenter={() => preloadOnHover(item.href)}>
                                <Icon size={20} />
                                <span class="text-base">{item.label}</span>
                              </a>
                            {/snippet}
                          </Sidebar.MenuButton>
                        </Sidebar.MenuItem>
                      {/if}
                    {/each}
                  </Sidebar.Menu>
                </Sidebar.GroupContent>
              </Sidebar.Group>
            {:else if currentServerId && groupedServerNavItems.length > 0}
              {#each groupedServerNavItems as groupEntry}
                <Sidebar.Group>
                  <Sidebar.GroupLabel>{groupEntry.group.label}</Sidebar.GroupLabel>
                  <Sidebar.GroupContent>
                    <Sidebar.Menu>
                      {#each groupEntry.items as item}
                        {@const Icon = item.icon}
                        {@const subItems = getRegistrySubItems(item)}
                        {@const hasSubItems = subItems.length > 0}
                        {@const parentIsActive = isRegistryParentActive(item)}
                        {@const defaultSubHref = hasSubItems ? subItems[0].href(currentServerId || '') : item.href(currentServerId || '')}
                        {#if hasSubItems}
                          {#if isCollapsed}
                            {@const popoverKey = `popover-registry-${item.label}`}
                            {@const getPopoverOpen = () => getPopoverState(popoverKey)}
                            {@const setPopoverOpen = (val: boolean) => setPopoverState(popoverKey, val)}
                            <Sidebar.MenuItem>
                              <Popover 
                                open={getPopoverOpen()} 
                                onOpenChange={(val: boolean | undefined) => {
                                  setPopoverOpen(val ?? false);
                                }}
                              >
                                <PopoverTrigger>
                                  <Sidebar.MenuButton isActive={parentIsActive}>
                                    {#snippet child({ props })}
                                      <a
                                        href={defaultSubHref}
                                        {...props}
                                        onclick={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          const newState = !getPopoverOpen();
                                          setPopoverOpen(newState);
                                        }}
                                      >
                                        <Icon size={20} class={parentIsActive ? 'sidebar-active-text' : ''} />
                                        <span class="text-base">{item.label}</span>
                                      </a>
                                    {/snippet}
                                  </Sidebar.MenuButton>
                                </PopoverTrigger>
                                <PopoverContent side="right" align="start" class="w-48 p-0">
                                  <div class="flex flex-col">
                                    <div class="px-3 py-2.5 border-b border-border">
                                      <span class="text-sm font-semibold text-popover-foreground">{item.label}</span>
                                    </div>
                                    <div class="p-1 flex flex-col gap-0.5">
                                      {#each subItems as subItem}
                                        {@const subHref = subItem.href(currentServerId || '')}
                                        {@const isActive = !subItem.external && isRegistrySubItemActive(item, subItem)}
                                        <PopoverClose>
                                          <a
                                            href={subHref}
                                            target={subItem.external ? '_blank' : undefined}
                                            rel={subItem.external ? 'noopener noreferrer' : undefined}
                                            data-sveltekit-preload-code={subItem.external ? undefined : 'hover'}
                                            onmouseenter={() => !subItem.external && preloadOnHover(subHref)}
                                            onclick={(e) => {
                                              if (subItem.external) {
                                                setPopoverOpen(false);
                                                return;
                                              }
                                              e.preventDefault();
                                              setPopoverOpen(false);
                                              goto(subHref);
                                            }}
                                            class={cn(
                                              "flex items-center px-3 py-2 text-sm rounded-md transition-colors w-full",
                                              isActive
                                                ? "bg-sidebar-accent sidebar-active-text font-medium"
                                                : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                            )}
                                          >
                                            <span>{subItem.label}</span>
                                          </a>
                                        </PopoverClose>
                                      {/each}
                                    </div>
                                  </div>
                                </PopoverContent>
                              </Popover>
                            </Sidebar.MenuItem>
                          {:else}
                            <Collapsible.Root open={parentIsActive}>
                              <Sidebar.MenuItem>
                                <Sidebar.MenuButton isActive={parentIsActive} class="w-full">
                                  {#snippet child({ props })}
                                    <Collapsible.Trigger class="w-full" {...props}>
                                      <Icon size={20} class={parentIsActive ? 'sidebar-active-text' : ''} />
                                      <span class={cn("text-base", parentIsActive ? 'sidebar-active-text' : '')}>{item.label}</span>
                                      <ChevronRight class="ml-auto h-4 w-4 transition-transform duration-200 chevron-rotate" />
                                    </Collapsible.Trigger>
                                  {/snippet}
                                </Sidebar.MenuButton>
                                <Collapsible.Content>
                                  <Sidebar.MenuSub>
                                    {#each subItems as subItem}
                                      {@const subHref = subItem.href(currentServerId || '')}
                                      {@const isActive = !subItem.external && isRegistrySubItemActive(item, subItem)}
                                      <Sidebar.MenuSubItem data-active={isActive}>
                                        <Sidebar.MenuSubButton isActive={isActive}>
                                          {#snippet child({ props })}
                                            <a
                                              href={subHref}
                                              target={subItem.external ? '_blank' : undefined}
                                              rel={subItem.external ? 'noopener noreferrer' : undefined}
                                              data-sveltekit-preload-code={subItem.external ? undefined : 'hover'}
                                              onmouseenter={() => !subItem.external && preloadOnHover(subHref)}
                                              {...props}
                                              class={isActive ? 'sidebar-active-text' : ''}
                                            >
                                              <span>{subItem.label}</span>
                                            </a>
                                          {/snippet}
                                        </Sidebar.MenuSubButton>
                                      </Sidebar.MenuSubItem>
                                    {/each}
                                  </Sidebar.MenuSub>
                                </Collapsible.Content>
                              </Sidebar.MenuItem>
                            </Collapsible.Root>
                          {/if}
                        {:else}
                          <Sidebar.MenuItem>
                            <Sidebar.MenuButton isActive={parentIsActive}>
                              {#snippet child({ props })}
                                <a href={item.href(currentServerId || '')} {...props} onmouseenter={() => preloadOnHover(item.href(currentServerId || ''))}>
                                  <Icon size={20} />
                                  <span class="text-base">{item.label}</span>
                                </a>
                              {/snippet}
                            </Sidebar.MenuButton>
                          </Sidebar.MenuItem>
                        {/if}
                      {/each}
                    </Sidebar.Menu>
                  </Sidebar.GroupContent>
                </Sidebar.Group>
              {/each}
    {:else if currentServerId}
      <Sidebar.Group>
        <div class="px-2 py-4 text-center text-base text-sidebar-foreground/60">
          <LockIcon size={20} class="mx-auto mb-2 opacity-50" />
          <p>No access to features</p>
        </div>
      </Sidebar.Group>
    {:else if currentPath.startsWith('/u/user')}
      <Sidebar.Group>
        <div class="px-2 py-4 text-center text-base text-sidebar-foreground/60">
          <p>Select a server to view features</p>
        </div>
      </Sidebar.Group>
    {/if}

    <Sidebar.Separator />

    <Sidebar.Group>
      <Sidebar.GroupLabel>Self</Sidebar.GroupLabel>
      <Sidebar.GroupContent>
        <Sidebar.Menu>
          {#each selfNavItems as item}
            {@const Icon = item.icon}
            {@const hasSubItems = 'hasSubItems' in item && item.hasSubItems === true}
            {@const subItems = hasSubItems ? getSubItems(item) : []}
            {@const parentIsActive = hasSubItems ? isParentActive(item) : false}
            {@const parentIsExpanded = hasSubItems ? isParentExpanded(item) : false}
            {@const defaultSubHref = hasSubItems && subItems.length > 0 ? subItems[0].href : item.href}
            {#if hasSubItems}
              {#if isCollapsed}
                {@const popoverKey = `popover-self-${item.label}`}
                {@const getPopoverOpen = () => getPopoverState(popoverKey)}
                {@const setPopoverOpen = (val: boolean) => setPopoverState(popoverKey, val)}
                <Sidebar.MenuItem>
                  <Popover 
                    open={getPopoverOpen()} 
                    onOpenChange={(val: boolean | undefined) => {
                      setPopoverOpen(val ?? false);
                    }}
                  >
                    <PopoverTrigger>
                      <Sidebar.MenuButton
                        isActive={parentIsActive}
                      >
                        {#snippet child({ props })}
                          <a
                            href={defaultSubHref}
                            {...props}
                            onclick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const newState = !getPopoverOpen();
                              setPopoverOpen(newState);
                            }}
                          >
                            <Icon size={20} class={parentIsActive ? 'sidebar-active-text' : ''} />
                            <span class={cn("text-base", parentIsActive ? 'sidebar-active-text' : '')}>{item.label}</span>
                          </a>
                        {/snippet}
                      </Sidebar.MenuButton>
                    </PopoverTrigger>
                    <PopoverContent side="right" align="start" class="w-48 p-0">
                      <div class="flex flex-col">
                        <div class="px-3 py-2.5 border-b border-border">
                          <span class="text-sm font-semibold text-popover-foreground">{item.label}</span>
                        </div>
                        <div class="p-1 flex flex-col gap-0.5">
                          {#each subItems as subItem}
                            {@const isActive = !subItem.external && isSubItemActive(subItem.href, item)}
                            <PopoverClose>
                              <a
                                href={subItem.href}
                                target={subItem.external ? '_blank' : undefined}
                                rel={subItem.external ? 'noopener noreferrer' : undefined}
                                onclick={(e) => {
                                  if (subItem.external) {
                                    setPopoverOpen(false);
                                    return;
                                  }
                                  e.preventDefault();
                                  setPopoverOpen(false);
                                  navigateToSelfRoute(subItem.href);
                                }}
                                class={cn(
                                  "flex items-center px-3 py-2 text-sm rounded-md transition-colors w-full",
                                  isActive 
                                    ? "bg-sidebar-accent sidebar-active-text font-medium" 
                                    : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                )}
                              >
                                <span>{subItem.label}</span>
                              </a>
                            </PopoverClose>
                          {/each}
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                </Sidebar.MenuItem>
              {:else}
                <Collapsible.Root open={parentIsExpanded}>
                  <Sidebar.MenuItem>
                    <Sidebar.MenuButton
                      isActive={parentIsActive}
                      class="w-full"
                    >
                      {#snippet child({ props })}
                        <Collapsible.Trigger class="w-full" {...props}>
                          <Icon size={20} class={parentIsActive ? 'sidebar-active-text' : ''} />
                          <span class={cn("text-base", parentIsActive ? 'sidebar-active-text' : '')}>{item.label}</span>
                          <ChevronRight 
                            class="ml-auto h-4 w-4 transition-transform duration-200 chevron-rotate" 
                          />
                        </Collapsible.Trigger>
                      {/snippet}
                    </Sidebar.MenuButton>
                    <Collapsible.Content>
                      <Sidebar.MenuSub>
                        {#each subItems as subItem}
                          {@const isActive = !subItem.external && isSubItemActive(subItem.href, item)}
                          <Sidebar.MenuSubItem data-active={isActive}>
                            <Sidebar.MenuSubButton
                              isActive={isActive}
                            >
                              {#snippet child({ props })}
                                          <a
                                            href={subItem.href}
                                            target={subItem.external ? '_blank' : undefined}
                                            rel={subItem.external ? 'noopener noreferrer' : undefined}
                                            data-sveltekit-preload-code={subItem.external ? undefined : 'hover'}
                                            onmouseenter={() => !subItem.external && preloadOnHover(subItem.href)}
                                            onclick={(e) => {
                                              if (subItem.external) {
                                                return;
                                              }
                                              e.preventDefault();
                                              navigateToSelfRoute(subItem.href);
                                            }}
                                            {...props}
                                            class={isActive ? 'sidebar-active-text' : ''}
                                          >
                                  <span>{subItem.label}</span>
                                </a>
                              {/snippet}
                            </Sidebar.MenuSubButton>
                          </Sidebar.MenuSubItem>
                        {/each}
                      </Sidebar.MenuSub>
                    </Collapsible.Content>
                  </Sidebar.MenuItem>
                </Collapsible.Root>
              {/if}
            {:else}
              <Sidebar.MenuItem>
                <Sidebar.MenuButton
                  isActive={isActiveItem(item)}
                >
                  {#snippet child({ props })}
                    <a
                      href={item.href}
                      {...props}
                      onmouseenter={() => preloadOnHover(item.href)}
                      onclick={(e) => {
                        e.preventDefault();
                        navigateToSelfRoute(item.href);
                      }}
                    >
                      <Icon size={20} />
                      <span class="text-base">{item.label}</span>
                    </a>
                  {/snippet}
                </Sidebar.MenuButton>
              </Sidebar.MenuItem>
            {/if}
          {/each}
        </Sidebar.Menu>
      </Sidebar.GroupContent>
    </Sidebar.Group>
  </Sidebar.Content>

  <Sidebar.Separator />

  <Sidebar.Footer>
    {#if user}
      <div class="px-2 py-2 space-y-2">
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="inline-flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            aria-label="Toggle Sidebar"
            onclick={() => sidebar.toggle()}
          >
            <PanelLeft size={16} />
          </button>
        </div>
        {#if isCollapsed}
          <DropdownMenu>
            <DropdownMenuTrigger
              class="w-full justify-center h-auto p-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground rounded-md transition-colors"
            >
              <Avatar class="h-6 w-6 flex-shrink-0">
                <AvatarImage src={user.image} alt={user.name || 'User'} />
                <AvatarFallback class="text-sm">{user.name?.charAt(0).toUpperCase() || 'U'}</AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent class="w-64" align="end">
              <DropdownMenuLabel>
                <div class="flex items-center gap-2">
                  <Avatar class="h-6 w-6">
                    <AvatarImage src={user.image} alt={user.name || 'User'} />
                    <AvatarFallback>{user.name?.charAt(0).toUpperCase() || 'U'}</AvatarFallback>
                  </Avatar>
                  <div class="flex flex-col">
                    <p class="text-sm font-medium leading-none">{user.name || 'User'}</p>
                  </div>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onclick={() => { settingsOpen = true; }}>
                <Settings size={16} class="mr-2" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onclick={() => handleSignOut()} class="text-destructive">
                <SignOutIcon size={20} class="mr-2" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        {:else}
          <DropdownMenu>
            <DropdownMenuTrigger
              class="w-full justify-start h-auto p-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground rounded-md transition-colors"
            >
              <div class="flex items-center gap-2 w-full">
                <Avatar class="h-6 w-6 flex-shrink-0">
                  <AvatarImage src={user.image} alt={user.name || 'User'} />
                  <AvatarFallback class="text-sm">{user.name?.charAt(0).toUpperCase() || 'U'}</AvatarFallback>
                </Avatar>
                <div class="flex-1 text-left min-w-0 overflow-hidden">
                  <div class="text-base font-medium text-sidebar-foreground truncate">{user.name || 'User'}</div>
                </div>
                <MoreVerticalIcon size={18} class="flex-shrink-0 text-sidebar-foreground/60" />
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent class="w-64" align="end">
              <DropdownMenuLabel>
                <div class="flex items-center gap-2">
                  <Avatar class="h-6 w-6">
                    <AvatarImage src={user.image} alt={user.name || 'User'} />
                    <AvatarFallback>{user.name?.charAt(0).toUpperCase() || 'U'}</AvatarFallback>
                  </Avatar>
                  <div class="flex flex-col">
                    <p class="text-sm font-medium leading-none">{user.name || 'User'}</p>
                  </div>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onclick={() => { settingsOpen = true; }}>
                <Settings size={16} class="mr-2" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onclick={() => handleSignOut()} class="text-destructive">
                <SignOutIcon size={20} class="mr-2" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        {/if}
      </div>
    {:else}
      <Sidebar.Menu>
        <Sidebar.MenuItem>
          <Sidebar.MenuButton>
            {#snippet child({ props })}
              <a href="/" {...props}>
                <HomeIcon size={20} />
                <span class="text-base">Home</span>
              </a>
            {/snippet}
          </Sidebar.MenuButton>
        </Sidebar.MenuItem>
        <Sidebar.MenuItem>
          <Sidebar.MenuButton>
            {#snippet child({ props })}
              <a href="/tools" {...props}>
                <ToolsIcon size={20} />
                <span class="text-base">Tools</span>
              </a>
            {/snippet}
          </Sidebar.MenuButton>
        </Sidebar.MenuItem>
      </Sidebar.Menu>
    {/if}
  </Sidebar.Footer>
</Sidebar.Root>

<SidebarSettings
  bind:open={settingsOpen}
  serverLabels={serverRegistryLabels}
  serverGroups={serverRegistryGroups}
  selfLabels={[
    'Todos',
    'Economy',
    'Compboards',
    'Feedback'
  ]}
  serverId={currentServerId}
  user={user}
/>

<style>
  /* COMPREHENSIVE SPACING REDUCTION - Remove ALL vertical spacing between nav items */
  
  /* Remove gap from menu container */
  :global([data-sidebar="menu"]) {
    gap: 0 !important;
    row-gap: 0 !important;
  }

  /* Remove all margins from menu items */
  :global([data-sidebar="menu-item"]) {
    margin: 0 !important;
    margin-top: 0 !important;
    margin-bottom: 0 !important;
    padding: 0 !important;
  }

  /* Match collapsed icon-to-icon spacing in expanded view - FORCE with maximum specificity */
  /* When collapsed, icons are size-8 (32px) with p-2 (8px padding) = 40px total, but spacing is tighter */
  :global([data-sidebar="menu"] [data-sidebar="menu-button"]),
  :global([data-sidebar="menu-item"] [data-sidebar="menu-button"]),
  :global([data-sidebar="menu-button"]),
  :global([data-sidebar="menu-button"] a),
  :global([data-sidebar="menu-button"] button),
  :global([data-sidebar="menu"] a[class*="peer/menu-button"]),
  :global([data-sidebar="menu"] button[class*="peer/menu-button"]),
  :global([data-sidebar="menu-item"] a[class*="peer/menu-button"]),
  :global([data-sidebar="menu-item"] button[class*="peer/menu-button"]),
  :global(a[class*="peer/menu-button"]),
  :global(button[class*="peer/menu-button"]) {
    height: 40px !important; /* Increased from 32px to accommodate larger icons/text */
    min-height: 40px !important;
    max-height: 40px !important;
    line-height: 1.2 !important;
    padding-top: 0 !important;
    padding-bottom: 0 !important;
    margin-top: 0 !important;
    margin-bottom: 0 !important;
    padding: 0 14px !important; /* Increased horizontal padding */
    display: flex !important;
    align-items: center !important;
    box-sizing: border-box !important;
  }
  
  /* Ensure icons are 20px - increased from 16px for better visibility */
  :global([data-sidebar="menu-button"] svg),
  :global(a[class*="peer/menu-button"] svg) {
    height: 20px !important;
    width: 20px !important;
    min-height: 20px !important;
    min-width: 20px !important;
    flex-shrink: 0 !important;
  }
  
  /* Increase text size from text-sm to text-base */
  :global([data-sidebar="menu-button"] span),
  :global(a[class*="peer/menu-button"] span) {
    font-size: 1rem !important; /* text-base */
    line-height: 1.5rem !important;
  }
  
  /* Sub-menu buttons - fixed height for consistency */
  :global([data-sidebar="menu-sub-button"]) {
    height: 24px !important; /* Fixed height, slightly smaller than main nav */
    min-height: 24px !important;
    max-height: 24px !important;
    line-height: 1.2 !important;
    padding-top: 0 !important;
    padding-bottom: 0 !important;
    margin: 0 !important;
    display: flex !important;
    align-items: center !important;
  }
  
  /* Increase gap between icon and text for better spacing */
  :global([data-sidebar="menu-button"]),
  :global(a[class*="peer/menu-button"]) {
    gap: 0.5rem !important; /* Increased from 0.25rem */
  }

  /* Reduce padding on sub-nav buttons */
  :global([data-sidebar="menu-sub-button"]) {
    padding-left: 4px !important; /* Reduced from px-2 (8px) */
    padding-right: 4px !important;
    padding-top: 4px !important;
    padding-bottom: 4px !important;
  }

  /* Reduce vertical spacing between sub-nav items */
  :global([data-sidebar="menu-sub"]) {
    gap: 0.125rem !important; /* Reduced from gap-1 (0.25rem) */
    padding-top: 0.125rem !important; /* Reduced from py-0.5 */
    padding-bottom: 0.125rem !important;
  }

  /* Ensure sub-menu items have proper hover and active states */
  :global([data-sidebar="menu-sub-button"] a) {
    display: block;
    width: 100%;
    height: 100%;
    padding: inherit;
  }
  
  /* Make sub-menu items fully clickable */
  :global([data-sidebar="menu-sub-item"]) {
    display: block;
  }
  
  :global([data-sidebar="menu-sub-button"]) {
    display: block;
    width: 100%;
    height: 100%;
  }

  /* Background highlighting for active sub-items with yellow text */
  :global([data-sidebar="menu-sub-item"][data-active="true"]) {
    background-color: hsl(var(--sidebar-accent)) !important;
    border-radius: calc(var(--radius) - 2px) !important;
  }

  :global([data-sidebar="menu-sub-item"][data-active="true"]:not(:hover)) {
    background-color: hsl(var(--sidebar-accent)) !important;
  }

  :global([data-sidebar="menu-sub-button"][data-active="true"]) {
    background-color: transparent !important;
    color: hsl(var(--sidebar-primary)) !important;
  }

  :global([data-sidebar="menu-sub-button"][data-active="true"]) span {
    color: hsl(var(--sidebar-primary)) !important;
  }

  :global([data-sidebar="menu-sub-button"][data-active="true"]) a {
    color: hsl(var(--sidebar-primary)) !important;
  }

  /* Highlight the entire li element on hover, same as main nav items */
  :global([data-sidebar="menu-sub-item"]:hover) {
    background-color: hsl(var(--sidebar-accent)) !important;
    border-radius: calc(var(--radius) - 2px) !important;
  }

  :global([data-sidebar="menu-sub-item"]:hover [data-sidebar="menu-sub-button"]) {
    background-color: transparent !important;
    color: hsl(var(--sidebar-accent-foreground)) !important;
  }

  :global([data-sidebar="menu-sub-item"]:hover [data-sidebar="menu-sub-button"] span) {
    color: hsl(var(--sidebar-accent-foreground)) !important;
  }

  /* When hovering an active sub-item, show hover style (not yellow) */
  :global([data-sidebar="menu-sub-item"][data-active="true"]:hover) {
    background-color: hsl(var(--sidebar-accent)) !important;
  }

  :global([data-sidebar="menu-sub-item"][data-active="true"]:hover [data-sidebar="menu-sub-button"]) {
    background-color: transparent !important;
    color: hsl(var(--sidebar-accent-foreground)) !important;
  }

  :global([data-sidebar="menu-sub-item"][data-active="true"]:hover [data-sidebar="menu-sub-button"] span) {
    color: hsl(var(--sidebar-accent-foreground)) !important;
  }

  /* Ensure default text color uses theme colors for light mode */
  :global([data-sidebar="menu-button"]) {
    color: hsl(var(--sidebar-foreground)) !important;
  }

  :global([data-sidebar="menu-button"] svg),
  :global([data-sidebar="menu-button"] [class*="lucide"]),
  :global([data-sidebar="menu-button"] span) {
    color: hsl(var(--sidebar-foreground)) !important;
  }

  /* Themeable active item text/icon (uses --sidebar-primary per theme) */
  :global([data-sidebar="menu-button"][data-active="true"]:not(:hover)) {
    color: hsl(var(--sidebar-primary)) !important;
    background-color: transparent !important;
  }

  :global([data-sidebar="menu-button"][data-active="true"]:not(:hover) svg),
  :global([data-sidebar="menu-button"][data-active="true"]:not(:hover) [class*="lucide"]),
  :global([data-sidebar="menu-button"][data-active="true"]:not(:hover) span) {
    color: hsl(var(--sidebar-primary)) !important;
  }

  /* Utility for inline active text (e.g. popover links, icons) */
  :global(.sidebar-active-text) {
    color: hsl(var(--sidebar-primary)) !important;
  }

  /* Fix section titles (GroupLabel) - ensure proper theme color */
  :global([data-sidebar="group-label"]) {
    color: hsl(var(--sidebar-foreground)) !important;
    opacity: 0.8 !important;
  }

  /* Fix sub-menu items - ensure proper theme color */
  :global([data-sidebar="menu-sub-button"]) {
    color: hsl(var(--sidebar-foreground)) !important;
  }

  :global([data-sidebar="menu-sub-button"]) span {
    color: hsl(var(--sidebar-foreground)) !important;
  }

  :global([data-sidebar="menu-sub-button"] svg) {
    color: hsl(var(--sidebar-foreground)) !important;
  }

  /* Fix user name and more icon in footer */
  :global(.text-sidebar-foreground) {
    color: hsl(var(--sidebar-foreground)) !important;
  }

  /* Fix opacity variants - target elements with opacity classes */
  :global([class*="text-sidebar-foreground/60"]),
  :global([class*="text-sidebar-foreground/70"]) {
    color: hsl(var(--sidebar-foreground)) !important;
    opacity: 0.7 !important;
  }

  /* Chevron rotation based on Collapsible state */
  :global([data-state="open"] .chevron-rotate) {
    transform: rotate(90deg);
  }

  :global([data-state="closed"] .chevron-rotate) {
    transform: rotate(0deg);
  }

  /* Ensure items with sub-items are visible when collapsed */
  :global([data-sidebar="menu-item"]) {
    display: block !important;
    visibility: visible !important;
    opacity: 1 !important;
  }

  /* Ensure Popover trigger buttons are visible */
  :global([data-sidebar="menu-item"] button[data-radix-popover-trigger]),
  :global([data-sidebar="menu-item"] [data-radix-popover-trigger]),
  :global([data-sidebar="menu-item"] button[type="button"]) {
    display: flex !important;
    visibility: visible !important;
    opacity: 1 !important;
  }

  /* Ensure Sidebar.MenuButton inside PopoverTrigger is visible */
  :global([data-sidebar="menu-item"] [data-sidebar="menu-button"]) {
    display: flex !important;
    visibility: visible !important;
    opacity: 1 !important;
  }
</style>



