<script lang="ts">
  import { onMount } from 'svelte';
  import { Page, PageToolbar, PageBody, PageState } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
  import { ArrowUpDown, Search, Trophy, MessageSquare, Heart, Headphones } from 'lucide-svelte';
  import type { PageData } from './$types';
  import { fetchAndCache as fetchLeaderboardCached } from '$lib/cache/leaderboardCache';

  let { data }: { data: PageData } = $props();
  
  // Progressive loading: activity is null initially, loaded client-side
  let activityData = $state<any[] | null>(data?.activity ?? null);
  let activityLoading = $state(data?.activity === undefined || data?.activity === null);
  let activityError = $state<string | null>(null);
  let cutoffDaysState = $state<string>(data?.cutoffDays ?? '7');
  
  let isLoading = $derived(activityLoading && activityData === null);
  let server = $derived(data.server);
  let activity = $derived(activityData ?? []);
  let basePath = $derived('u');
  let cutoffDays = $derived(cutoffDaysState);

  // Search and filter functionality
  let searchQuery = $state('');
  let showActiveOnly = $state(false);
  let showWarningOnly = $state(false);
  let showInactiveOnly = $state(false);

  // Leaderboard hover card state
  let leaderboardData = $state<any>(null);
  let hoveredUserId = $state<string | null>(null);
  let hoverCardPosition = $state({ x: 0, y: 0 });
  let hoverTimeout: number | null = null;
  let hideTimeout: number | null = null;

  const serverId = $derived((data.server as any)?.object_id || data.serverId);

  // Sorting functionality
  let sortColumn: string = $state('lastActive');
  let sortDirection: 'asc' | 'desc' = $state('desc');

  // Sortable columns
  const sortableColumns = ['user', 'status', 'lastEvent', 'lastActive', 'roles', 'inactive'];

  // Handle column sorting
  function sortByColumn(column: string) {
    if (sortColumn === column) {
      sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      sortColumn = column;
      sortDirection = column === 'lastActive' ? 'desc' : 'asc';
    }
  }

  // Get sort value for a user based on column
  function getSortValue(user: any, column: string): any {
    switch (column) {
      case 'user':
        return user.user_name?.toLowerCase() || '';
      case 'status':
        const daysUntilCutoff = getDaysUntilCutoff(user);
        if (user.activity?.isActive) return 0;
        if (daysUntilCutoff <= 2 && daysUntilCutoff > 0) return 1;
        if (daysUntilCutoff <= 0) return 2;
        return 0;
      case 'lastEvent':
        return user.activity?.lastEvent || '';
      case 'lastActive':
        if (!user.activity?.lastActive) return 0;
        try {
          let cleanDateString = user.activity.lastActive;
          const bracketIndex = cleanDateString.indexOf('[');
          if (bracketIndex > 0) {
            cleanDateString = cleanDateString.substring(0, bracketIndex);
          }
          const dotIndex = cleanDateString.indexOf('.');
          if (dotIndex > 0) {
            const tIndex = cleanDateString.indexOf('T');
            if (dotIndex > tIndex) {
              const msEndIndex = dotIndex + 4;
              if (msEndIndex < cleanDateString.length) {
                cleanDateString = cleanDateString.substring(0, msEndIndex);
              }
            }
          }
          const date = new Date(cleanDateString);
          return isNaN(date.getTime()) ? 0 : date.getTime();
        } catch (error) {
          return 0;
        }
      case 'roles':
        return user.activity?.roleIDs?.length || 0;
      case 'inactive':
        return user.activity?.inactiveCount || 0;
      default:
        return '';
    }
  }

  // Format date for display
  function formatDate(dateString: string): string {
    if (!dateString) return 'Never';

    try {
      let cleanDateString = dateString;
      const bracketIndex = dateString.indexOf('[');
      if (bracketIndex > 0) {
        cleanDateString = dateString.substring(0, bracketIndex);
      }
      const dotIndex = cleanDateString.indexOf('.');
      if (dotIndex > 0) {
        const tIndex = cleanDateString.indexOf('T');
        if (dotIndex > tIndex) {
          const msEndIndex = dotIndex + 4;
          if (msEndIndex < cleanDateString.length) {
            cleanDateString = cleanDateString.substring(0, msEndIndex);
          }
        }
      }

      const date = new Date(cleanDateString);
      if (isNaN(date.getTime())) {
        return 'Invalid Date';
      }

      const now = new Date();
      const diffMs = now.getTime() - date.getTime();

      if (diffMs < 0) {
        return 'In the future';
      }

      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffMinutes = Math.floor(diffMs / (1000 * 60));

      if (diffDays > 0) {
        return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
      } else if (diffHours > 0) {
        return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
      } else if (diffMinutes > 0) {
        return `${diffMinutes} minute${diffMinutes > 1 ? 's' : ''} ago`;
      } else {
        return 'Just now';
      }
    } catch (error) {
      console.error('Error parsing date:', dateString, error);
      return 'Unknown';
    }
  }

  // Calculate days until cutoff
  function getDaysUntilCutoff(user: any): number {
    try {
      if (!user.activity?.lastActive) return -999;

      let cleanDateString = user.activity.lastActive;
      const bracketIndex = cleanDateString.indexOf('[');
      if (bracketIndex > 0) {
        cleanDateString = cleanDateString.substring(0, bracketIndex);
      }
      const dotIndex = cleanDateString.indexOf('.');
      if (dotIndex > 0) {
        const tIndex = cleanDateString.indexOf('T');
        if (dotIndex > tIndex) {
          const msEndIndex = dotIndex + 4;
          if (msEndIndex < cleanDateString.length) {
            cleanDateString = cleanDateString.substring(0, msEndIndex);
          }
        }
      }

      const lastActive = new Date(cleanDateString);
      if (isNaN(lastActive.getTime())) return -999;

      const now = new Date();
      const daysSinceLastActive = (now.getTime() - lastActive.getTime()) / (1000 * 60 * 60 * 24);
      const cutoffDaysValue = parseInt(cutoffDays) || 7;

      return cutoffDaysValue - daysSinceLastActive;
    } catch (error) {
      return -999;
    }
  }

  // Get status badge variant
  function getStatusBadge(user: any): { variant: 'success' | 'warning' | 'danger', text: string } {
    const daysUntilCutoff = getDaysUntilCutoff(user);

    if (user.activity?.isActive) {
      return { variant: 'success', text: 'Active' };
    }

    if (daysUntilCutoff < 0) {
      if (user.activity?.inactiveCount > 0) {
        return { variant: 'danger', text: `Inactive (${user.activity.inactiveCount})` };
      }
      return { variant: 'danger', text: 'Inactive' };
    }

    if (daysUntilCutoff <= 2) {
      const hoursUntil = Math.floor(daysUntilCutoff * 24);
      if (hoursUntil <= 48 && hoursUntil > 0) {
        return { variant: 'warning', text: `Warning (${hoursUntil}h)` };
      }
      return { variant: 'warning', text: `Warning (${Math.ceil(daysUntilCutoff)}d)` };
    }

    return { variant: 'success', text: 'Active' };
  }

  // Get event type display name
  function getEventDisplayName(eventType: string): string {
    const eventMap: Record<string, string> = {
      'MessageReceivedEvent': 'Message',
      'GuildVoiceUpdateEvent': 'Voice Activity',
      'ActivityProfileCreation': 'Profile Created',
      'GuildMemberUpdateEvent': 'Member Update',
      'MessageReactionAddEvent': 'Reaction Added'
    };
    return eventMap[eventType] || eventType;
  }

  // Load leaderboard data (shared cache with leaderboard page and compare)
  async function loadLeaderboard() {
    if (!serverId) return;
    try {
      leaderboardData = await fetchLeaderboardCached(serverId);
    } catch (e) {
      console.error('Error loading leaderboard:', e);
    }
  }

  // Get user's leaderboard entry
  function getUserLeaderboardEntry(userId: string): any {
    if (!leaderboardData?.entries) return null;
    return leaderboardData.entries.find((entry: any) => entry.userId === userId);
  }

  // Handle hover on Discord user
  function handleUserHover(event: MouseEvent, userId: string) {
    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
      hoverTimeout = null;
    }
    if (hideTimeout) {
      clearTimeout(hideTimeout);
      hideTimeout = null;
    }
    
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const cardWidth = 280;
    const cardHeight = 200;
    const margin = 10;
    const offsetFromItem = 5;
    
    // Try to position just to the right of the avatar/name area
    let x = rect.left + Math.min(rect.width * 0.6, 200) + offsetFromItem;
    
    // Check if card would go off screen on the right
    if (x + cardWidth > window.innerWidth - margin) {
      // Try left side
      x = rect.left - cardWidth - offsetFromItem;
      // If that also goes off screen, position at edge
      if (x < margin) {
        x = window.innerWidth - cardWidth - margin;
      }
    }
    
    // Align vertically with the row, centered on the element
    let y = rect.top + (rect.height / 2) - (cardHeight / 2);
    
    // If card would go off bottom, adjust upward
    if (y + cardHeight > window.innerHeight - margin) {
      y = window.innerHeight - cardHeight - margin;
    }
    // Ensure it doesn't go off top
    if (y < margin) {
      y = margin;
    }
    
    hoverCardPosition = { x, y };
    
    hoverTimeout = window.setTimeout(() => {
      hoveredUserId = userId;
    }, 300);
  }

  function handleUserLeave() {
    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
      hoverTimeout = null;
    }
    hideTimeout = window.setTimeout(() => {
      hoveredUserId = null;
    }, 200);
  }

  function handleCardEnter() {
    if (hideTimeout) {
      clearTimeout(hideTimeout);
      hideTimeout = null;
    }
  }

  function handleCardLeave() {
    hoveredUserId = null;
  }

  function formatNumber(num: number): string {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    }
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  }

  // Load activity data client-side (progressive loading for faster FCP)
  $effect(() => {
    const sid = (data.server as any)?.object_id || data.serverId;
    if (!sid || activityData !== null) return;
    activityLoading = true;
    activityError = null;
    const controller = new AbortController();
    fetch('/api/activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serverId: sid }),
      signal: controller.signal
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || 'Failed to load activity');
        if (json?.data?.members) {
          activityData = json.data.members;
        } else if (Array.isArray(json?.data)) {
          activityData = json.data;
        } else {
          activityData = [];
        }
        if (json?.data?.cutoffDays != null) {
          cutoffDaysState = String(json.data.cutoffDays);
        }
      })
      .catch((e) => {
        if (e?.name !== 'AbortError') {
          activityError = e?.message || 'Failed to load activity';
          activityData = [];
        }
      })
      .finally(() => {
        activityLoading = false;
      });
    return () => controller.abort();
  });

  // Load leaderboard on mount
  onMount(() => {
    loadLeaderboard();
  });

  // Filter and sort activity data
  let filteredActivity = $derived((activity || []).filter((user: any) => {
    if (!user || !user.user_name || !user.activity) return false;

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      if (!user.user_name.toLowerCase().includes(query)) {
        return false;
      }
    }

    const daysUntilCutoff = getDaysUntilCutoff(user);
    const isWarning = !user.activity?.isActive && daysUntilCutoff <= 2 && daysUntilCutoff > 0;

    if (showActiveOnly) {
      if (user.activity?.isActive || daysUntilCutoff > 2) return true;
      return false;
    }
    if (showWarningOnly && !isWarning) return false;
    if (showInactiveOnly) {
      if (!user.activity?.isActive && daysUntilCutoff <= 0) return true;
      return false;
    }

    return true;
  }));

  // Sort filtered activity by selected column
  let sortedActivity = $derived([...filteredActivity].sort((a, b) => {
    const valueA = getSortValue(a, sortColumn);
    const valueB = getSortValue(b, sortColumn);

    let comparison = 0;
    if (valueA < valueB) comparison = -1;
    else if (valueA > valueB) comparison = 1;

    return sortDirection === 'desc' ? -comparison : comparison;
  }));

  // Group filtered users by activity status
  let activeUsers = $derived(sortedActivity.filter(user => {
    if (user.activity?.isActive) return true;
    const daysUntilCutoff = getDaysUntilCutoff(user);
    return daysUntilCutoff > 2;
  }));

  let warningUsers = $derived(sortedActivity.filter(user => {
    if (user.activity?.isActive) return false;
    const daysUntilCutoff = getDaysUntilCutoff(user);
    return daysUntilCutoff <= 2 && daysUntilCutoff > 0;
  }));

  let inactiveUsers = $derived(sortedActivity.filter(user => {
    if (user.activity?.isActive) return false;
    const daysUntilCutoff = getDaysUntilCutoff(user);
    return daysUntilCutoff <= 0;
  }));
