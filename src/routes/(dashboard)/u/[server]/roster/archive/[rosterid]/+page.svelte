<script lang="ts">
  import { onMount } from 'svelte';
  import { rosterStore } from '$lib/stores/rosterStore';
  import { deleteRoster, deleteRosterFeedback, getRosterFeedback } from '$lib/client/rosterRealtime';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
  import VoiceTimelineNew from '$lib/VoiceTimelineNew.svelte';
  import GuildRenderedContent from '$lib/components/GuildRenderedContent.svelte';
  import { Callout, Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Button } from '$lib/components/ui/button';
  import { ButtonGroup } from '$lib/components/ui/button-group';
  import * as Dialog from '$lib/components/ui/dialog';
  import { ArrowLeft, Trash2, Copy, Clock } from 'lucide-svelte';
  import RosterPageHelpButton from '$lib/components/roster/RosterPageHelpButton.svelte';
  import RosterTimelineNoteForm from '$lib/components/roster/RosterTimelineNoteForm.svelte';
  import type { RosterTimelineNoteMarker } from '$lib/components/timeline/VoiceTimelinePanel.svelte';
  import { goto } from '$app/navigation';
  import { toast } from '$lib/toast/toast.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  
  let isLoading = $state(true);
  let roster = $state<any>(null);
  let error = $state<string | null>(null);
  let feedbackData = $state<any>(null);
  let loadingFeedback = $state(false);
  let deletingFeedbackId = $state<string | null>(null);
  
  // Delete modal state
  let showDeleteConfirm = $state(false);
  let deleteError = $state('');
  let deleting = $state(false);
  
  const canEdit = $derived(
    roster &&
    (
      data.canManageRoster === true ||
      (data.currentUserDiscordId && roster.ownerID === data.currentUserDiscordId)
    )
  );
  
  const canDeleteArchive = $derived(data.canManageRoster === true);
  
  const canRecreateRoster = $derived(data.canCreateRoster === true || data.canManageRoster === true);
  
  const canDeleteFeedback = $derived(
    roster &&
    data.canManageRoster === true
  );

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const basePath = $derived(`/u/${serverId}/roster`);

  let timelineItems = $state<any[]>([]);
  let notesAccess = $state<any>(null);
  let timelineNotesLoading = $state(true);

  const manualNotes = $derived(
    timelineItems.filter((item: any) => item?.entryType === 'note' || item?.entryType === 'tag')
  );

  const noteMarkers = $derived.by((): RosterTimelineNoteMarker[] =>
    manualNotes.map((item: any) => ({
      atMs: Number(item.eventAt),
      label: String(item.label ?? 'Note'),
      body: item.body ? String(item.body) : undefined
    }))
  );

  const notesGated = $derived(Boolean(notesAccess?.gatingEnabled) && !Boolean(notesAccess?.allowed));

  async function loadTimelineNotes() {
    const rosterId = data.rosterId;
    if (!rosterId) return;
    try {
      const response = await fetch(`/api/roster-timeline/${encodeURIComponent(rosterId)}`);
      if (!response.ok) return;
      const result = await response.json();
      timelineItems = Array.isArray(result?.data?.items) ? result.data.items : [];
      notesAccess = result?.data?.notesAccess ?? null;
    } catch (e) {
      console.error('Error loading timeline notes:', e);
    } finally {
      timelineNotesLoading = false;
    }
  }

  function rosterStartMs(roster: any): number | null {
    const n = Number(roster?.startTime);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n < 1_000_000_000_000 ? n * 1000 : n;
  }

  async function loadFeedback() {
    if (!roster) return;
    loadingFeedback = true;
    try {
      feedbackData = await getRosterFeedback(roster.snowflakeID);
    } catch (e) {
      console.error('Error loading feedback:', e);
    } finally {
      loadingFeedback = false;
    }
  }

  async function deleteFeedback(feedbackId: string) {
    if (!roster || !canDeleteFeedback) return;
    deletingFeedbackId = feedbackId;
    try {
      await deleteRosterFeedback(roster.snowflakeID, feedbackId);
      await loadFeedback();
    } catch (e) {
      console.error('Error deleting feedback:', e);
      toast.fail(e, 'Failed to delete feedback');
    } finally {
      deletingFeedbackId = null;
    }
  }

  async function loadArchivedRosterData() {
    try {
      const rosterId = data.rosterId;
      if (!rosterId) {
        error = 'Missing roster ID';
        return;
      }

      const cached = await rosterStore.getArchivedRoster(rosterId, serverId);
      if (cached) {
        roster = cached;
        isLoading = false;
        void loadFeedback();
      }

      const fresh = await rosterStore.refreshArchivedRosterInBackground(rosterId, true);
      if (fresh) {
        roster = fresh;
        await loadFeedback();
      } else if (!cached) {
        error = 'Failed to load archived roster';
      }
    } catch (e) {
      console.error('Error loading archived roster:', e);
      if (!roster) {
        error = 'Failed to load archived roster';
      }
    } finally {
      isLoading = false;
    }
  }

  onMount(async () => {
    void loadTimelineNotes();
    await loadArchivedRosterData();
  });

  function getMemberCount(roster: any) {
    if (roster.roles) {
      return Object.values(roster.roles).reduce((total: number, role: any) => {
        if (role.id === 'none') return total;
        return total + (role.memberIDs ? role.memberIDs.length : 0)
      }, 0)
    }
    return roster.memberCount || 0
  }

  function formatDate(timestamp: number) {
    return new Date(timestamp * 1000).toLocaleString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short'
    })
  }

  function formatReadyTime(startTime: number, readyTimeOffset: number) {
    if (!startTime || readyTimeOffset === null || readyTimeOffset === undefined) return null;
    if (readyTimeOffset <= 0) return null;
    const readyTime = startTime - (readyTimeOffset * 60);
    return formatDate(readyTime);
  }

  function getRoles(roster: any) {
    return roster && roster.roles ? Object.values(roster.roles).filter((role: any) => role.id !== 'none') : []
  }

  function getRolesByVcGroup(roster: any) {
    const roles = getRoles(roster);
    const vcGroupMap = new Map<string, any[]>();
    
    roles.forEach((role: any) => {
      const vcGroup = role.vcGroup || 'Unassigned';
      if (!vcGroupMap.has(vcGroup)) {
        vcGroupMap.set(vcGroup, []);
      }
      vcGroupMap.get(vcGroup)!.push(role);
    });
    
    return Array.from(vcGroupMap.entries()).map(([vcGroup, rolesInGroup]) => ({
      vcGroup,
      roles: rolesInGroup
    }));
  }

  function getOwnerDisplayName(roster: any) {
    if (roster?.owner?.object_name) return roster.owner.object_name;
    return roster?.ownerID || 'Unknown Owner';
  }

  function getOwnerAvatar(roster: any) {
    if (roster?.owner?.avatar_url) return roster.owner.avatar_url;
    return null;
  }

  function getOwnerInitials(roster: any) {
    if (roster?.owner?.object_name) {
      const name = roster.owner.object_name;
      const words = name.split(' ');
      if (words.length >= 2) {
        return (words[0][0] + words[words.length - 1][0]).toUpperCase();
      }
      return name[0]?.toUpperCase() || '?';
    }
    return (roster?.ownerID || 'UO').substring(0, 2).toUpperCase();
  }

  function getAttendeesCount(roster: any) {
    if (!roster?.voiceTimelines) return 0;
    const uniqueUserIds = new Set<string>();
    Object.values(roster.voiceTimelines).forEach((timeline: any) => {
      if (timeline?.events) {
        Object.keys(timeline.events).forEach(userId => {
          uniqueUserIds.add(userId);
        });
      }
    });
    return uniqueUserIds.size;
  }

  // Get all users who attended from timelines
  function getAttendedUserIds(roster: any): Set<string> {
    const attendedUsers = new Set<string>();
    
    if (!roster?.voiceTimelines) {
      return attendedUsers;
    }
    
    Object.values(roster.voiceTimelines).forEach((timeline: any) => {
      if (timeline?.events) {
        Object.entries(timeline.events).forEach(([userId, userEvents]: [string, any]) => {
          // Only add user if they have actual events (not just an empty array)
          if (Array.isArray(userEvents) && userEvents.length > 0) {
            attendedUsers.add(userId);
          }
        });
      }
    });
    
    return attendedUsers;
  }

  // Get all users who signed up
  function getSignedUpUserIds(roster: any): Set<string> {
    const signedUpUsers = new Set<string>();
    
    if (!roster?.roles) {
      return signedUpUsers;
    }
    
    Object.values(roster.roles).forEach((role: any) => {
      if (role.id !== 'none' && role.memberIDs) {
        role.memberIDs.forEach((userId: string) => {
          signedUpUsers.add(userId);
        });
      }
    });
    
    return signedUpUsers;
  }

  // Get attendance status for a user
  function getAttendanceStatus(roster: any, userId: string, role: any): 'attended' | 'no-show' | 'crasher' | 'wrong-role' {
    const attendedUsers = getAttendedUserIds(roster);
    const signedUpUsers = getSignedUpUserIds(roster);
    
    const attended = attendedUsers.has(userId);
    const signedUp = signedUpUsers.has(userId);
    
    if (!signedUp && attended) {
      return 'crasher'; // Attended but wasn't signed up
    }
    
    if (signedUp && !attended) {
      return 'no-show'; // Signed up but didn't attend
    }
    
    if (signedUp && attended) {
      // Check if they attended the correct channel for their role
      const vcGroup = role.vcGroup;
      const correctChannelId = roster.voiceChannels?.[vcGroup];
      
      if (correctChannelId && roster.voiceTimelines) {
        const correctTimeline = roster.voiceTimelines[correctChannelId];
        
        // Check if user has events in the correct timeline
        if (correctTimeline?.events?.[userId]) {
          return 'attended'; // Attended correct channel
        } else {
          // User attended but not in the correct channel
          return 'wrong-role'; // Attended wrong channel
        }
      }
      
      return 'attended'; // Default to attended if we can't verify channel
    }
    
    return 'no-show'; // Default to no-show
  }

  // Get VC group members with attendance tracking
  function getVcGroupMembersWithAttendance(roster: any, vcGroup: string): { userId: string, wasSignedUpForThisVcGroup: boolean, attendedThisChannel: boolean, attended: boolean }[] {
    const members: { userId: string, wasSignedUpForThisVcGroup: boolean, attendedThisChannel: boolean, attended: boolean }[] = [];
    const processedUsers = new Set<string>();
    
    // Get the correct channel ID for this VC group
    const correctChannelId = roster?.voiceChannels?.[vcGroup];
    
    // Find all roles in this VC group
    const rolesInVcGroup = Object.values(roster?.roles || {}).filter((r: any) => r.vcGroup === vcGroup && r.id !== 'none');
    const attendedUsers = getAttendedUserIds(roster);
    
    // Add all users signed up for roles in this VC group
    rolesInVcGroup.forEach((role: any) => {
      role.memberIDs?.forEach((userId: string) => {
        if (!processedUsers.has(userId)) {
          processedUsers.add(userId);
          
          // Check if they attended this VC group's channel
          const attendedThisChannel = correctChannelId && roster?.voiceTimelines?.[correctChannelId]?.events?.[userId];
          const attended = attendedUsers.has(userId);
          
          members.push({ 
            userId, 
            wasSignedUpForThisVcGroup: true,
            attendedThisChannel: !!attendedThisChannel,
            attended
          });
        }
      });
    });
    
    // Add users who attended this channel but were signed up for OTHER VC groups or not signed up at all
    if (roster?.voiceTimelines && correctChannelId) {
      const timeline = roster.voiceTimelines[correctChannelId];
      if (timeline?.events) {
        Object.keys(timeline.events).forEach(userId => {
          if (!processedUsers.has(userId)) {
            processedUsers.add(userId);
            
            members.push({ 
              userId, 
              wasSignedUpForThisVcGroup: false, // Not signed up for THIS VC group
              attendedThisChannel: true,
              attended: true
            });
          }
        });
      }
    }
    
    return members;
  }

  // Get user display name
  function getUserDisplayName(userId: string) {
    if (roster?.memberMap?.[userId]?.object_name) {
      return roster.memberMap[userId].object_name;
    }
    
    // Fall back to voice timeline events for crashers
    if (roster?.voiceTimelines) {
      for (const timeline of Object.values(roster.voiceTimelines)) {
        if (timeline && typeof timeline === 'object' && 'events' in timeline) {
          const events = (timeline as any).events;
          if (events?.[userId] && Array.isArray(events[userId])) {
            const userEvents = events[userId];
            if (userEvents.length > 0 && userEvents[0].username) {
              return userEvents[0].username;
            }
          }
        }
      }
    }
    
    return userId;
  }

  // Get user avatar
  function getUserAvatar(userId: string) {
    if (roster?.memberMap?.[userId]?.avatar_url) {
      return roster.memberMap[userId].avatar_url;
    }
    
    // Fall back to voice timeline events for crashers
    if (roster?.voiceTimelines) {
      for (const timeline of Object.values(roster.voiceTimelines)) {
        if (timeline && typeof timeline === 'object' && 'events' in timeline) {
          const events = (timeline as any).events;
          if (events?.[userId] && Array.isArray(events[userId])) {
            const userEvents = events[userId];
            if (userEvents.length > 0 && userEvents[0].avatar) {
              return userEvents[0].avatar;
            }
          }
        }
      }
    }
    
    return null;
  }

  // Get user initials
  function getUserInitials(userId: string) {
    const displayName = getUserDisplayName(userId);
    
    if (displayName !== userId) {
      const words = displayName.split(' ');
      if (words.length >= 2) {
        return (words[0][0] + words[words.length - 1][0]).toUpperCase();
      }
      return displayName[0]?.toUpperCase() || '?';
    }
    
    return userId.substring(0, 2).toUpperCase();
  }

  // Organize members by role groups with attendance
  function organizeByRoleGroups(members: any[], vcGroupRoles: any[], roster: any) {
    const groups: { roleName: string; color: string; members: any[] }[] = [];
    const signedUpGlobally = getSignedUpUserIds(roster);
    
    // Create a group for each role
    vcGroupRoles.forEach((role: any, index: number) => {
      const roleMembers = members.filter(m => {
        // Check if member was signed up for this role
        return m.wasSignedUpForThisVcGroup && role.memberIDs?.includes(m.userId);
      });
      if (roleMembers.length > 0) {
        groups.push({
          roleName: role.roleName,
          color: `hsl(${210 + index * 30}, 70%, 50%)`, // Generate colors
          members: roleMembers
        });
      }
    });
    
    // Add users who attended but weren't signed up for THIS VC group
    const wrongChannel = members.filter(m => 
      !m.wasSignedUpForThisVcGroup && 
      m.attendedThisChannel && 
      signedUpGlobally.has(m.userId)
    );
    const crashers = members.filter(m => 
      !m.wasSignedUpForThisVcGroup && 
      m.attendedThisChannel && 
      !signedUpGlobally.has(m.userId)
    );
    
    if (wrongChannel.length > 0) {
      groups.push({
        roleName: 'Wrong Channel',
        color: '#9C27B0',
        members: wrongChannel
      });
    }
    
    if (crashers.length > 0) {
      groups.push({
        roleName: 'Not Signed Up',
        color: '#555',
        members: crashers
      });
    }
    
    return groups;
  }

  // Role colors for timeline visualization
  const roleColors = [
    '#FF6B6B', // Red
    '#4ECDC4', // Teal
    '#45B7D1', // Blue
    '#FFA07A', // Light Salmon
    '#98D8C8', // Mint
    '#F7DC6F', // Yellow
    '#BB8FCE', // Purple
    '#85C1E2', // Sky Blue
    '#F8B739', // Orange
    '#52BE80'  // Green
  ];

  // Parse complex timestamp format
  function parseComplexTimestamp(timestamp: string): Date | null {
    try {
      // Handle the complex format: 2025-10-24T10:35:29.519300400-04:00[America/New_York]
      // Extract the main timestamp part before the timezone info
      const mainPart = timestamp.split('[')[0];
      
      // Parse the timestamp with timezone offset
      const date = new Date(mainPart);
      
      // Check if the date is valid
      if (isNaN(date.getTime())) {
        console.error('Invalid timestamp:', timestamp);
        return null;
      }
      
      return date;
    } catch (e) {
      console.error('Error parsing timestamp:', timestamp, e);
      return null;
    }
  }

  // Get channel timeline events
  function getChannelTimelineEvents(timeline: any) {
    if (!timeline?.events) {
      return [];
    }

    const allEvents: any[] = [];
    let eventId = 0;
    
    // First pass: find latest username/avatar for each user
    const userLatestNames: Record<string, { username: string; avatar: string }> = {};
    
    Object.entries(timeline.events).forEach(([userId, userEvents]: [string, any]) => {
      if (Array.isArray(userEvents)) {
        let latestEvent: any = null;
        let latestTimestamp: Date | null = null;
        
        userEvents.forEach(event => {
          const parsedTimestamp = parseComplexTimestamp(event.timestamp);
          if (parsedTimestamp && (!latestTimestamp || parsedTimestamp > latestTimestamp)) {
            latestTimestamp = parsedTimestamp;
            latestEvent = event;
          }
        });
        
        if (latestEvent) {
          userLatestNames[userId] = {
            username: latestEvent.username,
            avatar: latestEvent.avatar
          };
        }
      }
    });
    
    // Second pass: create events with proper format
    Object.entries(timeline.events).forEach(([userId, userEvents]: [string, any]) => {
      if (Array.isArray(userEvents)) {
        const userInfo = userLatestNames[userId];
        if (userInfo) {
          userEvents.forEach((event: any) => {
            const parsedTimestamp = parseComplexTimestamp(event.timestamp);
            if (parsedTimestamp) {
              allEvents.push({
                id: eventId++,
                type: event.type,
                username: event.username,
                avatar: event.avatar,
                timestamp: parsedTimestamp,
                channel: timeline.name,
                duration: null,
                latestUsername: userInfo.username,
                latestAvatar: userInfo.avatar,
                userId: userId
              });
            }
          });
        }
      }
    });

    return allEvents.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  // Get voice timelines as an array
  function getVoiceTimelinesArray(roster: any) {
    if (!roster?.voiceTimelines) {
      return [];
    }
    return Object.values(roster.voiceTimelines);
  }

  // Function to get user color map for timeline visualization
  function getUserColorMap(roster: any, channelId?: string): Record<string, string> {
    const colorMap: Record<string, string> = {};
    
    if (!roster?.roles) {
      return colorMap;
    }
    
    // Get all users who are signed up globally
    const signedUpGlobally = getSignedUpUserIds(roster);
    
    // Map each VC group to its correct channel ID
    const vcGroupToChannel: Record<string, string> = {};
    Object.entries(roster.voiceChannels || {}).forEach(([vcGroup, channelId]) => {
      vcGroupToChannel[vcGroup] = channelId as string;
    });
    
    // Map each user to their VC group
    const userToVcGroup: Record<string, string> = {};
    Object.values(roster.roles || {}).forEach((role: any) => {
      if (role.memberIDs && Array.isArray(role.memberIDs)) {
        role.memberIDs.forEach((userId: string) => {
          if (!userToVcGroup[userId]) {
            userToVcGroup[userId] = role.vcGroup;
          }
        });
      }
    });
    
    // Get all roles grouped by VC group
    const vcGroups = getRolesByVcGroup(roster);
    
    vcGroups.forEach((vcGroupData) => {
      vcGroupData.roles.forEach((role: any, roleIndex: number) => {
        if (role.memberIDs && Array.isArray(role.memberIDs)) {
          role.memberIDs.forEach((userId: string) => {
            // Assign color based on role index within the VC group
            // First role gets first color, etc.
            if (!colorMap[userId]) {
              colorMap[userId] = roleColors[roleIndex % roleColors.length];
            }
          });
        }
      });
    });
    
    // If a specific channel ID is provided, override colors for wrong channel users
    if (channelId && roster.voiceTimelines?.[channelId]?.events) {
      const timelineEvents = roster.voiceTimelines[channelId].events;
      
      Object.keys(timelineEvents).forEach(userId => {
        const userVcGroup = userToVcGroup[userId];
        const correctChannelForUser = userVcGroup ? vcGroupToChannel[userVcGroup] : null;
        
        // Check if user is in wrong channel (signed up but in wrong channel)
        if (correctChannelForUser && correctChannelForUser !== channelId && signedUpGlobally.has(userId)) {
          colorMap[userId] = '#9C27B0'; // Purple for wrong channel
        }
        // Check if user is a crasher (not signed up at all)
        else if (!signedUpGlobally.has(userId)) {
          colorMap[userId] = '#2196F3'; // Blue for crasher
        }
        // Otherwise use their role color (already set above)
      });
    }
    
    return colorMap;
  }

  // Function to get user role order map for timeline sorting
  function getUserRoleOrderMap(roster: any): Record<string, number> {
    const orderMap: Record<string, number> = {};
    
    if (!roster?.roles) {
      return orderMap;
    }
    
    // Get all roles grouped by VC group
    const vcGroups = getRolesByVcGroup(roster);
    
    vcGroups.forEach((vcGroupData) => {
      vcGroupData.roles.forEach((role: any, roleIndex: number) => {
        if (role.memberIDs && Array.isArray(role.memberIDs)) {
          role.memberIDs.forEach((userId: string) => {
            // Assign order based on role index (lower = appears first)
            if (!(userId in orderMap)) {
              orderMap[userId] = roleIndex;
            }
          });
        }
      });
    });
    
    return orderMap;
  }

  // Function to sort timeline events by role order
  function sortTimelineEventsByRole(events: any[], roster: any) {
    const roleOrderMap = getUserRoleOrderMap(roster);
    
    // Create a map of userId to order
    const userOrderMap: Record<string, number> = {};
    events.forEach(event => {
      const userId = event.userId || event.username;
      if (!(userId in userOrderMap)) {
        // Users with assigned roles get their role order, crashers get a high number
        userOrderMap[userId] = roleOrderMap[userId] ?? 999;
      }
    });
    
    // Sort events: first by role order, then by first appearance time
    const sortedEvents = [...events].sort((a, b) => {
      const aUserId = a.userId || a.username;
      const bUserId = b.userId || b.username;
      
      const aOrder = userOrderMap[aUserId];
      const bOrder = userOrderMap[bUserId];
      
      // First compare by role order
      if (aOrder !== bOrder) {
        return aOrder - bOrder;
      }
      
      // If same role order, sort by timestamp
      return a.timestamp.getTime() - b.timestamp.getTime();
    });
    
    return sortedEvents;
  }

  // Show delete confirmation modal
  function handleDelete() {
    deleteError = '';
    showDeleteConfirm = true;
  }

  // Confirm delete
  async function confirmDelete() {
    if (!roster) return;
    
    deleteError = '';
    deleting = true;

    try {
      await deleteRoster(roster.snowflakeID, false);
      showDeleteConfirm = false;
      goto(`${basePath}/archive`);
    } catch (error) {
      console.error('Delete error:', error);
      deleteError = 'Failed to delete roster';
    } finally {
      deleting = false;
    }
  }

  // Navigate to create page with archived roster as template
  function handleRecreate() {
    if (!roster) return;
    goto(`${basePath}/new/edit?archived=${roster.snowflakeID}`);
  }
</script>

<Page>
  <!-- Delete Confirmation Dialog -->
  <Dialog.Root bind:open={showDeleteConfirm}>
    <Dialog.Content class="!max-w-md w-auto">
      <Dialog.Header>
        <Dialog.Title>Delete Roster?</Dialog.Title>
        <Dialog.Description>
          Are you sure you want to permanently delete "<strong>{roster?.name}</strong>"? This action cannot be undone.
        </Dialog.Description>
      </Dialog.Header>
      {#if deleteError}
        <Callout variant="danger">{deleteError}</Callout>
      {/if}
      <Dialog.Footer>
        <Button variant="destructive" onclick={confirmDelete} disabled={deleting}>
          {deleting ? 'Deleting...' : 'Yes, Delete'}
        </Button>
        <Button variant="outline" onclick={() => showDeleteConfirm = false} disabled={deleting}>
          Cancel
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>

  <PageToolbar>
    <Button variant="ghost" size="icon" class="h-8 w-8" href={`${basePath}/archive`} title="Back to archive" aria-label="Back to archive">
      <ArrowLeft class="h-4 w-4" />
    </Button>
    {#if roster && !isLoading && !error}
      <Badge variant="muted">Archived</Badge>
      <span class="min-w-0 truncate text-sm font-medium">{roster.name}</span>
    {/if}
    {#snippet actions()}
      <RosterPageHelpButton />
      {#if roster && !isLoading && !error && (canRecreateRoster || canDeleteArchive)}
        <ButtonGroup>
          <Button variant="outline" size="sm" href={`${basePath}/${roster.snowflakeID}/timeline`}>
            <Clock class="h-4 w-4 mr-2" />
            Timeline
          </Button>
          {#if canRecreateRoster}
            <Button variant="outline" size="sm" onclick={handleRecreate}>
              <Copy class="h-4 w-4 mr-2" />
              Recreate
            </Button>
          {/if}
          {#if canDeleteArchive}
            <Button variant="destructive" size="sm" onclick={handleDelete} disabled={deleting}>
              <Trash2 class="h-4 w-4 mr-2" />
              {deleting ? 'Deleting...' : 'Delete'}
            </Button>
          {/if}
        </ButtonGroup>
      {/if}
    {/snippet}
  </PageToolbar>

  {#if isLoading}
    <PageBody>
      <PageState variant="loading" skeleton="cards" />
    </PageBody>
  {:else if error}
    <PageBody>
      <PageState variant="error" title="Roster unavailable" message={error} onRetry={loadArchivedRosterData} />
    </PageBody>
  {:else if roster}
    <PageBody>
      <!-- Roster Header -->
      <div data-roster-tour="archiveDetailSummary">
        <Panel>
          <div class="space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div class="flex items-center gap-2">
                <strong class="text-muted-foreground">Organizer:</strong>
                <div class="flex items-center gap-2">
                  <Avatar class="h-6 w-6">
                    {#if getOwnerAvatar(roster)}
                      <AvatarImage src={getOwnerAvatar(roster)} alt={getOwnerDisplayName(roster)} />
                    {/if}
                    <AvatarFallback class="text-xs">{getOwnerInitials(roster)}</AvatarFallback>
                  </Avatar>
                  <span>{getOwnerDisplayName(roster)}</span>
                </div>
              </div>
              <div>
                <strong class="text-muted-foreground">Date:</strong>
                <span class="ml-2 tabular-nums">{formatDate(roster.startTime)}</span>
              </div>
              <div>
                <strong class="text-muted-foreground">Location:</strong>
                <span class="ml-2">{roster.rondevous || 'Not specified'}</span>
              </div>
              {#if roster.readyTimeOffset !== null && roster.readyTimeOffset !== undefined}
                <div>
                  <strong class="text-muted-foreground">Ready Time:</strong>
                  <span class="ml-2 tabular-nums">{formatReadyTime(roster.startTime, roster.readyTimeOffset) || 'N/A'}</span>
                </div>
              {/if}
            </div>

            {#if roster.description}
              <div>
                <strong class="text-muted-foreground block mb-2">Description:</strong>
                <div class="prose prose-invert max-w-none">
                  <GuildRenderedContent content={roster.description} {serverId} />
                </div>
              </div>
            {/if}

            {#if roster.tags && roster.tags.length > 0}
              <div>
                <strong class="text-muted-foreground block mb-2">Tags:</strong>
                <div class="flex flex-wrap gap-2">
                  {#each roster.tags as tag}
                    <Badge variant="outline">{tag}</Badge>
                  {/each}
                </div>
              </div>
            {/if}

            <div class="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-border">
              <div>
                <strong class="text-muted-foreground">Signed Up:</strong>
                <span class="ml-2 font-semibold tabular-nums">{getMemberCount(roster)}</span>
              </div>
              <div>
                <strong class="text-muted-foreground">Attended:</strong>
                <span class="ml-2 font-semibold tabular-nums">{getAttendeesCount(roster)}</span>
              </div>
              {#if feedbackData && feedbackData.averageRating !== null && feedbackData.averageRating !== undefined}
                <div>
                  <strong class="text-muted-foreground">Avg Rating:</strong>
                  <span class="ml-2 font-semibold tabular-nums">{feedbackData.averageRating.toFixed(1)} / 5</span>
                </div>
              {/if}
            </div>
          </div>
        </Panel>
      </div>

      <!-- Feedback -->
      {#if feedbackData && feedbackData.feedback && feedbackData.feedback.length > 0}
        <Panel title="Event Feedback">
          {#if loadingFeedback}
            <div class="flex items-center gap-2 justify-center py-8">
              <LoadingSpinner size="small" />
              <span class="text-muted-foreground">Loading feedback...</span>
            </div>
          {:else}
            <div class="space-y-6">
              <div class="text-center space-y-2">
                <div class="font-serif text-4xl font-bold tabular-nums text-primary">{feedbackData.averageRating.toFixed(1)}</div>
                <div class="flex justify-center gap-1">
                  {#each Array(5) as _, i}
                    <span class="text-2xl {i < Math.round(feedbackData.averageRating) ? 'text-warning' : 'text-muted-foreground'}">★</span>
                  {/each}
                </div>
                <div class="text-sm text-muted-foreground tabular-nums">{feedbackData.totalFeedback} response{feedbackData.totalFeedback > 1 ? 's' : ''}</div>
              </div>

              <div class="space-y-4">
                {#each feedbackData.feedback as feedback}
                  <div class="rounded-md border border-border bg-muted/50 p-4">
                    <div class="flex justify-between items-start mb-2">
                      <div class="flex items-center gap-3 flex-1">
                        <Avatar class="h-8 w-8">
                          {#if getUserAvatar(feedback.userId)}
                            <AvatarImage src={getUserAvatar(feedback.userId)} alt={getUserDisplayName(feedback.userId)} />
                          {/if}
                          <AvatarFallback>{getUserInitials(feedback.userId)}</AvatarFallback>
                        </Avatar>
                        <div class="flex-1">
                          <div class="font-medium text-sm">{getUserDisplayName(feedback.userId)}</div>
                          <div class="flex gap-1 mt-1">
                            {#each Array(5) as _, i}
                              <span class="text-sm {i < feedback.rating ? 'text-warning' : 'text-muted-foreground'}">★</span>
                            {/each}
                          </div>
                        </div>
                      </div>
                      <div class="flex items-center gap-2">
                        <span class="text-xs text-muted-foreground tabular-nums">
                          {new Date(feedback.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                        {#if canDeleteFeedback}
                          <Button
                            variant="ghost"
                            size="sm"
                            onclick={() => deleteFeedback(feedback.snowflakeID || feedback.id)}
                            disabled={deletingFeedbackId === (feedback.snowflakeID || feedback.id)}
                            class="h-8 w-8 p-0 text-destructive hover:text-destructive"
                          >
                            <Trash2 class="h-4 w-4" />
                          </Button>
                        {/if}
                      </div>
                    </div>
                    {#if feedback.comment}
                      <DiscordMentionText content={feedback.comment} {serverId} tag="p" class="text-sm mt-3" />
                    {/if}
                  </div>
                {/each}
              </div>
            </div>
          {/if}
        </Panel>
      {/if}

      <!-- Roles by VC Group with Attendance -->
      {#if roster.voiceTimelines && Object.keys(roster.voiceTimelines).length > 0}
        <div data-roster-tour="archiveDetailAttendance">
          <Panel title="Attendance Legend">
            <div class="flex flex-wrap gap-4">
              <div class="flex items-center gap-2">
                <div class="w-4 h-4 rounded border-2 border-success bg-success/20"></div>
                <span class="text-sm">Attended</span>
              </div>
              <div class="flex items-center gap-2">
                <div class="w-4 h-4 rounded border-2 border-danger bg-danger/20"></div>
                <span class="text-sm">No-show</span>
              </div>
              <div class="flex items-center gap-2">
                <div class="w-4 h-4 rounded border-2 border-warning bg-warning/20"></div>
                <span class="text-sm">Wrong channel</span>
              </div>
              <div class="flex items-center gap-2">
                <div class="w-4 h-4 rounded border-2 border-info bg-info/20"></div>
                <span class="text-sm">Not signed up</span>
              </div>
            </div>
          </Panel>
        </div>
      {/if}

      {#each getRolesByVcGroup(roster) as vcGroupData}
        {@const vcGroupMembers = getVcGroupMembersWithAttendance(roster, vcGroupData.vcGroup)}
        {@const roleGroups = organizeByRoleGroups(vcGroupMembers, vcGroupData.roles, roster)}
        <Panel title="VC Group: {vcGroupData.vcGroup}">
          <div class="space-y-4">
            {#each roleGroups as group}
              <div class="p-4 rounded-lg border-2" style="border-color: {group.color}; background: {group.color}10;">
                <div class="font-semibold mb-3" style="color: {group.color};">{group.roleName}</div>
                <div class="space-y-2">
                  {#each group.members as member}
                    {@const attendanceClass = 
                      group.roleName === 'Wrong Channel' ? 'wrong-role' :
                      group.roleName === 'Not Signed Up' ? 'crasher' :
                      member.wasSignedUpForThisVcGroup && member.attendedThisChannel ? 'attended' :
                      member.wasSignedUpForThisVcGroup && !member.attended ? 'no-show' :
                      'attended'}
                    {@const userName = getUserDisplayName(member.userId)}
                    {@const userRoles = vcGroupData.roles.filter((r: any) => r.memberIDs?.includes(member.userId)).map((r: any) => r.roleName)}
                    
                    <div class="flex items-center gap-2 p-2 rounded {attendanceClass === 'attended' ? 'bg-success/10 border border-success/30' : attendanceClass === 'no-show' ? 'bg-danger/10 border border-danger/30' : attendanceClass === 'wrong-role' ? 'bg-warning/10 border border-warning/30' : 'bg-info/10 border border-info/30'}">
                      <Avatar class="h-6 w-6">
                        {#if getUserAvatar(member.userId)}
                          <AvatarImage src={getUserAvatar(member.userId)} alt={userName} />
                        {/if}
                        <AvatarFallback class="text-xs">{getUserInitials(member.userId)}</AvatarFallback>
                      </Avatar>
                      <span class="flex-1 text-sm">{userName}</span>
                      {#each vcGroupData.roles as role}
                        {#if role.memberIDs?.includes(member.userId) && role.leaderID === member.userId}
                          <Badge variant="default" class="text-xs">Leader</Badge>
                        {/if}
                      {/each}
                      {#if attendanceClass === 'attended'}
                        <Badge variant="success" class="text-xs">✓ Attended</Badge>
                      {:else if attendanceClass === 'wrong-role'}
                        <Badge variant="warning" class="text-xs">! Wrong Channel</Badge>
                      {:else if attendanceClass === 'no-show'}
                        <Badge variant="danger" class="text-xs">✕ No-show</Badge>
                      {:else if attendanceClass === 'crasher'}
                        <Badge variant="info" class="text-xs">+ Not Signed Up</Badge>
                      {/if}
                    </div>
                  {/each}
                </div>
              </div>
            {/each}
          </div>
        </Panel>
      {/each}

      <!-- Voice Timeline -->
      {#if roster.voiceTimelines && Object.keys(roster.voiceTimelines).length > 0}
        <div data-roster-tour="archiveDetailVoice">
          <Panel title="Voice Timeline">
            {#each getVoiceTimelinesArray(roster) as timeline, index ((timeline as any)?.snowflakeID || index)}
              {@const channelEvents = getChannelTimelineEvents(timeline)}
              {@const sortedEvents = sortTimelineEventsByRole(channelEvents, roster)}
              {@const channelId = (timeline as any)?.snowflakeID}
              {@const userColorMap = getUserColorMap(roster, channelId)}
              {@const userRoleOrderMap = getUserRoleOrderMap(roster)}
              {#if channelEvents.length > 0}
                <div class="mb-6">
                  <VoiceTimelineNew 
                    events={sortedEvents}
                    channelName={(timeline as any)?.name || 'Unknown Channel'}
                    showStats={true}
                    showSave={false}
                    deleted={true}
                    userColorMap={userColorMap}
                    userRoleOrderMap={userRoleOrderMap}
                    timelineNotes={noteMarkers}
                  />
                </div>
              {:else}
                <div class="text-center text-muted-foreground py-8 italic">
                  No voice activity recorded for {(timeline as any)?.name || 'this channel'}
                </div>
              {/if}
            {/each}
          </Panel>
        </div>
      {/if}

      <!-- Timeline Notes -->
      <div class="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <Panel title="Timeline notes" bodyClass="space-y-3 p-4">
          {#if timelineNotesLoading}
            <div class="flex items-center gap-2 justify-center py-8">
              <LoadingSpinner size="small" />
              <span class="text-muted-foreground">Loading notes...</span>
            </div>
          {:else if manualNotes.length === 0}
            <p class="text-sm text-muted-foreground">No notes yet.</p>
          {:else}
            {#each manualNotes as note, i (note.snowflakeID ?? note.id ?? i)}
              <div class="rounded-md border border-border p-3">
                <div class="font-medium">{note.label ?? 'Note'}</div>
                {#if note.body}
                  <p class="mt-1 text-sm text-muted-foreground">{note.body}</p>
                {/if}
                <div class="mt-2 text-xs text-muted-foreground tabular-nums">
                  {Number(note.eventAt) > 0 ? new Date(Number(note.eventAt)).toLocaleString() : 'Unknown time'}
                </div>
              </div>
            {/each}
          {/if}
        </Panel>

        <Panel title="Add timeline note">
          <p class="mb-3 text-xs text-muted-foreground">Use a label like Griefed; set when it happened during the event.</p>
          <RosterTimelineNoteForm
            rosterId={roster.snowflakeID}
            rosterStartMs={rosterStartMs(roster)}
            gated={notesGated}
            onCreated={loadTimelineNotes}
          />
        </Panel>
      </div>
    </PageBody>
  {/if}
</Page>
