<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import GuildRenderedContent from '$lib/components/GuildRenderedContent.svelte';
  import { rosterStore } from '$lib/stores/rosterStore';
  import { Page, PageBody, PageToolbar } from '$lib/components/page';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { ChevronLeft, ChevronRight } from 'lucide-svelte';
  import RosterPageHelpButton from '$lib/components/roster/RosterPageHelpButton.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  // Rosters are loaded by roster/+layout.svelte; no need to call loadRosters here (avoids brief loading flash when navigating from list).

  const basePath = $derived(`/u/${serverId}/roster`);

  // Get roster data from the store (reactive) with deduplication
  const rostersData = $derived.by(() => {
    const hasCreateOrManage = data.canManageRoster || data.canCreateRoster;
    const allRosters = [
      ...$rosterStore.linkedRosters,
      ...$rosterStore.draftRosters,
      ...$rosterStore.templateRosters,
      ...(hasCreateOrManage ? $rosterStore.archivedRosters : [])
    ];
    
    // Deduplicate by snowflakeID
    const seen = new Set();
    return allRosters.filter((roster: any) => {
      if (!roster?.snowflakeID) return false;
      if (seen.has(roster.snowflakeID)) return false;
      seen.add(roster.snowflakeID);
      return true;
    });
  });
  
  // Visibility toggles for roster types
  let showLinked = $state(true);
  let showDraft = $state(true);
  let showArchived = $state(true);
  
  // Load visibility preferences from localStorage
  onMount(() => {
    if (serverId) {
      try {
        const savedPrefs = localStorage.getItem(`roster_calendar_visibility_${serverId}`);
        if (savedPrefs) {
          const prefs = JSON.parse(savedPrefs);
          if (prefs.showLinked !== undefined) showLinked = prefs.showLinked;
          if (prefs.showDraft !== undefined) showDraft = prefs.showDraft;
          if (prefs.showArchived !== undefined) showArchived = prefs.showArchived;
        }
      } catch (e) {
        console.error('Failed to load visibility preferences:', e);
      }
    }
  });

  // Save visibility preferences when they change
  $effect(() => {
    if (serverId) {
      try {
        const prefs = { showLinked, showDraft, showArchived };
        localStorage.setItem(`roster_calendar_visibility_${serverId}`, JSON.stringify(prefs));
      } catch (e) {
        console.error('Failed to save visibility preferences:', e);
      }
    }
  });
  
  // Filter based on toggles
  const rosters = $derived(rostersData.filter((r: any) => {
    if (r.template || !r.startTime) return false;
    
    if (r.archived) return showArchived;
    if (r.draft) return showDraft;
    return showLinked;
  }));
  
  const loading = $derived($rosterStore.loading);
  
  let currentDate = $state(new Date());
  let failedAvatars = $state(new Set<string>());

  // Hover card state
  let hoveredRoster = $state<any>(null);
  let hoverCardPosition = $state({ x: 0, y: 0 });
  let hoverTimeout: number | null = null;
  let hideTimeout: number | null = null;
  let isHoveringCard = $state(false);

  // Calendar state
  let currentMonth = $derived(currentDate.getMonth());
  let currentYear = $derived(currentDate.getFullYear());

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  interface CalendarDay {
    date: number;
    isCurrentMonth: boolean;
    rosters: any[];
    dateObj: Date;
  }

  let calendarDays = $derived.by<CalendarDay[]>(() => {
    const firstDay = new Date(currentYear, currentMonth, 1);
    const lastDay = new Date(currentYear, currentMonth + 1, 0);
    const prevMonthLastDay = new Date(currentYear, currentMonth, 0);
    
    const firstDayOfWeek = firstDay.getDay();
    const daysInMonth = lastDay.getDate();
    const daysInPrevMonth = prevMonthLastDay.getDate();
    
    const days: CalendarDay[] = [];
    
    // Previous month days
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const date = daysInPrevMonth - i;
      const dateObj = new Date(currentYear, currentMonth - 1, date);
      days.push({
        date,
        isCurrentMonth: false,
        rosters: getRostersForDate(dateObj),
        dateObj
      });
    }
    
    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      const dateObj = new Date(currentYear, currentMonth, i);
      days.push({
        date: i,
        isCurrentMonth: true,
        rosters: getRostersForDate(dateObj),
        dateObj
      });
    }
    
    // Next month days: only enough to complete the last row (5 or 6 rows total), not a full extra week
    const totalSoFar = days.length;
    const rowsNeeded = Math.ceil(totalSoFar / 7);
    const nextMonthCount = rowsNeeded * 7 - totalSoFar;
    for (let i = 1; i <= nextMonthCount; i++) {
      const dateObj = new Date(currentYear, currentMonth + 1, i);
      days.push({
        date: i,
        isCurrentMonth: false,
        rosters: getRostersForDate(dateObj),
        dateObj
      });
    }
    
    return days;
  });

  function getRostersForDate(date: Date): any[] {
    const dateStr = date.toDateString();
    return rosters.filter(roster => {
      if (!roster.startTime) return false;
      const rosterDate = new Date(roster.startTime * 1000);
      return rosterDate.toDateString() === dateStr;
    });
  }

  function previousMonth() {
    currentDate = new Date(currentYear, currentMonth - 1, 1);
  }

  function nextMonth() {
    currentDate = new Date(currentYear, currentMonth + 1, 1);
  }

  function goToToday() {
    currentDate = new Date();
  }

  function isToday(dateObj: Date): boolean {
    const today = new Date();
    return dateObj.toDateString() === today.toDateString();
  }

  function handleEmptyDayClick(dayIndex: number, day: CalendarDay) {
    const currentDay = calendarDays[dayIndex];
    const dateObj = new Date(currentDay.dateObj.getTime());

    const year = dateObj.getFullYear();
    const month = dateObj.getMonth() + 1;
    const dayNum = dateObj.getDate();
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

    goto(`${basePath}/new/edit?date=${dateStr}`);
  }

  function formatTime(timestamp: number): string {
    const date = new Date(timestamp * 1000);
    return date.toLocaleTimeString('en-US', { 
      hour: 'numeric', 
      minute: '2-digit',
      hour12: true 
    });
  }

  function getRosterStatus(roster: any): string {
    if (roster.archived) return 'archived';
    if (roster.template) return 'template';
    if (roster.draft) return 'draft';
    return 'linked';
  }

  function getRosterStatusColor(status: string): string {
    switch (status) {
      case 'archived': return 'hsl(var(--muted-foreground))';
      case 'template': return 'hsl(var(--info))';
      case 'draft': return 'hsl(var(--warning))';
      case 'linked': return 'hsl(var(--success))';
      default: return 'hsl(var(--success))';
    }
  }

  function getOwnerAvatar(roster: any): string | null {
    return roster?.organizer?.avatar_url || roster?.owner?.avatar_url || null;
  }

  function getOwnerInitials(roster: any): string {
    const name = roster?.organizer?.user_name || roster?.organizer?.object_name || roster?.owner?.user_name || roster?.owner?.object_name || 'Unknown';
    return name.split(' ').map((n: string) => n[0]).join('').toUpperCase().substring(0, 2);
  }

  function handleAvatarError(avatarUrl: string) {
    failedAvatars.add(avatarUrl);
    failedAvatars = new Set(failedAvatars);
  }

  function isUserSignedUp(roster: any): boolean {
    if (!data.currentUserDiscordId) return false;
    const userId = data.currentUserDiscordId;
    const vcGroups = roster?.vcGroups ?? roster?.VcGroups;
    if (vcGroups && typeof vcGroups === 'object') {
      for (const vcGroup of Object.values(vcGroups) as any[]) {
        const roles = vcGroup?.roles ?? vcGroup?.Roles;
        if (!roles || typeof roles !== 'object') continue;
        for (const role of Object.values(roles) as any[]) {
          if (role?.memberIDs?.includes(userId) || role?.tentativeMemberIDs?.includes(userId)) return true;
          const subRoles = role?.subRoles ?? role?.SubRoles;
          if (subRoles && typeof subRoles === 'object') {
            for (const sub of Object.values(subRoles) as any[]) {
              if (sub?.memberIDs?.includes(userId) || sub?.tentativeMemberIDs?.includes(userId)) return true;
            }
          }
        }
      }
      return false;
    }
    if (!roster?.roles) return false;
    return Object.values(roster.roles).some((role: any) =>
      role?.memberIDs?.includes(userId)
    );
  }

  /** Collect role rows for display from vcGroups or legacy roles */
  function getRoleRows(roster: any): { roleName: string; count: number; max: number; vcGroup?: string }[] {
    const rows: { roleName: string; count: number; max: number; vcGroup?: string }[] = [];
    const vcGroups = roster?.vcGroups ?? roster?.VcGroups;
    if (vcGroups && typeof vcGroups === 'object') {
      for (const vcGroup of Object.values(vcGroups) as any[]) {
        const roles = vcGroup?.roles ?? vcGroup?.Roles;
        const vcGroupName = vcGroup?.name;
        if (!roles || typeof roles !== 'object') continue;
        for (const role of Object.values(roles) as any[]) {
          const count = (role?.memberIDs?.length || 0) + (role?.tentativeMemberIDs?.length || 0);
          const max = role?.maxMembers;
          rows.push({
            roleName: role?.roleName ?? 'Role',
            count,
            max: max === -1 || max === 0 ? Infinity : max ?? 0,
            vcGroup: vcGroupName
          });
          const subRoles = role?.subRoles ?? role?.SubRoles;
          if (subRoles && typeof subRoles === 'object') {
            for (const sub of Object.values(subRoles) as any[]) {
              const subCount = (sub?.memberIDs?.length || 0) + (sub?.tentativeMemberIDs?.length || 0);
              const subMax = sub?.maxMembers;
              rows.push({
                roleName: sub?.roleName ?? 'Role',
                count: subCount,
                max: subMax === -1 || subMax === 0 ? Infinity : subMax ?? 0,
                vcGroup: vcGroupName
              });
            }
          }
        }
      }
      return rows;
    }
    if (!roster?.roles) return rows;
    for (const role of Object.values(roster.roles) as any[]) {
      if ((role as any).id === 'none') continue;
      const count = (role as any).memberIDs?.length || 0;
      const max = (role as any).maxMembers;
      rows.push({
        roleName: (role as any).roleName ?? 'Role',
        count,
        max: max === -1 || max === 0 ? Infinity : max ?? 0
      });
    }
    return rows;
  }

  function getSignedUpCount(roster: any): number {
    const vcGroups = roster?.vcGroups ?? roster?.VcGroups;
    if (vcGroups && typeof vcGroups === 'object') {
      let total = 0;
      for (const vcGroup of Object.values(vcGroups) as any[]) {
        const roles = vcGroup?.roles ?? vcGroup?.Roles;
        if (!roles || typeof roles !== 'object') continue;
        for (const role of Object.values(roles) as any[]) {
          total += (role?.memberIDs?.length || 0) + (role?.tentativeMemberIDs?.length || 0);
          const subRoles = role?.subRoles ?? role?.SubRoles;
          if (subRoles && typeof subRoles === 'object') {
            for (const sub of Object.values(subRoles) as any[]) {
              total += (sub?.memberIDs?.length || 0) + (sub?.tentativeMemberIDs?.length || 0);
            }
          }
        }
      }
      return total;
    }
    if (!roster?.roles) return 0;
    return Object.values(roster.roles)
      .filter((r: any) => r.id !== 'none')
      .reduce((sum: number, r: any) => sum + (r.memberIDs?.length || 0), 0);
  }

  function viewRoster(roster: any) {
    if (roster.archived) {
      goto(`${basePath}/archive/${roster.snowflakeID}`);
    } else {
      goto(`${basePath}/${roster.snowflakeID}`);
    }
  }

  function handleRosterHover(event: MouseEvent, roster: any) {
    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
      hoverTimeout = null;
    }
    if (hideTimeout) {
      clearTimeout(hideTimeout);
      hideTimeout = null;
    }
    
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const cardWidth = 450;
    const cardHeight = 700;
    const margin = 30;
    const offsetFromItem = 10;
    
    let x: number;
    const spaceOnRight = window.innerWidth - rect.right - margin;
    const spaceOnLeft = rect.left - margin;
    
    if (spaceOnRight >= cardWidth + offsetFromItem) {
      x = rect.right + offsetFromItem;
    } else if (spaceOnLeft >= cardWidth + offsetFromItem) {
      x = rect.left - cardWidth - offsetFromItem;
    } else {
      if (spaceOnRight > spaceOnLeft) {
        x = Math.max(margin, window.innerWidth - cardWidth - margin);
      } else {
        x = margin;
      }
    }
    
    let y = rect.top;
    if (y + cardHeight > window.innerHeight - margin) {
      const idealY = window.innerHeight - cardHeight - margin;
      y = Math.max(margin, idealY);
    }
    
    const position = { x, y };
    
    hoverTimeout = window.setTimeout(() => {
      hoverCardPosition = position;
      hoveredRoster = roster;
    }, 300);
  }

  function handleRosterLeave() {
    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
      hoverTimeout = null;
    }
    
    if (hideTimeout) {
      clearTimeout(hideTimeout);
    }
    
    hideTimeout = window.setTimeout(() => {
      if (!isHoveringCard) {
        hoveredRoster = null;
      }
      hideTimeout = null;
    }, 500);
  }

  function handleCardEnter() {
    isHoveringCard = true;
  }

  function handleCardLeave() {
    isHoveringCard = false;
    hoveredRoster = null;
  }

  async function loadRostersData() {
    try {
      const hasCreateOrManage = data.canManageRoster || data.canCreateRoster;
      await rosterStore.loadRosters(serverId, hasCreateOrManage);
    } catch (e) {
      console.error('Failed to fetch rosters:', e);
    }
  }