</script>

<svelte:head>
  <title>Activity - {(server as any)?.name || (server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Page>
  <PageToolbar>
    <div class="relative w-64">
      <Search class="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="text"
        placeholder="Search users..."
        bind:value={searchQuery}
        class="h-8 pl-8"
        disabled={isLoading}
      />
    </div>
    <div class="flex flex-wrap gap-1.5">
      <Button
        variant={showActiveOnly ? 'default' : 'outline'}
        size="sm"
        class="h-8"
        disabled={isLoading}
        onclick={() => { showActiveOnly = !showActiveOnly; showWarningOnly = false; showInactiveOnly = false; }}
      >
        Active
      </Button>
      <Button
        variant={showWarningOnly ? 'default' : 'outline'}
        size="sm"
        class="h-8"
        disabled={isLoading}
        onclick={() => { showWarningOnly = !showWarningOnly; showActiveOnly = false; showInactiveOnly = false; }}
      >
        Warning
      </Button>
      <Button
        variant={showInactiveOnly ? 'default' : 'outline'}
        size="sm"
        class="h-8"
        disabled={isLoading}
        onclick={() => { showInactiveOnly = !showInactiveOnly; showActiveOnly = false; showWarningOnly = false; }}
      >
        Inactive
      </Button>
      <Button
        variant={!showActiveOnly && !showWarningOnly && !showInactiveOnly ? 'default' : 'outline'}
        size="sm"
        class="h-8"
        disabled={isLoading}
        onclick={() => { showActiveOnly = false; showWarningOnly = false; showInactiveOnly = false; }}
      >
        All
      </Button>
    </div>
    {#snippet actions()}
      {#if !isLoading && !activityError}
        <span class="text-xs text-muted-foreground tabular-nums">
          {#if activity.length !== sortedActivity.length}
            {sortedActivity.length} of {activity.length} members
          {:else}
            {activity.length} members
          {/if}
          · {cutoffDays}d cutoff
        </span>
        <Badge variant="success">{activeUsers.length} Active</Badge>
        <Badge variant="warning">{warningUsers.length} Warning</Badge>
        <Badge variant="danger">{inactiveUsers.length} Inactive</Badge>
      {/if}
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if isLoading}
      <PageState variant="loading" skeleton="table" />
    {:else if activityError}
      <PageState variant="error" title="Failed to load activity" message={activityError} />
    {:else if activity.length === 0}
      <PageState variant="empty" title="No activity data available" message="No server activity recorded." />
    {:else if sortedActivity.length === 0}
      <PageState variant="empty" title="No matching members" message="No members match these filters." />
    {:else}
      <div class="[&>div]:overflow-visible">
        <Table>
          <TableHeader class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
            <TableRow>
              <TableHead class="pl-4">
                <Button variant="ghost" size="sm" class="-ml-3 h-8" onclick={() => sortByColumn('user')}>
                  User
                  <ArrowUpDown class="ml-2 h-4 w-4" />
                </Button>
              </TableHead>
              <TableHead>
                <Button variant="ghost" size="sm" class="-ml-3 h-8" onclick={() => sortByColumn('status')}>
                  Status
                  <ArrowUpDown class="ml-2 h-4 w-4" />
                </Button>
              </TableHead>
              <TableHead>
                <Button variant="ghost" size="sm" class="-ml-3 h-8" onclick={() => sortByColumn('lastEvent')}>
                  Last Event
                  <ArrowUpDown class="ml-2 h-4 w-4" />
                </Button>
              </TableHead>
              <TableHead>
                <Button variant="ghost" size="sm" class="-ml-3 h-8" onclick={() => sortByColumn('lastActive')}>
                  Last Active
                  <ArrowUpDown class="ml-2 h-4 w-4" />
                </Button>
              </TableHead>
              <TableHead>
                <Button variant="ghost" size="sm" class="-ml-3 h-8" onclick={() => sortByColumn('roles')}>
                  Roles
                  <ArrowUpDown class="ml-2 h-4 w-4" />
                </Button>
              </TableHead>
              {#if inactiveUsers.length > 0}
                <TableHead>
                  <Button variant="ghost" size="sm" class="-ml-3 h-8" onclick={() => sortByColumn('inactive')}>
                    Inactive Count
                    <ArrowUpDown class="ml-2 h-4 w-4" />
                  </Button>
                </TableHead>
              {/if}
            </TableRow>
          </TableHeader>
          <TableBody>
            {#each sortedActivity as user}
              {@const statusBadge = getStatusBadge(user)}
              <TableRow>
                <TableCell class="pl-4">
                  <div
                    role="button"
                    tabindex="0"
                    class="flex cursor-pointer items-center gap-3"
                    onmouseenter={(e) => handleUserHover(e, user.object_id || user.user_id || user.id || '')}
                    onmouseleave={handleUserLeave}
                  >
                    <Avatar class="h-8 w-8">
                      {#if user.avatar_url}
                        <AvatarImage src={user.avatar_url} alt={user.user_name} />
                      {/if}
                      <AvatarFallback>
                        {user.user_name?.slice(0, 2).toUpperCase() || 'U'}
                      </AvatarFallback>
                    </Avatar>
                    <span class="font-medium">{user.user_name}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant={statusBadge.variant}>
                    {statusBadge.text}
                  </Badge>
                </TableCell>
                <TableCell>
                  <span class="text-sm text-muted-foreground">
                    {getEventDisplayName(user.activity?.lastEvent || '')}
                  </span>
                </TableCell>
                <TableCell>
                  <span class="text-sm text-muted-foreground">
                    {formatDate(user.activity?.lastActive || '')}
                  </span>
                </TableCell>
                <TableCell class="tabular-nums">
                  <Badge variant="outline">
                    {user.activity?.roleIDs ? user.activity.roleIDs.length : 0}
                  </Badge>
                </TableCell>
                {#if inactiveUsers.length > 0}
                  <TableCell class="tabular-nums">
                    {#if user.activity?.inactiveCount > 0}
                      <Badge variant="danger">
                        {user.activity.inactiveCount}
                      </Badge>
                    {:else}
                      <span class="text-sm text-muted-foreground">-</span>
                    {/if}
                  </TableCell>
                {/if}
              </TableRow>
            {/each}
          </TableBody>
        </Table>
      </div>
    {/if}
  </PageBody>
</Page>

<!-- Leaderboard Hover Card -->
{#if hoveredUserId && leaderboardData}
  {@const entry = getUserLeaderboardEntry(hoveredUserId)}
  <div 
    role="tooltip"
    class="fixed z-50 w-[280px] bg-card border rounded-lg shadow-lg p-4 space-y-3"
    style="left: {hoverCardPosition.x}px; top: {hoverCardPosition.y}px;"
    onmouseenter={handleCardEnter}
    onmouseleave={handleCardLeave}>
    <div class="flex items-center gap-2 mb-2">
      <Trophy class="h-4 w-4 text-primary" />
      <span class="font-semibold text-sm">Leaderboard Stats</span>
    </div>
    {#if entry}
      <div class="space-y-2 text-sm">
        <div class="flex items-center justify-between">
          <span class="text-muted-foreground">Position</span>
          <Badge variant="outline" class="font-bold">
            #{entry.position}
          </Badge>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-muted-foreground flex items-center gap-1">
            <Trophy class="h-3 w-3" />
            Score
          </span>
          <span class="font-medium">{entry.score.toFixed(2)}</span>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-muted-foreground flex items-center gap-1">
            <MessageSquare class="h-3 w-3" />
            Messages
          </span>
          <span class="font-medium">{formatNumber(entry.totalMessages)}</span>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-muted-foreground flex items-center gap-1">
            <Heart class="h-3 w-3" />
            Reactions
          </span>
          <span class="font-medium">{formatNumber(entry.totalReactions)}</span>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-muted-foreground flex items-center gap-1">
            <Headphones class="h-3 w-3" />
            Voice Hours
          </span>
          <span class="font-medium">{entry.totalVoiceHours.toFixed(1)}</span>
        </div>
        {#if entry.rosterBonusPoints !== undefined && entry.rosterBonusPoints > 0}
          <div class="flex items-center justify-between">
            <span class="text-muted-foreground flex items-center gap-1">
              <Trophy class="h-3 w-3" />
              Roster Bonus
            </span>
            <span class="font-medium text-warning">+{entry.rosterBonusPoints.toFixed(1)}</span>
          </div>
        {/if}
      </div>
      <div class="pt-2 border-t text-xs text-muted-foreground">
        Last {leaderboardData.retentionWindowDays ?? 30} days
      </div>
    {:else}
      <div class="py-4 text-center">
        <p class="text-sm text-muted-foreground">No activity in the last {leaderboardData.retentionWindowDays ?? 30} days.</p>
      </div>
    {/if}
  </div>
{/if}