</script>

<Page>
  <PageToolbar>
    <div
      class="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2"
      data-roster-tour="calendarNav"
    >
      <!-- Calendar Navigation -->
      <div class="flex items-center gap-2">
        <Button variant="outline" size="sm" onclick={previousMonth} aria-label="Previous month">
          <ChevronLeft class="h-4 w-4" />
        </Button>
        <Button variant="outline" size="sm" onclick={goToToday}>
          Today
        </Button>
        <Button variant="outline" size="sm" onclick={nextMonth} aria-label="Next month">
          <ChevronRight class="h-4 w-4" />
        </Button>
        <span class="min-w-[9rem] text-center text-sm font-medium tabular-nums text-foreground">
          {monthNames[currentMonth]} {currentYear}
        </span>
      </div>

      <!-- Visibility Toggles -->
      <div class="flex flex-wrap items-center gap-4 text-sm">
        <span class="font-medium">Show:</span>
        <div
          class="flex items-center gap-2 cursor-pointer"
          onclick={() => showLinked = !showLinked}
          onkeydown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              showLinked = !showLinked;
            }
          }}
          role="button"
          tabindex="0">
          <div class="legend-checkbox bg-success {showLinked ? 'checked' : 'unchecked'}">
            {#if !showLinked}
              <div class="checkbox-x">✕</div>
            {/if}
          </div>
          <span>Linked</span>
        </div>
        {#if data.canManageRoster || data.canCreateRoster}
          <div
            class="flex items-center gap-2 cursor-pointer"
            onclick={() => showDraft = !showDraft}
            onkeydown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                showDraft = !showDraft;
              }
            }}
            role="button"
            tabindex="0">
            <div class="legend-checkbox bg-warning {showDraft ? 'checked' : 'unchecked'}">
              {#if !showDraft}
                <div class="checkbox-x">✕</div>
              {/if}
            </div>
            <span>Draft</span>
          </div>
          <div
            class="flex items-center gap-2 cursor-pointer"
            onclick={() => showArchived = !showArchived}
            onkeydown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                showArchived = !showArchived;
              }
            }}
            role="button"
            tabindex="0">
            <div class="legend-checkbox bg-muted-foreground {showArchived ? 'checked' : 'unchecked'}">
              {#if !showArchived}
                <div class="checkbox-x">✕</div>
              {/if}
            </div>
            <span>Archived</span>
          </div>
        {/if}
      </div>
    </div>
    {#snippet actions()}
      <RosterPageHelpButton />
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
  <!-- Calendar: show structure immediately for faster FCP, loading state in content -->
  {#if loading}
    <div data-guide="calendar" data-roster-tour="calendarGrid">
        <div class="grid grid-cols-7 border-b">
          {#each dayNames as day}
            <div class="p-4 text-center font-semibold text-primary uppercase text-sm border-r last:border-r-0">
              {day}
            </div>
          {/each}
        </div>
        <div class="grid grid-cols-7 divide-x divide-y min-h-[400px]">
          {#each Array(35) as _}
            <div class="min-h-[120px] p-2 bg-muted/30 animate-pulse"></div>
          {/each}
        </div>
    </div>
  {:else}
    <!-- Calendar -->
    <div data-guide="calendar" data-roster-tour="calendarGrid">
        <div class="grid grid-cols-7 border-b">
          {#each dayNames as day}
            <div class="p-4 text-center font-semibold text-primary uppercase text-sm border-r last:border-r-0">
              {day}
            </div>
          {/each}
        </div>
        
        <div class="grid grid-cols-7 divide-x divide-y">
          {#each calendarDays as day, dayIndex}
            {@const isEmptyClickable = day.rosters.length === 0 && (data.canCreateRoster || data.canManageRoster)}
            {@const dayClasses = `min-h-[120px] min-w-0 overflow-hidden p-2 bg-transparent flex flex-col items-start justify-start text-left ${!day.isCurrentMonth ? 'bg-muted/30 opacity-50' : ''} ${isToday(day.dateObj) ? 'bg-primary/10 border-2 border-primary' : ''} ${isEmptyClickable ? 'cursor-pointer hover:bg-muted/50 transition-colors group' : ''}`}
            {#if isEmptyClickable}
              <div
                role="button"
                tabindex="0"
                class={dayClasses}
                onclick={() => handleEmptyDayClick(dayIndex, day)}
                onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleEmptyDayClick(dayIndex, day); } }}
                title="Click to create a roster on this date"
                aria-label="Day {day.date}, click to create roster">
                <div class="calendar-day-content text-sm font-semibold mb-1 flex items-center justify-between">
                  <span>{day.date}</span>
                  <span class="text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">+</span>
                </div>
                <div class="space-y-1 min-w-0 w-full overflow-hidden">
                  {#each day.rosters as roster}
                    {@const status = getRosterStatus(roster)}
                    {@const userSignedUp = isUserSignedUp(roster)}
                    <button 
                      class="w-full min-w-0 overflow-hidden text-left p-1.5 rounded text-xs transition-colors calendar-roster-item status-{status} {userSignedUp ? 'user-signed-up' : ''} {roster.archived ? 'opacity-75' : ''}"
                      onclick={(e) => {
                        e.stopPropagation();
                        viewRoster(roster);
                      }}
                      onmouseenter={(e) => handleRosterHover(e, roster)}
                      onmouseleave={handleRosterLeave}
                      title={roster.name}>
                      <div class="flex items-center gap-1 mb-0.5 min-w-0">
                        <span class="font-semibold text-primary shrink-0">{formatTime(roster.startTime)}</span>
                        {#if roster.archived}
                          <Badge variant="secondary" class="text-[10px] px-1 py-0 shrink-0">Archived</Badge>
                        {/if}
                      </div>
                      <div class="flex items-center gap-1.5 min-w-0 overflow-hidden">
                        <Avatar class="h-3 w-3 shrink-0">
                          {#if getOwnerAvatar(roster) && !failedAvatars.has(getOwnerAvatar(roster) || '')}
                            <AvatarImage 
                              src={getOwnerAvatar(roster)} 
                              alt=""
                              onerror={() => handleAvatarError(getOwnerAvatar(roster) || '')} />
                          {/if}
                          <AvatarFallback class="text-[8px]">{getOwnerInitials(roster)}</AvatarFallback>
                        </Avatar>
                        <span class="truncate min-w-0">{roster.name}</span>
                      </div>
                    </button>
                  {/each}
                </div>
              </div>
            {:else}
              <div class={dayClasses}>
                <div class="calendar-day-content text-sm font-semibold mb-1 flex items-center justify-between">
                  <span>{day.date}</span>
                </div>
                <div class="space-y-1 min-w-0 w-full overflow-hidden">
                  {#each day.rosters as roster}
                    {@const status = getRosterStatus(roster)}
                    {@const userSignedUp = isUserSignedUp(roster)}
                    <button 
                      class="w-full min-w-0 overflow-hidden text-left p-1.5 rounded text-xs transition-colors calendar-roster-item status-{status} {userSignedUp ? 'user-signed-up' : ''} {roster.archived ? 'opacity-75' : ''}"
                      onclick={(e) => {
                        e.stopPropagation();
                        viewRoster(roster);
                      }}
                      onmouseenter={(e) => handleRosterHover(e, roster)}
                      onmouseleave={handleRosterLeave}
                      title={roster.name}>
                      <div class="flex items-center gap-1 mb-0.5 min-w-0">
                        <span class="font-semibold text-primary shrink-0">{formatTime(roster.startTime)}</span>
                        {#if roster.archived}
                          <Badge variant="secondary" class="text-[10px] px-1 py-0 shrink-0">Archived</Badge>
                        {/if}
                      </div>
                      <div class="flex items-center gap-1.5 min-w-0 overflow-hidden">
                        <Avatar class="h-3 w-3 shrink-0">
                          {#if getOwnerAvatar(roster) && !failedAvatars.has(getOwnerAvatar(roster) || '')}
                            <AvatarImage 
                              src={getOwnerAvatar(roster)} 
                              alt=""
                              onerror={() => handleAvatarError(getOwnerAvatar(roster) || '')} />
                          {/if}
                          <AvatarFallback class="text-[8px]">{getOwnerInitials(roster)}</AvatarFallback>
                        </Avatar>
                        <span class="truncate min-w-0">{roster.name}</span>
                      </div>
                    </button>
                  {/each}
                </div>
              </div>
            {/if}
          {/each}
        </div>
    </div>
  {/if}
  </PageBody>

  <!-- Hover Card -->
  {#if hoveredRoster}
    {@const roleRows = getRoleRows(hoveredRoster)}
    {@const vcGroupsArray = hoveredRoster?.vcGroups ?? hoveredRoster?.VcGroups}
    <div 
      class="fixed z-50 w-[450px] bg-card border rounded-lg shadow-lg p-4 space-y-4"
      style="left: {hoverCardPosition.x}px; top: {hoverCardPosition.y}px;"
      role="tooltip"
      onmouseenter={handleCardEnter}
      onmouseleave={handleCardLeave}>
      <div>
        <h3 class="font-semibold text-lg mb-2">{hoveredRoster.name}</h3>
        <div class="flex items-center gap-2 text-sm text-muted-foreground mb-2">
          <span>{formatTime(hoveredRoster.startTime)}</span>
          <span>•</span>
          <div class="flex items-center gap-1.5">
            <Avatar class="h-4 w-4">
              {#if getOwnerAvatar(hoveredRoster) && !failedAvatars.has(getOwnerAvatar(hoveredRoster) || '')}
                <AvatarImage 
                  src={getOwnerAvatar(hoveredRoster)} 
                  alt=""
                  onerror={() => handleAvatarError(getOwnerAvatar(hoveredRoster) || '')} />
              {/if}
              <AvatarFallback class="text-[10px]">{getOwnerInitials(hoveredRoster)}</AvatarFallback>
            </Avatar>
            <span>{hoveredRoster.organizer?.object_name || hoveredRoster.organizer?.user_name || hoveredRoster.owner?.object_name || hoveredRoster.owner?.user_name || 'Unknown'}</span>
          </div>
        </div>
      </div>
      
      {#if hoveredRoster.description}
        <div class="prose prose-invert max-w-none text-sm">
          <GuildRenderedContent content={hoveredRoster.description} {serverId} />
        </div>
      {/if}
      
      {#if hoveredRoster.archived}
        {@const signedUp = getSignedUpCount(hoveredRoster)}
        <div class="flex gap-4 text-sm">
          <div>
            <span class="text-muted-foreground">Signed Up:</span>
            <span class="ml-2 font-semibold">{signedUp}</span>
          </div>
          {#if hoveredRoster.attendedCount !== null && hoveredRoster.attendedCount !== undefined}
            <div>
              <span class="text-muted-foreground">Attended:</span>
              <span class="ml-2 font-semibold">{hoveredRoster.attendedCount}</span>
            </div>
          {/if}
        </div>
      {/if}
      
      {#if vcGroupsArray && typeof vcGroupsArray === 'object' && Object.keys(vcGroupsArray).length > 0}
        <div class="space-y-3">
          <h4 class="font-semibold text-sm">Roles:</h4>
          {#each Object.values(vcGroupsArray).sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0)) as vcGroup}
            {@const vg = vcGroup as any}
            <div class="space-y-1">
              <div class="font-medium text-sm text-foreground">{vg.name}</div>
              {#each Object.entries(vg.roles ?? vg.Roles ?? {}) as [roleId, role]}
                {#if roleId !== 'none'}
                  {@const typedRole = role as any}
                  {@const roleCount = (typedRole.memberIDs?.length || 0) + (typedRole.tentativeMemberIDs?.length || 0)}
                  {@const roleMax = typedRole.maxMembers === -1 || typedRole.maxMembers === 0 ? '∞' : typedRole.maxMembers}
                  <div class="pl-4 py-1 rounded bg-muted/50">
                    <div class="flex justify-between items-center gap-2">
                      <span class="text-sm">{typedRole.roleName}</span>
                      <span class="text-xs text-muted-foreground shrink-0">{roleCount} / {roleMax}</span>
                    </div>
                  </div>
                  {#if typedRole.subRoles && typeof typedRole.subRoles === 'object'}
                    {#each Object.entries(typedRole.subRoles) as [subRoleId, subRole]}
                      {@const typedSub = subRole as any}
                      {@const subCount = (typedSub.memberIDs?.length || 0) + (typedSub.tentativeMemberIDs?.length || 0)}
                      {@const subMax = typedSub.maxMembers === -1 || typedSub.maxMembers === 0 ? '∞' : typedSub.maxMembers}
                      <div class="pl-8 py-1 rounded bg-muted/30">
                        <div class="flex justify-between items-center gap-2">
                          <span class="text-xs">└ {typedSub.roleName}</span>
                          <span class="text-xs text-muted-foreground shrink-0">{subCount} / {subMax}</span>
                        </div>
                      </div>
                    {/each}
                  {/if}
                {/if}
              {/each}
            </div>
          {/each}
        </div>
      {:else if roleRows.length > 0}
        <div class="space-y-2">
          <h4 class="font-semibold text-sm">Roles:</h4>
          {#each roleRows as row}
            <div class="p-2 rounded bg-muted/50">
              <div class="flex justify-between items-center mb-1">
                <span class="font-medium text-sm">{row.roleName}</span>
                <span class="text-xs text-muted-foreground">
                  {row.count} / {row.max === Infinity ? '∞' : row.max}
                </span>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</Page>

<style>
  .legend-checkbox {
    width: 20px;
    height: 20px;
    border-radius: 4px;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s;
    border: 2px solid transparent;
  }

  .legend-checkbox.checked {
    opacity: 1;
  }

  .legend-checkbox.unchecked {
    opacity: 0.4;
    border-color: rgba(255, 255, 255, 0.3);
  }

  .checkbox-x {
    color: white;
    font-size: 14px;
    font-weight: bold;
    line-height: 1;
  }

  /* Calendar roster status colors */
  :global(.calendar-roster-item.status-linked) {
    border-left: 4px solid hsl(var(--success));
    background-color: hsl(var(--success) / 0.08);
  }

  :global(.calendar-roster-item.status-linked:hover) {
    background-color: hsl(var(--success) / 0.14);
  }

  :global(.calendar-roster-item.status-draft) {
    border-left: 4px solid hsl(var(--warning));
    background-color: hsl(var(--warning) / 0.08);
  }

  :global(.calendar-roster-item.status-draft:hover) {
    background-color: hsl(var(--warning) / 0.14);
  }

  :global(.calendar-roster-item.status-template) {
    border-left: 4px solid hsl(var(--info));
    background-color: hsl(var(--info) / 0.08);
  }

  :global(.calendar-roster-item.status-template:hover) {
    background-color: hsl(var(--info) / 0.14);
  }

  :global(.calendar-roster-item.status-archived) {
    border-left: 4px solid hsl(var(--muted-foreground));
    background-color: hsl(var(--muted-foreground) / 0.08);
  }

  :global(.calendar-roster-item.status-archived:hover) {
    background-color: hsl(var(--muted-foreground) / 0.14);
  }

  :global(.calendar-roster-item.user-signed-up) {
    border: 2px solid rgba(var(--primary), 0.5);
  }
</style>

