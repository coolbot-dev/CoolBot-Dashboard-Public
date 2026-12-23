<script lang="ts">
  import { liveGuildPermissionsStore } from '$lib/stores/liveGuildPermissionsStore';
  import RosterVoiceSession from '$lib/components/roster/RosterVoiceSession.svelte';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
  import GuildRenderedContent from '$lib/components/GuildRenderedContent.svelte';
  import EditHistory from '$lib/components/roster/EditHistory.svelte';
  import { rosterStore } from '$lib/stores/rosterStore';
  import {
    deleteRoster,
    getRosterBannedWords,
    getRosterFeedback,
    joinRosterRole,
    leaveRosterRole,
    switchRosterRole,
    transferRosterOwnership,
    updateRoster
  } from '$lib/client/rosterRealtime';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Callout, Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Badge } from '$lib/components/ui/badge';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Switch } from '$lib/components/ui/switch';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { ScrollArea } from '$lib/components/ui/scroll-area';
  import * as Dialog from '$lib/components/ui/dialog';
  import * as Popover from '$lib/components/ui/popover';
  import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import FieldTooltip from '$lib/components/FieldTooltip.svelte';
  import { RefreshCw, Copy, ExternalLink, Edit, Trash2, UserPlus, UserMinus, ArrowRightLeft, Users, Crown, UserCheck, UserX, BarChart3, Calendar, Settings, History as HistoryIcon, TrendingUp, Clock, MapPin, Tag, FileText } from 'lucide-svelte';
  import { Tabs, TabsContent, TabsList, TabsTrigger } from '$lib/components/ui/tabs';
  import Predictions from '$lib/components/roster/Predictions.svelte';
  import HangarScheduleFloatingButton from '$lib/components/roster/HangarScheduleFloatingButton.svelte';
  import RosterCollabIndicator from '$lib/components/roster/RosterCollabIndicator.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // State
  let deleting = $state(false);
  let linkCopied = $state(false);
  let pollingForLink = $state(false);
  let loadingRoster = $state(true);
  
  // Local roster state for reactivity
  let localRoster = $state<any>(null);

  // Delete/Archive modal state
  let showDeleteConfirm = $state(false);
  let deleteError = $state('');

  // Transfer modal state
  let showTransferModal = $state(false);
  let selectedNewOwnerId = $state('');
  let transferring = $state(false);
  let transferError = $state('');

  // Version conflict detection
  const DRAFT_LINK_POLL_INTERVAL_MS = 15000;

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const commsEnabled = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && live.guildId === serverId) {
      return live.permissions.voiceCoordinationEnabled === true;
    }
    return data.permissions?.voiceCoordinationEnabled === true;
  });
  const basePath = $derived(`/u/${serverId}/roster`);


  // Member management state (drag and drop)
  let managingMembers = $state(false);
  let memberManagementVCGroups: Array<{ id: string; name: string; order: number; roles: Record<string, any> }> = $state([]);
  let savingMemberChanges = $state(false);
  let draggedMemberId: string | null = $state(null);
  let draggedFromRole: { vcGroupIdx: number; roleId: string; subRoleId?: string } | null = $state(null);
  
  // Bulk selection state
  type SelectedMember = { memberId: string; vcGroupIdx: number; roleId: string; subRoleId?: string };
  let selectedMembers = $state<Set<string>>(new Set());
  let showBulkMoveDialog = $state(false);
  let bulkMoveTarget: { vcGroupIdx: number; roleId: string; subRoleId?: string } | null = $state(null);
  let showBulkStateDialog = $state(false);
  let bulkStateTarget: 'tentative' | 'confirmed' | null = $state(null);

  // Error handling
  let errorMsg = $state('');
  let showBanner = $state(false);
  let shake = $state(false);
  
  // Banned words state
  let bannedWords = $state<string[]>([]);
  let loadingBannedWords = $state(false);
  
  // Action state
  let processingAction = $state(false);
  
  // Feedback state
  let feedbackData = $state<any>(null);
  let loadingFeedback = $state(false);

  // Get available Discord roles and channels from server
  const serverRoles = $derived((data.server as any)?.roles || []);
  const textChannels = $derived((data.server as any)?.channels?.filter((c: any) => c.type === 0) || []);
  
  // Check if a role name contains any banned words (used for display)
  function containsBannedWord(roleName: string): string | null {
    if (!roleName) return null;
    const lowerRoleName = roleName.toLowerCase();
    for (const word of bannedWords) {
      if (lowerRoleName.includes(word.toLowerCase())) {
        return word;
      }
    }
    return null;
  }

  function seedRosterFromStore(rosterId: string) {
    const fromState = [
      ...($rosterStore.linkedRosters || []),
      ...($rosterStore.draftRosters || []),
      ...($rosterStore.templateRosters || []),
      ...($rosterStore.archivedRosters || [])
    ].find((r: any) => String(r?.snowflakeID || r?.id || r?.object_id) === String(rosterId));

    if (!fromState) return;

    localRoster = fromState;
    loadingRoster = false;
  }
  
  // Load roster on mount
  onMount(async () => {
    if (data.rosterId) {
      seedRosterFromStore(data.rosterId);
      await loadRosterData(false);
    }

    // Load banned words
    if (serverId) {
      loadingBannedWords = true;
      try {
        const result = await getRosterBannedWords(serverId, data.rosterId);
        bannedWords = result.bannedWords;
      } catch (e) {
        console.error('Error loading banned words:', e);
      } finally {
        loadingBannedWords = false;
      }
    }
  });

  // Reload roster when rosterId changes (navigation)
  let previousRosterId = $state(data.rosterId);
  $effect(() => {
    if (data.rosterId && data.rosterId !== previousRosterId) {
      previousRosterId = data.rosterId;
      loadRosterData(false);
    }
  });

  async function loadRosterData(forceNetwork = false) {
    const rosterId = data.rosterId;
    if (!rosterId) return;
    const hasLocalRoster = Boolean(localRoster);
    loadingRoster = !hasLocalRoster;
    try {
      const hasCreateOrManage = data.canCreateRoster === true || data.canManageRoster === true;
      let rosterData: any | null = null;

      if (forceNetwork) {
        rosterData = await rosterStore.refreshRosterInBackground(rosterId, hasCreateOrManage);
      } else {
        rosterData = await rosterStore.getRoster(rosterId, serverId);
      }

      if (rosterData) {
        localRoster = rosterData;
      }
    } catch (error) {
      console.error('Error loading roster:', error);
    } finally {
      loadingRoster = false;
    }
  }

  // Use roster from store when available so we react to WebSocket updates (e.g. sign-up in Discord).
  // Fall back to localRoster during initial load or when roster isn't in store yet.
  const rosterFromStore = $derived.by(() => {
    const state = $rosterStore;
    const id = data.rosterId;
    if (!id) return null;
    const all = [
      ...(state.linkedRosters || []),
      ...(state.draftRosters || []),
      ...(state.templateRosters || []),
      ...(state.archivedRosters || [])
    ];
    const found = all.find(
      (r: any) => String(r?.snowflakeID ?? r?.id ?? r?.object_id) === String(id)
    );
    return found ?? null;
  });
  let roster = $derived((rosterFromStore ?? localRoster) as any);
  // Keep media URLs in sync with whichever roster we're displaying
  const rosterMediaUrlsFromRoster = $derived.by(() => {
    const r = roster;
    if (!r) return [];
    const urls = r.mediaUrls;
    return Array.isArray(urls)
      ? urls.filter((u: any) => u && String(u).trim()).slice(0, 4)
      : r.mediaUrl || r.imageUrl
        ? [r.mediaUrl || r.imageUrl]
        : [];
  });
  // Helper function to normalize member arrays for comparison
  function normalizeMemberArrays(vcGroups: Array<{ id: string; name: string; order: number; roles: Record<string, any> }>): any {
    return vcGroups.map(vg => ({
      id: vg.id,
      roles: Object.fromEntries(
        Object.entries(vg.roles).map(([roleId, role]: [string, any]) => [
          roleId,
          {
            memberIDs: [...(role.memberIDs || [])].sort(),
            tentativeMemberIDs: [...(role.tentativeMemberIDs || [])].sort(),
            leaderID: role.leaderID,
            subRoles: role.subRoles ? Object.fromEntries(
              Object.entries(role.subRoles).map(([subRoleId, subRole]: [string, any]) => [
                subRoleId,
                {
                  memberIDs: [...(subRole.memberIDs || [])].sort(),
                  tentativeMemberIDs: [...(subRole.tentativeMemberIDs || [])].sort(),
                  leaderID: subRole.leaderID
                }
              ])
            ) : null
          }
        ])
      )
    }));
  }

  let hasMemberChanges = $derived.by(() => {
    if (!roster || !managingMembers) return false;
    // Compare current state with original roster
    const originalVCGroups = vcGroupsToArray(roster.vcGroups);
    const normalizedOriginal = normalizeMemberArrays(originalVCGroups);
    const normalizedCurrent = normalizeMemberArrays(memberManagementVCGroups);
    return JSON.stringify(normalizedCurrent) !== JSON.stringify(normalizedOriginal);
  });
  let canEdit = $derived(
    roster &&
    (
      data.canManageRoster === true ||
      (data.currentUserDiscordId && roster.ownerID === data.currentUserDiscordId)
    )
  );
  /** Normalize Discord snowflakes for comparisons (IDs may arrive as string vs number depending on JSON path). */
  function discordId(v: unknown): string {
    return v != null && String(v).trim() !== '' ? String(v).trim() : '';
  }
  function discordIdsEqual(a: unknown, b: unknown): boolean {
    const x = discordId(a);
    const y = discordId(b);
    return x !== '' && x === y;
  }
  let rosterManagers = $derived(data.rosterManagers || []);
  let availableManagers = $derived(
    rosterManagers.filter((m: any) => {
      const mid = discordId(m.object_id ?? m.id);
      const oid = discordId(roster?.ownerID);
      if (!mid) return false;
      if (!oid) return true;
      return mid !== oid;
    })
  );
  let selectedNewOwnerObject = $derived(
    availableManagers.find((m: any) => discordIdsEqual(m.object_id ?? m.id, selectedNewOwnerId)) || null
  );

  // Helper functions
  function toLocalInputValue(timestamp: number): string {
    const date = new Date(timestamp * 1000);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  // Convert UTC recurrence day/hour/minute to local day/hour/minute
  function getLocalRecurrenceTime(recurrence: { dayOfWeek: number; hour: number; minute: number }): { day: number; time: string } {
    const utcDay = recurrence.dayOfWeek || 0;
    const utcHour = recurrence.hour || 0;
    const utcMinute = recurrence.minute || 30;
    
    // Use a known reference: Jan 1, 2024 was a Monday (UTC day 1)
    const referenceDate = new Date(Date.UTC(2024, 0, 1));
    const referenceUTCDay = referenceDate.getUTCDay(); // 1 = Monday
    
    // Calculate offset to reach target UTC day
    let dayOffset = (utcDay - referenceUTCDay + 7) % 7;
    if (dayOffset === 0 && utcDay !== referenceUTCDay) {
      dayOffset = 7;
    }
    
    // Create date with target UTC day/hour/minute using Date.UTC
    const utcTimestamp = Date.UTC(2024, 0, 1 + dayOffset, utcHour, utcMinute, 0, 0);
    const localDate = new Date(utcTimestamp);
    
    return {
      day: localDate.getDay(),
      time: localDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    };
  }

  function formatDate(timestamp: number | null): string {
    if (!timestamp) return 'No date set';
    const date = new Date(timestamp * 1000);
    return date.toLocaleDateString('en-US', { 
      month: 'long', 
      day: 'numeric', 
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getOwnerAvatar() {
    if (roster?.owner?.avatar_url) {
      return roster.owner.avatar_url;
    }
    return null;
  }

  function getOwnerName() {
    return roster?.owner?.object_name || roster?.owner?.user_name || 'Unknown';
  }

  function getOwnerInitials() {
    const name = getOwnerName();
    const words = name.split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[words.length - 1][0]).toUpperCase();
    }
    return name[0]?.toUpperCase() || '?';
  }

  function getMemberName(memberId: string): string {
    const member = roster?.memberMap?.[memberId];
    return member?.object_name || member?.user_name || 'Unknown';
  }

  function getMemberAvatar(memberId: string): string | null {
    const member = roster?.memberMap?.[memberId];
    return member?.avatar_url || null;
  }

  function getMemberInitials(memberId: string): string {
    const name = getMemberName(memberId);
    const words = name.split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[words.length - 1][0]).toUpperCase();
    }
    return name[0]?.toUpperCase() || '?';
  }


  // Polling effect: refetch roster data every 15 seconds when waiting for draft to become linked
  $effect(() => {
    if (pollingForLink && roster?.draft) {
      const interval = setInterval(async () => {
        if (typeof document !== 'undefined' && document.hidden) {
          return;
        }

        try {
          const updatedRoster = await rosterStore.refreshRosterInBackground(
            roster.snowflakeID,
            Boolean(data.canManageRoster || data.canCreateRoster)
          );
          if (updatedRoster) {
            localRoster = updatedRoster;
            if (!updatedRoster.draft) {
              pollingForLink = false;
            }
          }
        } catch (e) {
          console.error('Polling error:', e);
        }
      }, DRAFT_LINK_POLL_INTERVAL_MS);

      return () => {
        clearInterval(interval);
      };
    }
  });

  // Load feedback for archived rosters if user can view
  async function loadFeedback() {
    if (!roster || !roster.archived || !canEdit) return;
    
    loadingFeedback = true;
    try {
      feedbackData = await getRosterFeedback(roster.snowflakeID);
    } catch (e) {
      console.error('Error loading feedback:', e);
    } finally {
      loadingFeedback = false;
    }
  }

  // Load feedback when roster loads or changes
  $effect(() => {
    if (roster?.archived && canEdit) {
      loadFeedback();
    }
  });

  // Helper function to generate IDs
  function generateId(): string {
    return crypto.randomUUID().replace(/-/g, '').substring(0, 16);
  }

  // Helper function to convert vcGroups Record to Array for editing
  function vcGroupsToArray(vcGroups: Record<string, any> | undefined): Array<{ id: string; name: string; order: number; roles: Record<string, any> }> {
    if (!vcGroups) return [];
    return Object.values(vcGroups)
      .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
      .map((vcGroup: any) => ({
        id: vcGroup.id,
        name: vcGroup.name,
        order: vcGroup.order || 0,
        roles: vcGroup.roles || {}
      }));
  }

  // Statistics calculation functions
  function calculateRosterStats(roster: any) {
    if (!roster) return null;
    
    let totalMembers = 0;
    let totalTentative = 0;
    let totalCapacity = 0;
    let totalRoles = 0;
    let fullRoles = 0;
    let emptyRoles = 0;
    const roleStats: Array<{ name: string; members: number; capacity: number; fillRate: number; isFull: boolean }> = [];
    
    if (roster.vcGroups) {
      Object.values(roster.vcGroups).forEach((vcGroup: any) => {
        if (vcGroup.roles) {
          Object.values(vcGroup.roles).forEach((role: any) => {
            if (role.id === 'none') return;
            
            const members = (role.memberIDs?.length || 0);
            const tentative = (role.tentativeMemberIDs?.length || 0);
            const capacity = role.maxMembers > 0 ? role.maxMembers : Infinity;
            const totalInRole = members + tentative;
            
            totalMembers += members;
            totalTentative += tentative;
            if (capacity !== Infinity) {
              totalCapacity += capacity;
            }
            totalRoles++;
            
            const fillRate = capacity !== Infinity ? (totalInRole / capacity) * 100 : 0;
            const isFull = capacity !== Infinity && totalInRole >= capacity;
            
            if (isFull) fullRoles++;
            if (totalInRole === 0) emptyRoles++;
            
            // Handle sub-roles
            if (role.subRoles) {
              Object.values(role.subRoles).forEach((subRole: any) => {
                const subMembers = (subRole.memberIDs?.length || 0);
                const subTentative = (subRole.tentativeMemberIDs?.length || 0);
                const subCapacity = subRole.maxMembers > 0 ? subRole.maxMembers : Infinity;
                const subTotal = subMembers + subTentative;
                
                totalMembers += subMembers;
                totalTentative += subTentative;
                if (subCapacity !== Infinity) {
                  totalCapacity += subCapacity;
                }
                totalRoles++;
                
                const subFillRate = subCapacity !== Infinity ? (subTotal / subCapacity) * 100 : 0;
                const subIsFull = subCapacity !== Infinity && subTotal >= subCapacity;
                
                if (subIsFull) fullRoles++;
                if (subTotal === 0) emptyRoles++;
                
                roleStats.push({
                  name: `${role.roleName} - ${subRole.roleName}`,
                  members: subMembers,
                  capacity: subCapacity === Infinity ? 0 : subCapacity,
                  fillRate: subFillRate,
                  isFull: subIsFull
                });
              });
            } else {
              roleStats.push({
                name: role.roleName,
                members,
                capacity: capacity === Infinity ? 0 : capacity,
                fillRate,
                isFull
              });
            }
          });
        }
      });
    }
    
    const overallFillRate = totalCapacity > 0 ? ((totalMembers + totalTentative) / totalCapacity) * 100 : 0;
    
    return {
      totalMembers,
      totalTentative,
      totalCapacity: totalCapacity === 0 ? Infinity : totalCapacity,
      totalRoles,
      fullRoles,
      emptyRoles,
      overallFillRate,
      roleStats: roleStats.sort((a, b) => b.fillRate - a.fillRate)
    };
  }

  // Helper function to convert vcGroups Array back to Record for API
  function vcGroupsArrayToRecord(vcGroupsArray: Array<{ id: string; name: string; order: number; roles: Record<string, any> }>): Record<string, any> {
    const result: Record<string, any> = {};
    const allSubRoleIds = new Set<string>();
    
    // First pass: collect all sub-role IDs to ensure they're not in top-level roles
    for (const vcGroup of vcGroupsArray) {
      for (const role of Object.values(vcGroup.roles)) {
        if (role?.subRoles) {
          for (const subRoleId of Object.keys(role.subRoles)) {
            allSubRoleIds.add(subRoleId);
          }
        }
      }
    }
    
    // Second pass: build the result, ensuring sub-roles are not in top-level roles
    for (const vcGroup of vcGroupsArray) {
      const cleanedRoles: Record<string, any> = {};
      
      for (const [roleId, role] of Object.entries(vcGroup.roles)) {
        // Skip if this is actually a sub-role that somehow ended up in top-level
        if (allSubRoleIds.has(roleId)) {
          console.warn(`Skipping sub-role ${roleId} that was incorrectly in top-level roles`);
          continue;
        }
        
        // Deep clone the role
        const clonedRole: any = {
          id: role.id,
          roleName: role.roleName,
          maxMembers: role.maxMembers,
          leaderID: role.leaderID,
          memberIDs: [...(role.memberIDs || [])],
          tentativeMemberIDs: [...(role.tentativeMemberIDs || [])],
          vcID: role.vcID,
          vcGroup: role.vcGroup,
          requiredRoleIds: [...(role.requiredRoleIds || [])],
          allowOverflow: role.allowOverflow || false,
          maxOverflowRoles: role.maxOverflowRoles || 0,
          requiredFirstSubRoleId: role.requiredFirstSubRoleId,
          baseRoleId: role.baseRoleId,
          subRoles: null
        };
        
        // Deep clone sub-roles if they exist
        if (role.subRoles && Object.keys(role.subRoles).length > 0) {
          clonedRole.subRoles = {};
          for (const [subRoleId, subRole] of Object.entries(role.subRoles)) {
            clonedRole.subRoles[subRoleId] = {
              id: subRole.id,
              roleName: subRole.roleName,
              maxMembers: subRole.maxMembers,
              leaderID: subRole.leaderID,
              memberIDs: [...(subRole.memberIDs || [])],
              tentativeMemberIDs: [...(subRole.tentativeMemberIDs || [])],
              vcID: subRole.vcID,
              vcGroup: subRole.vcGroup,
              requiredRoleIds: [...(subRole.requiredRoleIds || [])],
              subRoles: null, // Sub-roles cannot have sub-roles (max depth 2)
              allowOverflow: false,
              maxOverflowRoles: 0,
              requiredFirstSubRoleId: null,
              baseRoleId: subRole.baseRoleId
            };
          }
        }
        
        cleanedRoles[roleId] = clonedRole;
      }
      
      result[vcGroup.id] = {
        id: vcGroup.id,
        name: vcGroup.name,
        order: vcGroup.order,
        roles: cleanedRoles
      };
    }
    
    return result;
  }


  // Member management functions
  function startManagingMembers() {
    if (!roster) return;
    managingMembers = true;
    // Create a deep copy of vcGroups for editing
    memberManagementVCGroups = vcGroupsToArray(roster.vcGroups);
  }

  function cancelManagingMembers() {
    managingMembers = false;
    memberManagementVCGroups = [];
    draggedMemberId = null;
    draggedFromRole = null;
    selectedMembers = new Set();
    showBulkMoveDialog = false;
    bulkMoveTarget = null;
    showBulkStateDialog = false;
    bulkStateTarget = null;
  }
  
  // Bulk selection functions
  function toggleMemberSelection(memberId: string) {
    if (selectedMembers.has(memberId)) {
      selectedMembers.delete(memberId);
    } else {
      selectedMembers.add(memberId);
    }
    selectedMembers = new Set(selectedMembers); // Trigger reactivity
  }
  
  function selectAllMembers() {
    const allMemberIds = new Set<string>();
    memberManagementVCGroups.forEach((vcGroup, vgIdx) => {
      Object.entries(vcGroup.roles).forEach(([roleId, role]: [string, any]) => {
        // Add regular role members
        if (role.memberIDs) {
          role.memberIDs.forEach((id: string) => allMemberIds.add(id));
        }
        if (role.tentativeMemberIDs) {
          role.tentativeMemberIDs.forEach((id: string) => allMemberIds.add(id));
        }
        // Add sub-role members
        if (role.subRoles) {
          Object.values(role.subRoles).forEach((subRole: any) => {
            if (subRole.memberIDs) {
              subRole.memberIDs.forEach((id: string) => allMemberIds.add(id));
            }
            if (subRole.tentativeMemberIDs) {
              subRole.tentativeMemberIDs.forEach((id: string) => allMemberIds.add(id));
            }
          });
        }
      });
    });
    selectedMembers = allMemberIds;
  }
  
  function deselectAllMembers() {
    selectedMembers = new Set();
  }
  
  function getSelectedMemberLocations(): SelectedMember[] {
    const locations: SelectedMember[] = [];
    memberManagementVCGroups.forEach((vcGroup, vgIdx) => {
      Object.entries(vcGroup.roles).forEach(([roleId, role]: [string, any]) => {
        // Check regular role members
        if (role.memberIDs) {
          role.memberIDs.forEach((memberId: string) => {
            if (selectedMembers.has(memberId)) {
              locations.push({ memberId, vcGroupIdx: vgIdx, roleId });
            }
          });
        }
        if (role.tentativeMemberIDs) {
          role.tentativeMemberIDs.forEach((memberId: string) => {
            if (selectedMembers.has(memberId)) {
              locations.push({ memberId, vcGroupIdx: vgIdx, roleId });
            }
          });
        }
        // Check sub-role members
        if (role.subRoles) {
          Object.entries(role.subRoles).forEach(([subRoleId, subRole]: [string, any]) => {
            if (subRole.memberIDs) {
              subRole.memberIDs.forEach((memberId: string) => {
                if (selectedMembers.has(memberId)) {
                  locations.push({ memberId, vcGroupIdx: vgIdx, roleId, subRoleId });
                }
              });
            }
            if (subRole.tentativeMemberIDs) {
              subRole.tentativeMemberIDs.forEach((memberId: string) => {
                if (selectedMembers.has(memberId)) {
                  locations.push({ memberId, vcGroupIdx: vgIdx, roleId, subRoleId });
                }
              });
            }
          });
        }
      });
    });
    return locations;
  }
  
  function openBulkMoveDialog() {
    if (selectedMembers.size === 0) return;
    showBulkMoveDialog = true;
    bulkMoveTarget = null;
  }
  
  function performBulkMove() {
    if (!bulkMoveTarget || selectedMembers.size === 0) return;
    
    const selectedLocations = getSelectedMemberLocations();
    if (selectedLocations.length === 0) return;
    
    // Filter out members already in target location
    const movesToProcess = selectedLocations.filter(({ vcGroupIdx, roleId, subRoleId }) => {
      return !(vcGroupIdx === bulkMoveTarget!.vcGroupIdx && 
                roleId === bulkMoveTarget!.roleId && 
                subRoleId === bulkMoveTarget!.subRoleId);
    });
    
    if (movesToProcess.length === 0) {
      selectedMembers = new Set();
      showBulkMoveDialog = false;
      bulkMoveTarget = null;
      return;
    }
    
    // Collect all affected VC group indices
    const affectedVGIndices = new Set<number>();
    movesToProcess.forEach(({ vcGroupIdx }) => {
      affectedVGIndices.add(vcGroupIdx);
      affectedVGIndices.add(bulkMoveTarget!.vcGroupIdx);
    });
    
    // Process all moves in a single pass
    memberManagementVCGroups = memberManagementVCGroups.map((vg, vgIdx) => {
      if (!affectedVGIndices.has(vgIdx)) {
        return { ...vg };
      }
      
      const updatedRoles: Record<string, any> = {};
      
      Object.entries(vg.roles).forEach(([roleId, role]: [string, any]) => {
        // Find all moves affecting this role
        const sourceMoves = movesToProcess.filter(
          m => m.vcGroupIdx === vgIdx && m.roleId === roleId
        );
        const isTargetRole = vgIdx === bulkMoveTarget!.vcGroupIdx && roleId === bulkMoveTarget!.roleId;
        
        if (sourceMoves.length === 0 && !isTargetRole) {
          updatedRoles[roleId] = { ...role };
          return;
        }
        
        let updatedMemberIDs = [...(role.memberIDs || [])];
        let updatedTentativeMemberIDs = [...(role.tentativeMemberIDs || [])];
        let updatedSubRoles: Record<string, any> | null = null;
        
        if (role.subRoles) {
          updatedSubRoles = {};
          Object.entries(role.subRoles).forEach(([subRoleId, subRole]: [string, any]) => {
            const sourceSubMoves = sourceMoves.filter(m => m.subRoleId === subRoleId);
            const isTargetSubRole = isTargetRole && subRoleId === bulkMoveTarget!.subRoleId;
            
            let subMemberIDs = [...(subRole.memberIDs || [])];
            let subTentativeMemberIDs = [...(subRole.tentativeMemberIDs || [])];
            
            // Remove all source moves from this sub-role
            sourceSubMoves.forEach(({ memberId }) => {
              const isTentative = subTentativeMemberIDs.includes(memberId);
              if (isTentative) {
                subTentativeMemberIDs = subTentativeMemberIDs.filter(id => id !== memberId);
              } else {
                subMemberIDs = subMemberIDs.filter(id => id !== memberId);
              }
            });
            
            // Add all moves targeting this sub-role
            if (isTargetSubRole) {
              const targetMoves = movesToProcess.filter(
                m => !(m.vcGroupIdx === vgIdx && m.roleId === roleId && m.subRoleId === subRoleId)
              );
              targetMoves.forEach(({ memberId, vcGroupIdx: sourceVGIdx, roleId: sourceRoleId, subRoleId: sourceSubRoleId }) => {
                // Determine if tentative from source
                const sourceVCGroup = memberManagementVCGroups[sourceVGIdx];
                const sourceRole = sourceVCGroup?.roles[sourceRoleId];
                let isTentative = false;
                if (sourceSubRoleId && sourceRole?.subRoles) {
                  const sourceSubRole = sourceRole.subRoles[sourceSubRoleId];
                  isTentative = sourceSubRole?.tentativeMemberIDs?.includes(memberId) || false;
                } else {
                  isTentative = sourceRole?.tentativeMemberIDs?.includes(memberId) || false;
                }
                
                if (isTentative) {
                  subTentativeMemberIDs = [...subTentativeMemberIDs, memberId];
                } else {
                  subMemberIDs = [...subMemberIDs, memberId];
                }
              });
            }
            
            updatedSubRoles[subRoleId] = {
              ...subRole,
              memberIDs: subMemberIDs,
              tentativeMemberIDs: subTentativeMemberIDs
            };
          });
        } else {
          // Remove all source moves from this role
          const topLevelSourceMoves = sourceMoves.filter(m => !m.subRoleId);
          topLevelSourceMoves.forEach(({ memberId }) => {
            const isTentative = updatedTentativeMemberIDs.includes(memberId);
            if (isTentative) {
              updatedTentativeMemberIDs = updatedTentativeMemberIDs.filter(id => id !== memberId);
            } else {
              updatedMemberIDs = updatedMemberIDs.filter(id => id !== memberId);
            }
          });
          
          // Add all moves targeting this role
          if (isTargetRole && !bulkMoveTarget!.subRoleId) {
            const targetMoves = movesToProcess.filter(
              m => !(m.vcGroupIdx === vgIdx && m.roleId === roleId)
            );
            targetMoves.forEach(({ memberId, vcGroupIdx: sourceVGIdx, roleId: sourceRoleId, subRoleId: sourceSubRoleId }) => {
              // Determine if tentative from source
              const sourceVCGroup = memberManagementVCGroups[sourceVGIdx];
              const sourceRole = sourceVCGroup?.roles[sourceRoleId];
              let isTentative = false;
              if (sourceSubRoleId && sourceRole?.subRoles) {
                const sourceSubRole = sourceRole.subRoles[sourceSubRoleId];
                isTentative = sourceSubRole?.tentativeMemberIDs?.includes(memberId) || false;
              } else {
                isTentative = sourceRole?.tentativeMemberIDs?.includes(memberId) || false;
              }
              
              if (isTentative) {
                updatedTentativeMemberIDs = [...updatedTentativeMemberIDs, memberId];
              } else {
                updatedMemberIDs = [...updatedMemberIDs, memberId];
              }
            });
          }
        }
        
        updatedRoles[roleId] = {
          ...role,
          memberIDs: updatedMemberIDs,
          tentativeMemberIDs: updatedTentativeMemberIDs,
          subRoles: updatedSubRoles
        };
      });
      
      return {
        ...vg,
        roles: updatedRoles
      };
    });
    
    // Clear selection and close dialog
    selectedMembers = new Set();
    showBulkMoveDialog = false;
    bulkMoveTarget = null;
  }
  
  function openBulkStateDialog() {
    if (selectedMembers.size === 0) return;
    showBulkStateDialog = true;
    bulkStateTarget = null;
  }
  
  function performBulkStateChange() {
    if (!bulkStateTarget || selectedMembers.size === 0) return;
    
    const selectedLocations = getSelectedMemberLocations();
    if (selectedLocations.length === 0) return;
    
    // Collect all affected VC group indices
    const affectedVGIndices = new Set<number>();
    selectedLocations.forEach(({ vcGroupIdx }) => {
      affectedVGIndices.add(vcGroupIdx);
    });
    
    // Process all state changes in a single pass
    memberManagementVCGroups = memberManagementVCGroups.map((vg, vgIdx) => {
      if (!affectedVGIndices.has(vgIdx)) {
        return { ...vg };
      }
      
      const updatedRoles: Record<string, any> = {};
      
      Object.entries(vg.roles).forEach(([roleId, role]: [string, any]) => {
        // Find all selected members in this role
        const roleSelections = selectedLocations.filter(
          m => m.vcGroupIdx === vgIdx && m.roleId === roleId
        );
        
        if (roleSelections.length === 0) {
          updatedRoles[roleId] = { ...role };
          return;
        }
        
        let updatedMemberIDs = [...(role.memberIDs || [])];
        let updatedTentativeMemberIDs = [...(role.tentativeMemberIDs || [])];
        let updatedSubRoles: Record<string, any> | null = null;
        
        if (role.subRoles) {
          updatedSubRoles = {};
          Object.entries(role.subRoles).forEach(([subRoleId, subRole]: [string, any]) => {
            const subRoleSelections = roleSelections.filter(m => m.subRoleId === subRoleId);
            
            let subMemberIDs = [...(subRole.memberIDs || [])];
            let subTentativeMemberIDs = [...(subRole.tentativeMemberIDs || [])];
            
            if (subRoleSelections.length > 0) {
              subRoleSelections.forEach(({ memberId }) => {
                const isCurrentlyTentative = subTentativeMemberIDs.includes(memberId);
                const isCurrentlyConfirmed = subMemberIDs.includes(memberId);
                
                if (bulkStateTarget === 'tentative') {
                  // Move to tentative
                  if (isCurrentlyConfirmed) {
                    subMemberIDs = subMemberIDs.filter(id => id !== memberId);
                    subTentativeMemberIDs = [...subTentativeMemberIDs, memberId];
                  } else if (!isCurrentlyTentative) {
                    // Not in either list, add to tentative
                    subTentativeMemberIDs = [...subTentativeMemberIDs, memberId];
                  }
                } else {
                  // Move to confirmed
                  if (isCurrentlyTentative) {
                    subTentativeMemberIDs = subTentativeMemberIDs.filter(id => id !== memberId);
                    subMemberIDs = [...subMemberIDs, memberId];
                  } else if (!isCurrentlyConfirmed) {
                    // Not in either list, add to confirmed
                    subMemberIDs = [...subMemberIDs, memberId];
                  }
                }
              });
            }
            
            updatedSubRoles[subRoleId] = {
              ...subRole,
              memberIDs: subMemberIDs,
              tentativeMemberIDs: subTentativeMemberIDs
            };
          });
        } else {
          // Process top-level role members
          const topLevelSelections = roleSelections.filter(m => !m.subRoleId);
          if (topLevelSelections.length > 0) {
            topLevelSelections.forEach(({ memberId }) => {
              const isCurrentlyTentative = updatedTentativeMemberIDs.includes(memberId);
              const isCurrentlyConfirmed = updatedMemberIDs.includes(memberId);
              
              if (bulkStateTarget === 'tentative') {
                // Move to tentative
                if (isCurrentlyConfirmed) {
                  updatedMemberIDs = updatedMemberIDs.filter(id => id !== memberId);
                  updatedTentativeMemberIDs = [...updatedTentativeMemberIDs, memberId];
                } else if (!isCurrentlyTentative) {
                  // Not in either list, add to tentative
                  updatedTentativeMemberIDs = [...updatedTentativeMemberIDs, memberId];
                }
              } else {
                // Move to confirmed
                if (isCurrentlyTentative) {
                  updatedTentativeMemberIDs = updatedTentativeMemberIDs.filter(id => id !== memberId);
                  updatedMemberIDs = [...updatedMemberIDs, memberId];
                } else if (!isCurrentlyConfirmed) {
                  // Not in either list, add to confirmed
                  updatedMemberIDs = [...updatedMemberIDs, memberId];
                }
              }
            });
          }
        }
        
        updatedRoles[roleId] = {
          ...role,
          memberIDs: updatedMemberIDs,
          tentativeMemberIDs: updatedTentativeMemberIDs,
          subRoles: updatedSubRoles
        };
      });
      
      return {
        ...vg,
        roles: updatedRoles
      };
    });
    
    // Clear selection and close dialog
    selectedMembers = new Set();
    showBulkStateDialog = false;
    bulkStateTarget = null;
  }
  
  function removeAllSelectedMembers() {
    if (selectedMembers.size === 0) return;
    
    const selectedLocations = getSelectedMemberLocations();
    if (selectedLocations.length === 0) return;
    
    // Collect all affected VC group indices
    const affectedVGIndices = new Set<number>();
    selectedLocations.forEach(({ vcGroupIdx }) => {
      affectedVGIndices.add(vcGroupIdx);
    });
    
    // Process all removals in a single pass
    memberManagementVCGroups = memberManagementVCGroups.map((vg, vgIdx) => {
      if (!affectedVGIndices.has(vgIdx)) {
        return { ...vg };
      }
      
      const updatedRoles: Record<string, any> = {};
      
      Object.entries(vg.roles).forEach(([roleId, role]: [string, any]) => {
        // Find all selected members in this role
        const roleSelections = selectedLocations.filter(
          m => m.vcGroupIdx === vgIdx && m.roleId === roleId
        );
        
        if (roleSelections.length === 0) {
          updatedRoles[roleId] = { ...role };
          return;
        }
        
        let updatedMemberIDs = [...(role.memberIDs || [])];
        let updatedTentativeMemberIDs = [...(role.tentativeMemberIDs || [])];
        let updatedLeaderID = role.leaderID;
        let updatedSubRoles: Record<string, any> | null = null;
        
        if (role.subRoles) {
          updatedSubRoles = {};
          Object.entries(role.subRoles).forEach(([subRoleId, subRole]: [string, any]) => {
            const subRoleSelections = roleSelections.filter(m => m.subRoleId === subRoleId);
            
            let subMemberIDs = [...(subRole.memberIDs || [])];
            let subTentativeMemberIDs = [...(subRole.tentativeMemberIDs || [])];
            let subLeaderID = subRole.leaderID;
            
            if (subRoleSelections.length > 0) {
              subRoleSelections.forEach(({ memberId }) => {
                subMemberIDs = subMemberIDs.filter(id => id !== memberId);
                subTentativeMemberIDs = subTentativeMemberIDs.filter(id => id !== memberId);
                if (subLeaderID === memberId) {
                  subLeaderID = null;
                }
              });
            }
            
            updatedSubRoles[subRoleId] = {
              ...subRole,
              memberIDs: subMemberIDs,
              tentativeMemberIDs: subTentativeMemberIDs,
              leaderID: subLeaderID
            };
          });
        } else {
          // Process top-level role members
          const topLevelSelections = roleSelections.filter(m => !m.subRoleId);
          if (topLevelSelections.length > 0) {
            topLevelSelections.forEach(({ memberId }) => {
              updatedMemberIDs = updatedMemberIDs.filter(id => id !== memberId);
              updatedTentativeMemberIDs = updatedTentativeMemberIDs.filter(id => id !== memberId);
              if (updatedLeaderID === memberId) {
                updatedLeaderID = null;
              }
            });
          }
        }
        
        updatedRoles[roleId] = {
          ...role,
          memberIDs: updatedMemberIDs,
          tentativeMemberIDs: updatedTentativeMemberIDs,
          leaderID: updatedLeaderID,
          subRoles: updatedSubRoles
        };
      });
      
      return {
        ...vg,
        roles: updatedRoles
      };
    });
    
    // Clear selection
    selectedMembers = new Set();
  }

  function handleMemberDragStart(e: DragEvent, memberId: string, vcGroupIdx: number, roleId: string, subRoleId?: string) {
    if (!managingMembers) return;
    draggedMemberId = memberId;
    draggedFromRole = { vcGroupIdx, roleId, subRoleId };
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', memberId);
      // Don't stop propagation - let parent drop zones receive events
      // Create a custom drag image for better visual feedback
      const target = e.target as HTMLElement;
      if (target) {
        const memberElement = target.closest('[draggable="true"]') as HTMLElement;
        if (memberElement) {
          // Clone the element for drag image
          const dragImage = memberElement.cloneNode(true) as HTMLElement;
          dragImage.style.position = 'absolute';
          dragImage.style.top = '-1000px';
          dragImage.style.opacity = '0.8';
          document.body.appendChild(dragImage);
          e.dataTransfer.setDragImage(dragImage, e.offsetX, e.offsetY);
          setTimeout(() => document.body.removeChild(dragImage), 0);
          
          memberElement.classList.add('opacity-50', 'cursor-grabbing');
        }
      }
    }
  }

  function handleMemberDragOver(e: DragEvent) {
    if (!managingMembers) return;
    // CRITICAL: Always prevent default to allow drop
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    // Add visual feedback to drop zone
    const target = e.currentTarget as HTMLElement;
    if (target && draggedMemberId) {
      target.classList.add('bg-accent/50', 'border-primary/50', 'border-2', 'drag-over');
    }
  }

  // Wrapper functions to ensure proper event handling
  // These must ALWAYS call preventDefault to allow drops
  function createDragOverHandler() {
    return (e: DragEvent) => {
      // CRITICAL: preventDefault is required for drops to work
      e.preventDefault();
      e.stopPropagation();
      handleMemberDragOver(e);
    };
  }

  function createDropHandler(vcGroupIdx: number, roleId: string, subRoleId?: string) {
    return (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (vcGroupIdx >= 0) {
        handleMemberDrop(e, vcGroupIdx, roleId, subRoleId);
      }
    };
  }

  function handleMemberDragLeave(e: DragEvent) {
    const target = e.currentTarget as HTMLElement;
    if (target) {
      target.classList.remove('bg-accent/50', 'border-primary/50', 'border-2', 'drag-over');
    }
  }

  function handleMemberDragEnd(e: DragEvent) {
    // Reset opacity and cursor
    const target = e.target as HTMLElement;
    if (target) {
      const memberElement = target.closest('[draggable="true"]') as HTMLElement;
      if (memberElement) {
        memberElement.classList.remove('opacity-50', 'cursor-grabbing');
      }
    }
    // Remove visual feedback from all drop zones
    document.querySelectorAll('.drag-over').forEach(el => {
      el.classList.remove('bg-accent/50', 'border-primary/50', 'drag-over');
    });
  }

  function handleMemberDrop(e: DragEvent, targetVCGroupIdx: number, targetRoleId: string, targetSubRoleId?: string) {
    if (!managingMembers || !draggedMemberId || !draggedFromRole) return;
    e.preventDefault();
    e.stopPropagation();
    
    // Remove visual feedback
    const target = e.currentTarget as HTMLElement;
    if (target) {
      target.classList.remove('bg-accent/50', 'border-primary/50', 'border-2', 'drag-over');
    }

    const sourceVCGroup = memberManagementVCGroups[draggedFromRole.vcGroupIdx];
    const targetVCGroup = memberManagementVCGroups[targetVCGroupIdx];
    if (!sourceVCGroup || !targetVCGroup) return;

    const sourceRole = sourceVCGroup.roles[draggedFromRole.roleId];
    const targetRole = targetVCGroup.roles[targetRoleId];
    if (!sourceRole || !targetRole) return;

    // Don't allow dropping on the same role/sub-role
    if (draggedFromRole.vcGroupIdx === targetVCGroupIdx && 
        draggedFromRole.roleId === targetRoleId && 
        draggedFromRole.subRoleId === targetSubRoleId) {
      draggedMemberId = null;
      draggedFromRole = null;
      return;
    }

    // Store draggedFromRole values before we null them out
    const sourceVCGroupIdx = draggedFromRole.vcGroupIdx;
    const sourceRoleId = draggedFromRole.roleId;
    const sourceSubRoleId = draggedFromRole.subRoleId;

    // Create completely new state structure without mutating the original
    // This ensures Svelte's reactivity detects the changes
    
    memberManagementVCGroups = memberManagementVCGroups.map((vg, vgIdx) => {
      // Only modify the affected VC groups, but always create new references for reactivity
      if (vgIdx !== sourceVCGroupIdx && vgIdx !== targetVCGroupIdx) {
        // Still create new references even for unchanged groups to ensure reactivity
        return {
          ...vg,
          roles: Object.fromEntries(
            Object.entries(vg.roles).map(([roleId, role]: [string, any]) => [
              roleId,
              {
                ...role,
                memberIDs: [...(role.memberIDs || [])],
                tentativeMemberIDs: [...(role.tentativeMemberIDs || [])],
                subRoles: role.subRoles ? Object.fromEntries(
                  Object.entries(role.subRoles).map(([subRoleId, subRole]: [string, any]) => [
                    subRoleId,
                    {
                      ...subRole,
                      memberIDs: [...(subRole.memberIDs || [])],
                      tentativeMemberIDs: [...(subRole.tentativeMemberIDs || [])]
                    }
                  ])
                ) : null
              }
            ])
          )
        };
      }

      return {
        ...vg,
        roles: Object.fromEntries(
          Object.entries(vg.roles).map(([roleId, role]: [string, any]) => {
            const isSourceRole = vgIdx === sourceVCGroupIdx && roleId === sourceRoleId;
            const isTargetRole = vgIdx === targetVCGroupIdx && roleId === targetRoleId;
            
            if (!isSourceRole && !isTargetRole) {
              // Role not affected, return as-is but create new references
              return [
                roleId,
                {
                  ...role,
                  memberIDs: [...(role.memberIDs || [])],
                  tentativeMemberIDs: [...(role.tentativeMemberIDs || [])],
                  subRoles: role.subRoles ? Object.fromEntries(
                    Object.entries(role.subRoles).map(([subRoleId, subRole]: [string, any]) => [
                      subRoleId,
                      {
                        ...subRole,
                        memberIDs: [...(subRole.memberIDs || [])],
                        tentativeMemberIDs: [...(subRole.tentativeMemberIDs || [])]
                      }
                    ])
                  ) : null
                }
              ];
            }

            // Handle source role (remove member)
            if (isSourceRole) {
              if (sourceSubRoleId && role.subRoles) {
                const sourceSubRole = role.subRoles[sourceSubRoleId];
                if (sourceSubRole) {
                  return [
                    roleId,
                    {
                      ...role,
                      memberIDs: [...(role.memberIDs || [])],
                      tentativeMemberIDs: [...(role.tentativeMemberIDs || [])],
                      subRoles: Object.fromEntries(
                        Object.entries(role.subRoles).map(([subRoleId, subRole]: [string, any]) => {
                          if (subRoleId === sourceSubRoleId) {
                            return [
                              subRoleId,
                              {
                                ...subRole,
                                memberIDs: (subRole.memberIDs || []).filter((id: string) => id !== draggedMemberId),
                                tentativeMemberIDs: (subRole.tentativeMemberIDs || []).filter((id: string) => id !== draggedMemberId),
                                leaderID: subRole.leaderID === draggedMemberId ? null : subRole.leaderID
                              }
                            ];
                          }
                          return [
                            subRoleId,
                            {
                              ...subRole,
                              memberIDs: [...(subRole.memberIDs || [])],
                              tentativeMemberIDs: [...(subRole.tentativeMemberIDs || [])]
                            }
                          ];
                        })
                      )
                    }
                  ];
                }
              }
              
              // Remove from main role
              return [
                roleId,
                {
                  ...role,
                  memberIDs: (role.memberIDs || []).filter((id: string) => id !== draggedMemberId),
                  tentativeMemberIDs: (role.tentativeMemberIDs || []).filter((id: string) => id !== draggedMemberId),
                  leaderID: role.leaderID === draggedMemberId ? null : role.leaderID,
                  subRoles: role.subRoles ? Object.fromEntries(
                    Object.entries(role.subRoles).map(([subRoleId, subRole]: [string, any]) => [
                      subRoleId,
                      {
                        ...subRole,
                        memberIDs: [...(subRole.memberIDs || [])],
                        tentativeMemberIDs: [...(subRole.tentativeMemberIDs || [])]
                      }
                    ])
                  ) : null
                }
              ];
            }

            // Handle target role (add member)
            if (isTargetRole) {
              if (targetSubRoleId && role.subRoles) {
                const targetSubRole = role.subRoles[targetSubRoleId];
                if (targetSubRole) {
                  return [
                    roleId,
                    {
                      ...role,
                      memberIDs: [...(role.memberIDs || [])],
                      tentativeMemberIDs: [...(role.tentativeMemberIDs || [])],
                      subRoles: Object.fromEntries(
                        Object.entries(role.subRoles).map(([subRoleId, subRole]: [string, any]) => {
                          if (subRoleId === targetSubRoleId) {
                            const newMemberIDs = subRole.memberIDs.includes(draggedMemberId) 
                              ? [...subRole.memberIDs] 
                              : [...subRole.memberIDs, draggedMemberId];
                            return [
                              subRoleId,
                              {
                                ...subRole,
                                memberIDs: newMemberIDs,
                                tentativeMemberIDs: (subRole.tentativeMemberIDs || []).filter((id: string) => id !== draggedMemberId)
                              }
                            ];
                          }
                          return [
                            subRoleId,
                            {
                              ...subRole,
                              memberIDs: [...(subRole.memberIDs || [])],
                              tentativeMemberIDs: [...(subRole.tentativeMemberIDs || [])]
                            }
                          ];
                        })
                      )
                    }
                  ];
                }
              }
              
              // Add to main role
              const newMemberIDs = role.memberIDs.includes(draggedMemberId)
                ? [...role.memberIDs]
                : [...role.memberIDs, draggedMemberId];
              return [
                roleId,
                {
                  ...role,
                  memberIDs: newMemberIDs,
                  tentativeMemberIDs: (role.tentativeMemberIDs || []).filter((id: string) => id !== draggedMemberId),
                  subRoles: role.subRoles ? Object.fromEntries(
                    Object.entries(role.subRoles).map(([subRoleId, subRole]: [string, any]) => [
                      subRoleId,
                      {
                        ...subRole,
                        memberIDs: [...(subRole.memberIDs || [])],
                        tentativeMemberIDs: [...(subRole.tentativeMemberIDs || [])]
                      }
                    ])
                  ) : null
                }
              ];
            }

            return [roleId, role];
          })
        )
      };
    });
    
    draggedMemberId = null;
    draggedFromRole = null;
  }

  async function saveMemberChanges() {
    if (!roster || !hasMemberChanges) return;
    
    savingMemberChanges = true;
    try {
      // Convert memberManagementVCGroups back to Record format
      const vcGroupsRecord = vcGroupsArrayToRecord(memberManagementVCGroups);
      
      // Build updated roster with member changes only
      const updatedRoster = {
        ...roster,
        vcGroups: vcGroupsRecord
      };

      // Preserve immutable fields
      updatedRoster.snowflakeID = roster.snowflakeID;
      updatedRoster.guildID = roster.guildID;
      updatedRoster.ownerID = roster.ownerID;
      updatedRoster.createdAt = roster.createdAt || Math.floor(Date.now() / 1000);
      updatedRoster.lastUpdated = roster.lastUpdated || 0;

      await updateRoster(roster.snowflakeID, updatedRoster, { applyMembershipChanges: true });
      
      // Reload roster data
      await loadRosterData();
      managingMembers = false;
      memberManagementVCGroups = [];
    } catch (error) {
      console.error('Error saving member changes:', error);
      errorMsg = 'Failed to save member changes';
    } finally {
      savingMemberChanges = false;
    }
  }

  // Toggle tentative status for a member
  async function toggleMemberTentative(vcGroupIdx: number, roleId: string, memberId: string, isSubRole: boolean = false, subRoleId?: string) {
    if (managingMembers) {
      // Update memberManagementVCGroups - create new object references for reactivity
      const vcGroup = memberManagementVCGroups[vcGroupIdx];
      if (!vcGroup) return;
      const role = vcGroup.roles[roleId];
      if (!role) return;
      
      let updatedRole = { ...role };
      
      if (isSubRole && subRoleId && role.subRoles) {
        const subRole = role.subRoles[subRoleId];
        if (!subRole) return;
        
        const memberIDs = subRole.memberIDs || [];
        const tentativeMemberIDs = subRole.tentativeMemberIDs || [];
        
        let updatedSubRole = { ...subRole };
        
        if (memberIDs.includes(memberId)) {
          // Move from confirmed to tentative
          updatedSubRole.memberIDs = memberIDs.filter(id => id !== memberId);
          updatedSubRole.tentativeMemberIDs = [...tentativeMemberIDs, memberId];
        } else if (tentativeMemberIDs.includes(memberId)) {
          // Move from tentative to confirmed
          updatedSubRole.tentativeMemberIDs = tentativeMemberIDs.filter(id => id !== memberId);
          updatedSubRole.memberIDs = [...memberIDs, memberId];
        }
        
        updatedRole = {
          ...role,
          subRoles: {
            ...role.subRoles,
            [subRoleId]: updatedSubRole
          }
        };
      } else {
        const memberIDs = role.memberIDs || [];
        const tentativeMemberIDs = role.tentativeMemberIDs || [];
        
        if (memberIDs.includes(memberId)) {
          // Move from confirmed to tentative
          updatedRole.memberIDs = memberIDs.filter(id => id !== memberId);
          updatedRole.tentativeMemberIDs = [...tentativeMemberIDs, memberId];
        } else if (tentativeMemberIDs.includes(memberId)) {
          // Move from tentative to confirmed
          updatedRole.tentativeMemberIDs = tentativeMemberIDs.filter(id => id !== memberId);
          updatedRole.memberIDs = [...memberIDs, memberId];
        }
      }
      
      // Create new vcGroup and array references
      const updatedVCGroup = {
        ...vcGroup,
        roles: {
          ...vcGroup.roles,
          [roleId]: updatedRole
        }
      };
      
      const updatedVCGroups = [...memberManagementVCGroups];
      updatedVCGroups[vcGroupIdx] = updatedVCGroup;
      memberManagementVCGroups = updatedVCGroups;
    } else {
      // Directly update roster and save
      const vcGroupArray = vcGroupsToArray(roster?.vcGroups);
      const vcGroup = vcGroupArray[vcGroupIdx];
      if (!vcGroup) return;
      const role = vcGroup.roles[roleId];
      if (!role) return;
      
      if (isSubRole && subRoleId && role.subRoles) {
        const subRole = role.subRoles[subRoleId];
        if (!subRole) return;
        
        const memberIDs = subRole.memberIDs || [];
        const tentativeMemberIDs = subRole.tentativeMemberIDs || [];
        
        if (memberIDs.includes(memberId)) {
          // Move from confirmed to tentative
          subRole.memberIDs = memberIDs.filter(id => id !== memberId);
          subRole.tentativeMemberIDs = [...tentativeMemberIDs, memberId];
        } else if (tentativeMemberIDs.includes(memberId)) {
          // Move from tentative to confirmed
          subRole.tentativeMemberIDs = tentativeMemberIDs.filter(id => id !== memberId);
          subRole.memberIDs = [...memberIDs, memberId];
        }
      } else {
        const memberIDs = role.memberIDs || [];
        const tentativeMemberIDs = role.tentativeMemberIDs || [];
        
        if (memberIDs.includes(memberId)) {
          // Move from confirmed to tentative
          role.memberIDs = memberIDs.filter(id => id !== memberId);
          role.tentativeMemberIDs = [...tentativeMemberIDs, memberId];
        } else if (tentativeMemberIDs.includes(memberId)) {
          // Move from tentative to confirmed
          role.tentativeMemberIDs = tentativeMemberIDs.filter(id => id !== memberId);
          role.memberIDs = [...memberIDs, memberId];
        }
      }
      
      // Convert back to vcGroups structure and save
      const vcGroupsRecord = vcGroupsArrayToRecord(vcGroupArray);
      
      // Save directly to API
      const updatedRoster = {
        ...roster,
        vcGroups: vcGroupsRecord,
        lastUpdated: roster.lastUpdated || 0
      };
      
      // Preserve immutable fields
      updatedRoster.snowflakeID = roster.snowflakeID;
      updatedRoster.guildID = roster.guildID;
      updatedRoster.ownerID = roster.ownerID;
      updatedRoster.createdAt = roster.createdAt || Math.floor(Date.now() / 1000);
      
      await updateRoster(roster.snowflakeID, updatedRoster, { applyMembershipChanges: true });
      await loadRosterData();
    }
  }

  // Set leader for a member
  async function setMemberLeader(vcGroupIdx: number, roleId: string, memberId: string, isSubRole: boolean = false, subRoleId?: string) {
    if (managingMembers) {
      // Update memberManagementVCGroups - create new object references for reactivity
      const vcGroup = memberManagementVCGroups[vcGroupIdx];
      if (!vcGroup) return;
      const role = vcGroup.roles[roleId];
      if (!role) return;
      
      let updatedRole = { ...role };
      
      if (isSubRole && subRoleId && role.subRoles) {
        const subRole = role.subRoles[subRoleId];
        if (!subRole) return;
        
        // Toggle leader: if already leader, remove; otherwise set as leader
        const updatedSubRole = {
          ...subRole,
          leaderID: subRole.leaderID === memberId ? null : memberId
        };
        
        updatedRole = {
          ...role,
          subRoles: {
            ...role.subRoles,
            [subRoleId]: updatedSubRole
          }
        };
      } else {
        // Toggle leader: if already leader, remove; otherwise set as leader
        updatedRole = {
          ...role,
          leaderID: role.leaderID === memberId ? null : memberId
        };
      }
      
      // Create new vcGroup and array references
      const updatedVCGroup = {
        ...vcGroup,
        roles: {
          ...vcGroup.roles,
          [roleId]: updatedRole
        }
      };
      
      const updatedVCGroups = [...memberManagementVCGroups];
      updatedVCGroups[vcGroupIdx] = updatedVCGroup;
      memberManagementVCGroups = updatedVCGroups;
    } else {
      // Directly update roster and save
      const vcGroupArray = vcGroupsToArray(roster?.vcGroups);
      const vcGroup = vcGroupArray[vcGroupIdx];
      if (!vcGroup) return;
      const role = vcGroup.roles[roleId];
      if (!role) return;
      
      if (isSubRole && subRoleId && role.subRoles) {
        const subRole = role.subRoles[subRoleId];
        if (!subRole) return;
        
        // Toggle leader
        if (subRole.leaderID === memberId) {
          subRole.leaderID = null;
        } else {
          subRole.leaderID = memberId;
        }
      } else {
        // Toggle leader
        if (role.leaderID === memberId) {
          role.leaderID = null;
        } else {
          role.leaderID = memberId;
        }
      }
      
      // Convert back to vcGroups structure and save
      const vcGroupsRecord = vcGroupsArrayToRecord(vcGroupArray);
      
      // Save directly to API
      const updatedRoster = {
        ...roster,
        vcGroups: vcGroupsRecord,
        lastUpdated: roster.lastUpdated || 0
      };
      
      // Preserve immutable fields
      updatedRoster.snowflakeID = roster.snowflakeID;
      updatedRoster.guildID = roster.guildID;
      updatedRoster.ownerID = roster.ownerID;
      updatedRoster.createdAt = roster.createdAt || Math.floor(Date.now() / 1000);
      
      await updateRoster(roster.snowflakeID, updatedRoster, { applyMembershipChanges: true });
      await loadRosterData();
    }
  }

  // Remove member from roster
  async function removeMember(vcGroupIdx: number, roleId: string, memberId: string, isSubRole: boolean = false, subRoleId?: string) {
    if (managingMembers) {
      // Update memberManagementVCGroups - create new object references for reactivity
      const vcGroup = memberManagementVCGroups[vcGroupIdx];
      if (!vcGroup) return;
      const role = vcGroup.roles[roleId];
      if (!role) return;
      
      let updatedRole = { ...role };
      
      if (isSubRole && subRoleId && role.subRoles) {
        const subRole = role.subRoles[subRoleId];
        if (!subRole) return;
        
        const memberIDs = subRole.memberIDs || [];
        const tentativeMemberIDs = subRole.tentativeMemberIDs || [];
        
        // Remove from both confirmed and tentative lists, and remove leader if they are the leader
        const updatedSubRole = {
          ...subRole,
          memberIDs: memberIDs.filter(id => id !== memberId),
          tentativeMemberIDs: tentativeMemberIDs.filter(id => id !== memberId),
          leaderID: subRole.leaderID === memberId ? null : subRole.leaderID
        };
        
        updatedRole = {
          ...role,
          subRoles: {
            ...role.subRoles,
            [subRoleId]: updatedSubRole
          }
        };
      } else {
        const memberIDs = role.memberIDs || [];
        const tentativeMemberIDs = role.tentativeMemberIDs || [];
        
        // Remove from both confirmed and tentative lists, and remove leader if they are the leader
        updatedRole = {
          ...role,
          memberIDs: memberIDs.filter(id => id !== memberId),
          tentativeMemberIDs: tentativeMemberIDs.filter(id => id !== memberId),
          leaderID: role.leaderID === memberId ? null : role.leaderID
        };
      }
      
      // Create new vcGroup and array references
      const updatedVCGroup = {
        ...vcGroup,
        roles: {
          ...vcGroup.roles,
          [roleId]: updatedRole
        }
      };
      
      const updatedVCGroups = [...memberManagementVCGroups];
      updatedVCGroups[vcGroupIdx] = updatedVCGroup;
      memberManagementVCGroups = updatedVCGroups;
    } else {
      // Directly update roster and save
      const vcGroupArray = vcGroupsToArray(roster?.vcGroups);
      const vcGroup = vcGroupArray[vcGroupIdx];
      if (!vcGroup) return;
      const role = vcGroup.roles[roleId];
      if (!role) return;
      
      if (isSubRole && subRoleId && role.subRoles) {
        const subRole = role.subRoles[subRoleId];
        if (!subRole) return;
        
        const memberIDs = subRole.memberIDs || [];
        const tentativeMemberIDs = subRole.tentativeMemberIDs || [];
        
        // Remove from both confirmed and tentative lists, and remove leader if they are the leader
        subRole.memberIDs = memberIDs.filter(id => id !== memberId);
        subRole.tentativeMemberIDs = tentativeMemberIDs.filter(id => id !== memberId);
        if (subRole.leaderID === memberId) {
          subRole.leaderID = null;
        }
      } else {
        const memberIDs = role.memberIDs || [];
        const tentativeMemberIDs = role.tentativeMemberIDs || [];
        
        // Remove from both confirmed and tentative lists, and remove leader if they are the leader
        role.memberIDs = memberIDs.filter(id => id !== memberId);
        role.tentativeMemberIDs = tentativeMemberIDs.filter(id => id !== memberId);
        if (role.leaderID === memberId) {
          role.leaderID = null;
        }
      }
      
      // Convert back to vcGroups structure and save
      const vcGroupsRecord = vcGroupsArrayToRecord(vcGroupArray);
      
      // Save directly to API
      const updatedRoster = {
        ...roster,
        vcGroups: vcGroupsRecord,
        lastUpdated: roster.lastUpdated || 0
      };
      
      // Preserve immutable fields
      updatedRoster.snowflakeID = roster.snowflakeID;
      updatedRoster.guildID = roster.guildID;
      updatedRoster.ownerID = roster.ownerID;
      updatedRoster.createdAt = roster.createdAt || Math.floor(Date.now() / 1000);
      
      await updateRoster(roster.snowflakeID, updatedRoster, { applyMembershipChanges: true });
      await loadRosterData();
    }
  }

  // Context menu state
  let contextMenuOpen = $state(false);
  let contextMenuPosition = $state({ x: 0, y: 0 });
  let contextMenuMember: { vcGroupIdx: number; roleId: string; memberId: string; isSubRole: boolean; subRoleId?: string } | null = $state(null);

  // Close context menu when clicking outside
  $effect(() => {
    if (contextMenuOpen) {
      const handleClick = (e: MouseEvent) => {
        const target = e.target as HTMLElement;
        if (!target.closest('[data-context-menu]')) {
          contextMenuOpen = false;
        }
      };
      document.addEventListener('click', handleClick);
      return () => document.removeEventListener('click', handleClick);
    }
  });


  // Copy functions
  async function copyRosterLink() {
    if (!roster) return;
    const rosterLink = `/roster link rosterid:${roster.snowflakeID}`;
    try {
      await navigator.clipboard.writeText(rosterLink);
      linkCopied = true;
      setTimeout(() => { linkCopied = false; }, 2000);
      
      if (roster.draft && !roster.template) {
        pollingForLink = true;
      }
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  }

  function openDiscordLink() {
    if (!roster || !roster.channelID || !roster.messageID) return;
    const discordLink = `https://discord.com/channels/${serverId}/${roster.channelID}/${roster.messageID}`;
    window.open(discordLink, '_blank');
  }


  // Error handling
  $effect(() => {
    if (errorMsg) {
      showBanner = true;
      shake = true;
      setTimeout(() => {
        showBanner = false;
        errorMsg = '';
      }, 3000);
      setTimeout(() => {
        shake = false;
      }, 600);
    }
  });


  // Show delete/archive confirmation modal
  function handleDelete() {
    deleteError = '';
    showDeleteConfirm = true;
  }

  // Confirm delete/archive
  async function confirmDelete() {
    if (!roster) return;
    
    const isDelete = roster.draft || roster.template;
    
    deleteError = '';
    deleting = true;

    try {
      await deleteRoster(roster.snowflakeID, !isDelete);
      await rosterStore.invalidateRoster(roster.snowflakeID);
      goto(`${basePath}/list`);
    } catch (error) {
      console.error('Delete/archive error:', error);
      deleteError = `Failed to ${isDelete ? 'delete' : 'archive'} roster`;
    } finally {
      deleting = false;
    }
  }

  // Get current user's role
  function getUserCurrentRole(): string | null {
    if (!data.currentUserDiscordId || !roster) return null;
    
    // Check vcGroups first (primary structure)
    if (roster.vcGroups) {
      for (const vcGroup of Object.values(roster.vcGroups)) {
        for (const [roleId, role] of Object.entries(vcGroup.roles || {})) {
          if (role.memberIDs?.includes(data.currentUserDiscordId)) {
            return roleId;
          }
          // Check sub-roles
          if (role.subRoles) {
            for (const [subRoleId, subRole] of Object.entries(role.subRoles)) {
              if (subRole.memberIDs?.includes(data.currentUserDiscordId)) {
                return subRoleId;
              }
            }
          }
        }
      }
    }
    
    // Fallback to old roles structure
    if (roster.roles) {
    for (const [roleId, role] of Object.entries(roster.roles)) {
      const typedRole = role as any;
      if (typedRole.memberIDs?.includes(data.currentUserDiscordId)) {
        return roleId;
        }
      }
    }
    return null;
  }

  // Helper function to check if a role is full
  function isRoleFull(role: any): boolean {
    if (!role) return false;
    
    // Check if role has sub-roles with unlimited membership
    if (role.subRoles && Object.keys(role.subRoles).length > 0) {
      const hasUnlimited = Object.values(role.subRoles).some((sr: any) => sr.maxMembers <= 0);
      if (hasUnlimited) return false; // Parent is unlimited if any sub-role is unlimited
    }
    
    // 0 or -1 means unlimited, so never full
    if (role.maxMembers === -1 || role.maxMembers === 0) return false;
    // Role is full if current members >= max members
    const currentCount = role.memberIDs?.length || 0;
    return currentCount >= role.maxMembers;
  }

  // Join/Leave/Switch role functions
  async function joinRole(roleId: string) {
    processingAction = true;
    try {
      await joinRosterRole(roster.snowflakeID, roleId, false);
      await rosterStore.refreshRosterInBackground(roster.snowflakeID, Boolean(data.canManageRoster || data.canCreateRoster));
      void rosterStore.revalidateRosters(serverId, Boolean(data.canManageRoster || data.canCreateRoster), false);
      await loadRosterData();
    } catch (e) {
      console.error('Failed to join role:', e);
      toast.error('Failed to join role');
    } finally {
      processingAction = false;
    }
  }

  async function leaveRole(roleId: string) {
    processingAction = true;
    try {
      await leaveRosterRole(roster.snowflakeID);
      await rosterStore.refreshRosterInBackground(roster.snowflakeID, Boolean(data.canManageRoster || data.canCreateRoster));
      void rosterStore.revalidateRosters(serverId, Boolean(data.canManageRoster || data.canCreateRoster), false);
      await loadRosterData();
    } catch (e) {
      console.error('Failed to leave role:', e);
      toast.error('Failed to leave role');
    } finally {
      processingAction = false;
    }
  }

  async function switchRole(toRoleId: string) {
    processingAction = true;
    try {
      await switchRosterRole(roster.snowflakeID, toRoleId);
      await rosterStore.refreshRosterInBackground(roster.snowflakeID, Boolean(data.canManageRoster || data.canCreateRoster));
      void rosterStore.revalidateRosters(serverId, Boolean(data.canManageRoster || data.canCreateRoster), false);
      await loadRosterData();
    } catch (e) {
      console.error('Failed to switch role:', e);
      toast.error('Failed to switch role');
    } finally {
      processingAction = false;
    }
  }

  // Transfer functions
  function handleTransfer() {
    transferError = '';
    selectedNewOwnerId = '';
    showTransferModal = true;
  }

  async function confirmTransfer() {
    if (!roster || !selectedNewOwnerObject || transferring) return;
    
    transferError = '';
    transferring = true;

    try {
      await transferRosterOwnership(roster.snowflakeID, selectedNewOwnerObject.object_id);
      await rosterStore.refreshRosterInBackground(roster.snowflakeID, Boolean(data.canManageRoster || data.canCreateRoster));
      void rosterStore.revalidateRosters(serverId, Boolean(data.canManageRoster || data.canCreateRoster), true);

      if (serverId) {
        const updatedRoster = await rosterStore.getRoster(roster.snowflakeID, serverId);
        if (updatedRoster) {
          localRoster = updatedRoster;
        }
      }

      showTransferModal = false;
      selectedNewOwnerId = '';
    } catch (error) {
      console.error('[Transfer] Exception:', error);
      transferError = `Exception: ${error instanceof Error ? error.message : 'Failed to transfer roster ownership'}`;
    } finally {
      transferring = false;
    }
  }
</script>

<svelte:head>
  <title>{roster?.name || 'Roster'} - {(data.server as any)?.object_name || (data.server as any)?.name}</title>
</svelte:head>

<Page>
  <!-- Delete/Archive Dialog -->
  <Dialog.Root bind:open={showDeleteConfirm}>
    <Dialog.Content>
      <Dialog.Header>
        <Dialog.Title>
          {roster?.draft || roster?.template ? 'Delete' : 'Archive'} Roster?
        </Dialog.Title>
        <Dialog.Description>
          {#if roster?.draft || roster?.template}
            Are you sure you want to permanently delete "<strong>{roster?.name}</strong>"? This action cannot be undone.
          {:else}
            Are you sure you want to archive "<strong>{roster?.name}</strong>"? You can view it later in the Archive section.
          {/if}
        </Dialog.Description>
      </Dialog.Header>
      {#if deleteError}
        <div class="text-destructive text-sm mb-4 p-2 bg-destructive/10 rounded">
          {deleteError}
        </div>
      {/if}
      <Dialog.Footer>
        <Button variant="destructive" onclick={confirmDelete} disabled={deleting}>
          {deleting ? (roster?.draft || roster?.template ? 'Deleting...' : 'Archiving...') : (roster?.draft || roster?.template ? 'Yes, Delete' : 'Yes, Archive')}
        </Button>
        <Button variant="outline" onclick={() => showDeleteConfirm = false} disabled={deleting}>
          Cancel
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>

  <!-- Transfer Dialog -->
  <Dialog.Root bind:open={showTransferModal}>
    <Dialog.Content class="!max-w-xs w-[320px]">
      <Dialog.Header>
        <Dialog.Title>Transfer Roster Ownership</Dialog.Title>
        <Dialog.Description>
          Select the new owner for "<strong>{roster?.name}</strong>". This will transfer all ownership rights to the selected user.
        </Dialog.Description>
      </Dialog.Header>
      <div class="space-y-4">
        {#if availableManagers.length === 0}
          <p class="text-muted-foreground text-center py-4">No other managers available for transfer.</p>
        {:else}
          <div class="space-y-2 max-h-[400px] overflow-y-auto">
            {#each availableManagers as manager (manager.object_id)}
              <label
                class="flex items-center gap-3 p-3 rounded-md border cursor-pointer hover:bg-muted {selectedNewOwnerId === manager.object_id ? 'border-primary bg-primary/10' : ''}"
              >
                <input
                  type="radio"
                  name="new-owner"
                  value={manager.object_id}
                  bind:group={selectedNewOwnerId}
                  disabled={transferring}
                  class="sr-only"
                />
                <Avatar class="h-10 w-10">
                  {#if manager.avatar_url}
                    <AvatarImage src={manager.avatar_url} alt={manager.object_name || 'Manager'} />
                  {/if}
                  <AvatarFallback>
                    {manager.object_name ? manager.object_name[0]?.toUpperCase() : '?'}
                  </AvatarFallback>
                </Avatar>
                <span class="flex-1">{manager.object_name || manager.user_name || 'Unknown'}</span>
              </label>
            {/each}
          </div>
        {/if}
        {#if transferError}
          <div class="text-destructive text-sm p-2 bg-destructive/10 rounded">
            {transferError}
          </div>
        {/if}
      </div>
      <Dialog.Footer>
        <Button variant="outline" onclick={() => showTransferModal = false} disabled={transferring}>
          Cancel
        </Button>
        <Button 
          onclick={confirmTransfer} 
          disabled={transferring || !selectedNewOwnerId}
        >
          {transferring ? 'Transferring...' : 'Confirm Transfer'}
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>

  <!-- Bulk Move Dialog -->
  <Dialog.Root bind:open={showBulkMoveDialog}>
    <Dialog.Content class="!max-w-2xl">
      <Dialog.Header>
        <Dialog.Title>Move {selectedMembers.size} Selected Member{selectedMembers.size !== 1 ? 's' : ''}</Dialog.Title>
        <Dialog.Description>
          Select the target role to move all selected members to. Members will maintain their tentative/confirmed status.
        </Dialog.Description>
      </Dialog.Header>
      <div class="space-y-4 max-h-[60vh] overflow-y-auto">
        {#each memberManagementVCGroups as vcGroup, vgIdx}
          <div class="space-y-2">
            <h3 class="font-semibold text-lg">{vcGroup.name}</h3>
            {#each Object.entries(vcGroup.roles) as [roleId, role]}
              {@const typedRole = role as any}
              <div class="space-y-1 pl-4">
                <Button
                  variant={bulkMoveTarget?.vcGroupIdx === vgIdx && bulkMoveTarget?.roleId === roleId && !bulkMoveTarget?.subRoleId ? "default" : "outline"}
                  class="w-full justify-start"
                  onclick={() => {
                    bulkMoveTarget = { vcGroupIdx: vgIdx, roleId };
                  }}
                >
                  {typedRole.roleName}
                </Button>
                {#if typedRole.subRoles && Object.keys(typedRole.subRoles).length > 0}
                  {#each Object.entries(typedRole.subRoles) as [subRoleId, subRole]}
                    {@const typedSubRole = subRole as any}
                    <Button
                      variant={bulkMoveTarget?.vcGroupIdx === vgIdx && bulkMoveTarget?.roleId === roleId && bulkMoveTarget?.subRoleId === subRoleId ? "default" : "outline"}
                      class="w-full justify-start pl-8"
                      onclick={() => {
                        bulkMoveTarget = { vcGroupIdx: vgIdx, roleId, subRoleId };
                      }}
                    >
                      └ {typedSubRole.roleName}
                    </Button>
                  {/each}
                {/if}
              </div>
            {/each}
          </div>
        {/each}
      </div>
      <Dialog.Footer>
        <Button variant="outline" onclick={() => {
          showBulkMoveDialog = false;
          bulkMoveTarget = null;
        }}>
          Cancel
        </Button>
        <Button 
          onclick={performBulkMove} 
          disabled={!bulkMoveTarget}
        >
          Move {selectedMembers.size} Member{selectedMembers.size !== 1 ? 's' : ''}
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>

  <!-- Bulk State Dialog -->
  <Dialog.Root bind:open={showBulkStateDialog}>
    <Dialog.Content class="!max-w-md">
      <Dialog.Header>
        <Dialog.Title>Set State for {selectedMembers.size} Selected Member{selectedMembers.size !== 1 ? 's' : ''}</Dialog.Title>
        <Dialog.Description>
          Choose whether to set all selected members as tentative or confirmed.
        </Dialog.Description>
      </Dialog.Header>
      <div class="space-y-3 py-4">
        <Button
          variant={bulkStateTarget === 'confirmed' ? "default" : "outline"}
          class="w-full justify-start"
          onclick={() => {
            bulkStateTarget = 'confirmed';
          }}
        >
          <UserCheck class="h-4 w-4 mr-2" />
          Set as Confirmed
        </Button>
        <Button
          variant={bulkStateTarget === 'tentative' ? "default" : "outline"}
          class="w-full justify-start"
          onclick={() => {
            bulkStateTarget = 'tentative';
          }}
        >
          <UserX class="h-4 w-4 mr-2" />
          Set as Tentative
        </Button>
      </div>
      <Dialog.Footer>
        <Button variant="outline" onclick={() => {
          showBulkStateDialog = false;
          bulkStateTarget = null;
        }}>
          Cancel
        </Button>
        <Button 
          onclick={performBulkStateChange} 
          disabled={!bulkStateTarget}
        >
          Apply to {selectedMembers.size} Member{selectedMembers.size !== 1 ? 's' : ''}
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>

  {#if loadingRoster}
    <PageToolbar />
    <PageBody>
      <PageState variant="loading" skeleton="cards" />
    </PageBody>
  {:else if !roster}
    <PageToolbar />
    <PageBody>
      <PageState
        variant="error"
        title="Roster unavailable"
        message="Unable to load this roster right now."
        onRetry={() => loadRosterData(true)}
      />
    </PageBody>
  {:else}
    <PageToolbar>
      <div class="flex min-w-0 flex-wrap items-center gap-2">

                {#if roster.template}
                  <Badge variant="outline">Template</Badge>
                {:else if roster.draft}
                  <Badge variant="muted">Draft</Badge>
                {:else if roster.messageID}
                  <Badge variant="default">Linked</Badge>
                {/if}
                {#if roster.archived}
                  <Badge variant="muted">Archived</Badge>
                {/if}
                <RosterCollabIndicator
                  rosterId={roster.snowflakeID}
                  apiBaseUrl={(data as any).apiBaseUrl ?? ''}
                  currentUserId={(data as any).currentUserDiscordId}
                />
      </div>
      {#if roster.channelID && roster.messageID}
        <button class="flex min-w-0 items-center gap-2 text-sm font-medium hover:underline" onclick={openDiscordLink}>
          <span class="truncate">{roster.name}</span>
          <ExternalLink class="h-4 w-4 shrink-0" />
        </button>
      {:else}
        <span class="min-w-0 truncate text-sm font-medium">{roster.name}</span>
      {/if}
      {#snippet actions()}

                {#if roster.template && data.canCreateRoster && !managingMembers}
                  <Button size="sm" onclick={() => goto(`${basePath}/new/edit?template=${roster.snowflakeID}`)}>
                    Create from Template
                  </Button>
                {/if}
                {#if canEdit && !managingMembers}
                  <Button variant="outline" size="sm" onclick={() => goto(`${basePath}/${roster.snowflakeID}/timeline`)}>
                    <Clock class="h-4 w-4 mr-2" />
                    Timeline
                  </Button>
                  <Button size="sm" onclick={() => goto(`${basePath}/${roster.snowflakeID}/edit`)}>
                    <Edit class="h-4 w-4 mr-2" />
                    Edit
                  </Button>
                  <Tooltip.Root>
                    <Tooltip.Trigger>
                      <Button variant="outline" size="sm" onclick={startManagingMembers}>
                        <Users class="h-4 w-4 mr-2" />
                        Manage Members
                      </Button>
                    </Tooltip.Trigger>
                    <Tooltip.Content>
                      <p>Drag and drop members between roles, or right-click members to set leader or toggle tentative status.</p>
                    </Tooltip.Content>
                  </Tooltip.Root>
                {/if}
                {#if canEdit && roster.draft && !managingMembers}
                  <Button variant="outline" size="sm" onclick={copyRosterLink}>
                    {#if linkCopied}
                      <Copy class="h-4 w-4 mr-2" />
                      Copied!
                    {:else}
                      <Copy class="h-4 w-4 mr-2" />
                      Copy Link Command
                    {/if}
                  </Button>
                {/if}
                {#if canEdit && !managingMembers && availableManagers.length > 0}
                  <Button variant="outline" size="sm" onclick={handleTransfer}>
                    <UserCheck class="h-4 w-4 mr-2" />
                    Transfer
                  </Button>
                {/if}
                {#if canEdit && !managingMembers}
                  <Button variant="destructive" size="sm" onclick={handleDelete} disabled={deleting}>
                    <Trash2 class="h-4 w-4 mr-2" />
                    {deleting ? 'Deleting...' : roster.draft || roster.template ? 'Delete' : 'Archive'}
                  </Button>
                {/if}
                {#if managingMembers}
                  <Tooltip.Root>
                    <Tooltip.Trigger>
                      <Button variant="default" size="sm" onclick={saveMemberChanges} disabled={!hasMemberChanges || savingMemberChanges}>
                        {savingMemberChanges ? 'Saving...' : 'Save Changes'}
                      </Button>
                    </Tooltip.Trigger>
                    <Tooltip.Content>
                      <p>Save all member changes including drag-and-drop moves and leader/tentative status updates.</p>
                    </Tooltip.Content>
                  </Tooltip.Root>
                  <Button variant="outline" size="sm" onclick={cancelManagingMembers} disabled={savingMemberChanges}>
                    Cancel
                  </Button>
                {/if}
                {#if roster.channelID && roster.messageID}
                  <Button variant="outline" size="sm" onclick={openDiscordLink}>
                    <ExternalLink class="h-4 w-4 mr-2" />
                    View in Discord
                  </Button>
                {/if}
      {/snippet}
    </PageToolbar>
    <PageBody>
    {#if errorMsg && showBanner}
      <Callout variant="danger" class={shake ? 'animate-pulse' : ''}>{errorMsg}</Callout>
    {/if}
    
    {#if pollingForLink}
      <Callout variant="info">
        <span class="flex items-center gap-2"><RefreshCw class="h-4 w-4 animate-spin" />Syncing Discord link status... checking every 5 seconds.</span>
      </Callout>
    {/if}

      <!-- View Mode -->
      {#if managingMembers}
        <!-- Floating bulk action buttons at top -->
        <div class="fixed top-40 right-6 z-50">
          <div class="bg-background border rounded-lg shadow-lg p-3 flex flex-col gap-2 min-w-[180px]">
            {#if selectedMembers.size > 0}
              <Badge variant="muted" class="w-full justify-center">
                {selectedMembers.size} selected
              </Badge>
              <Button variant="default" size="sm" onclick={openBulkMoveDialog} class="w-full">
                <ArrowRightLeft class="h-4 w-4 mr-2" />
                Move Selected
              </Button>
              <Button variant="outline" size="sm" onclick={openBulkStateDialog} class="w-full">
                <UserCheck class="h-4 w-4 mr-2" />
                Set State
              </Button>
              <Button variant="destructive" size="sm" onclick={removeAllSelectedMembers} class="w-full">
                <UserMinus class="h-4 w-4 mr-2" />
                Remove All
              </Button>
              <div class="border-t my-1"></div>
              <Button variant="outline" size="sm" onclick={deselectAllMembers} class="w-full">
                Deselect All
              </Button>
            {/if}
            <Button variant="outline" size="sm" onclick={selectAllMembers} class="w-full">
              Select All
            </Button>
          </div>
        </div>
      {/if}

      <div class="space-y-6">
        <Panel>
          <div class="space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="flex items-center gap-2">
                <strong class="text-muted-foreground">Organizer:</strong>
                <div class="flex items-center gap-2">
                  <Avatar class="h-8 w-8">
                    {#if getOwnerAvatar()}
                      <AvatarImage src={getOwnerAvatar()} alt={getOwnerName()} />
                    {/if}
                    <AvatarFallback>{getOwnerInitials()}</AvatarFallback>
                  </Avatar>
                  <span>{getOwnerName()}</span>
                </div>
              </div>
              
              <div>
                <strong class="text-muted-foreground">Date:</strong>
                {#if roster.template && roster.recurrence && roster.recurrence.enabled}
                  {@const dayNames = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']}
                  {@const localRecurrence = getLocalRecurrenceTime(roster.recurrence)}
                  
                  <div>
                    {dayNames[localRecurrence.day]} at {localRecurrence.time}
                    {#if roster.recurrence.endDate}
                      <span class="text-muted-foreground text-sm">
                        until {new Date(roster.recurrence.endDate * 1000).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' })}
                      </span>
                    {/if}
                  </div>
                {:else}
                  <span>{formatDate(roster.startTime)}</span>
                {/if}
              </div>
              
              <div>
                <strong class="text-muted-foreground">Location:</strong>
                <span>{roster.rondevous || 'Not specified'}</span>
              </div>

              {#if roster.readyTimeOffset !== null && roster.readyTimeOffset !== undefined}
                <div>
                  <strong class="text-muted-foreground">Ready Time:</strong>
                  <span>{roster.readyTimeOffset} minutes before start</span>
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

            {#if rosterMediaUrlsFromRoster.length > 0}
              <div>
                <div class="flex flex-wrap gap-2">
                  {#each rosterMediaUrlsFromRoster as url}
                    <img src={url} alt="Roster media" class="max-w-full max-h-[200px] rounded-lg object-contain" />
                  {/each}
                </div>
              </div>
            {/if}
          </div>
        </Panel>

        {#if commsEnabled && roster.voiceCoordination?.enabled && !roster.template}
          <RosterVoiceSession guildId={serverId} rosterId={roster.snowflakeID} groups={roster.vcGroups} channels={roster.voiceChannels} canManage={canEdit} />
        {/if}
        <!-- VC Groups Section -->
        {#if roster.vcGroups && Object.keys(roster.vcGroups).length > 0}
          {@const sortedVCGroups = Object.values(roster.vcGroups).sort((a: any, b: any) => (a.order || 0) - (b.order || 0))}
          {#each sortedVCGroups as vcGroup, vgIdx}
            {@const typedVCGroup = vcGroup as any}
            {@const vcGroupId = typedVCGroup.id}
        <Panel bodyClass="p-0">
          <CardHeader>
                <CardTitle>{typedVCGroup.name}</CardTitle>
          </CardHeader>
          <CardContent class="space-y-4">
                {#each Object.entries(typedVCGroup.roles || {}) as [roleId, role]}
              {@const typedRole = role as any}
              {@const currentRole = getUserCurrentRole()}
              {@const isLinked = !roster.draft}
              {@const roleIsFull = isRoleFull(typedRole)}
                  {@const hasSubRoles = typedRole.subRoles && Object.keys(typedRole.subRoles).length > 0}
                  {@const aggregateConfirmed = hasSubRoles ? Object.values(typedRole.subRoles).reduce((sum: number, sr: any) => sum + (sr.memberIDs?.length || 0), 0) : (typedRole.memberIDs?.length || 0)}
                  {@const aggregateTentative = hasSubRoles ? Object.values(typedRole.subRoles).reduce((sum: number, sr: any) => sum + (sr.tentativeMemberIDs?.length || 0), 0) : (typedRole.tentativeMemberIDs?.length || 0)}
                  {@const hasUnlimitedSubRole = hasSubRoles ? Object.values(typedRole.subRoles).some((sr: any) => sr.maxMembers <= 0) : false}
                  {@const displayMaxMembers = hasUnlimitedSubRole ? 0 : typedRole.maxMembers}
              <Panel class="bg-muted/50" bodyClass="p-0">
                <CardHeader>
                  <div class="flex justify-between items-center">
                    <div class="flex items-center gap-2">
                      <CardTitle class="text-lg {containsBannedWord(typedRole.roleName) ? 'text-destructive' : ''}">{typedRole.roleName}</CardTitle>
                      {#if containsBannedWord(typedRole.roleName)}
                        <Badge variant="danger" class="flex items-center gap-1">
                          <span class="font-bold">!</span>
                          Banned Word
                        </Badge>
                      {/if}
                          {#if typedRole.allowOverflow}
                            <Badge variant="outline">Overflow Enabled</Badge>
                      {/if}
                    </div>
                    <div class="flex items-center gap-4">
                      <span class="text-sm {roleIsFull ? 'text-warning font-semibold' : 'text-muted-foreground'}">
                            {aggregateConfirmed} / {(displayMaxMembers === -1 || displayMaxMembers === 0) ? '∞' : displayMaxMembers}
                            {#if aggregateTentative > 0}
                              <span class="text-muted-foreground"> ({aggregateTentative} tentative)</span>
                            {/if}
                        {#if roleIsFull}
                          <Badge variant="outline" class="ml-2 bg-warning/20 text-warning border-warning/50">Full</Badge>
                        {/if}
                      </span>
                      
                          {#if isLinked && data.currentUserDiscordId && !hasSubRoles}
                        {#if currentRole === typedRole.id}
                          <Button 
                            variant="destructive"
                            size="sm"
                            disabled={processingAction}
                            onclick={() => leaveRole(typedRole.id)}>
                            <UserMinus class="h-4 w-4 mr-2" />
                            {processingAction ? 'Loading...' : 'Leave'}
                          </Button>
                        {:else if currentRole && currentRole !== typedRole.id}
                          <Button 
                            variant="outline"
                            size="sm"
                            disabled={processingAction || roleIsFull}
                            onclick={() => switchRole(typedRole.id)}>
                            <ArrowRightLeft class="h-4 w-4 mr-2" />
                            {processingAction ? 'Loading...' : roleIsFull ? 'Full' : 'Switch'}
                          </Button>
                        {:else}
                          <Button 
                            variant="default"
                            size="sm"
                            disabled={processingAction || roleIsFull}
                            onclick={() => joinRole(typedRole.id)}>
                            <UserPlus class="h-4 w-4 mr-2" />
                            {processingAction ? 'Loading...' : roleIsFull ? 'Full' : 'Join'}
                          </Button>
                        {/if}
                      {/if}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {#if hasSubRoles}
                        <!-- Sub-roles display -->
                        {#each Object.values(typedRole.subRoles) as subRole}
                          {@const typedSubRole = subRole as any}
                          {@const subRoleIsFull = (typedSubRole.maxMembers > 0) && (typedSubRole.memberIDs?.length >= typedSubRole.maxMembers)}
                          {@const mgmtVCGroup = managingMembers ? memberManagementVCGroups.find((vg) => vg.id === vcGroupId) : null}
                          {@const mgmtRole = mgmtVCGroup?.roles ? mgmtVCGroup.roles[typedRole.id] : null}
                          {@const mgmtSubRole = mgmtRole?.subRoles ? mgmtRole.subRoles[typedSubRole.id] : null}
                          {@const displaySubRole = managingMembers && mgmtSubRole ? mgmtSubRole : typedSubRole}
                          {@const displaySubMemberIDs = managingMembers && mgmtSubRole ? (mgmtSubRole.memberIDs || []) : (typedSubRole.memberIDs || [])}
                          {@const displaySubTentativeMemberIDs = managingMembers && mgmtSubRole ? (mgmtSubRole.tentativeMemberIDs || []) : (typedSubRole.tentativeMemberIDs || [])}
                          {@const allSubMembers = [...displaySubMemberIDs.map(id => ({ id, tentative: false })), ...displaySubTentativeMemberIDs.map(id => ({ id, tentative: true }))]}
                          {@const mgmtVGIdx = managingMembers ? memberManagementVCGroups.findIndex((vg) => vg.id === vcGroupId) : -1}
                          <div class="ml-4 mb-4 pb-4 border-l-2 border-muted pl-4">
                            <div class="flex justify-between items-center mb-2">
                              <CardTitle class="text-base">{typedSubRole.roleName}</CardTitle>
                              <span class="text-sm {subRoleIsFull ? 'text-warning font-semibold' : 'text-muted-foreground'}">
                                {typedSubRole.memberIDs?.length || 0} / {(typedSubRole.maxMembers === -1 || typedSubRole.maxMembers === 0) ? '∞' : typedSubRole.maxMembers}
                                {#if typedSubRole.tentativeMemberIDs?.length > 0}
                                  <span class="text-muted-foreground"> ({typedSubRole.tentativeMemberIDs.length} tentative)</span>
                                {/if}
                              </span>
                            </div>
                            {#if allSubMembers.length > 0}
                              <div 
                                role="list"
                                class="space-y-2 transition-colors {managingMembers ? 'min-h-[100px] rounded-lg p-2' : ''}"
                                ondragover={managingMembers ? createDragOverHandler() : undefined}
                                ondragleave={managingMembers ? handleMemberDragLeave : undefined}
                                ondrop={managingMembers && mgmtVGIdx >= 0 ? createDropHandler(mgmtVGIdx, typedRole.id, typedSubRole.id) : undefined}
                              >
                                {#each allSubMembers as { id: memberId, tentative }}
                                  <div 
                                    role="listitem"
                                    class="flex items-center gap-2 p-2 rounded hover:bg-muted transition-all {displaySubRole.leaderID === memberId ? 'bg-primary/10 border border-primary/20' : ''} {managingMembers ? 'cursor-grab active:cursor-grabbing' : ''} {tentative ? 'opacity-75' : ''} {selectedMembers.has(memberId) ? 'bg-primary/20 border border-primary/40' : ''}"
                                draggable={managingMembers ? 'true' : 'false'}
                                ondragstart={managingMembers && mgmtVGIdx >= 0 ? (e) => {
                                  handleMemberDragStart(e, memberId, mgmtVGIdx, typedRole.id, typedSubRole.id);
                                } : undefined}
                                ondragend={managingMembers ? handleMemberDragEnd : undefined}
                                ondragover={managingMembers ? (e) => {
                                  // CRITICAL: preventDefault allows drops, don't stop propagation so parent receives it too
                                  e.preventDefault();
                                } : undefined}
                                oncontextmenu={(e) => {
                                  if (canEdit) {
                                    e.preventDefault();
                                    // Find the VC group index - use memberManagementVCGroups if in manage mode, otherwise use roster
                                    const vgIdx = managingMembers 
                                      ? mgmtVGIdx 
                                      : (() => {
                                          const vcGroupArray = vcGroupsToArray(roster?.vcGroups);
                                          return vcGroupArray.findIndex((vg: any) => vg.id === vcGroupId);
                                        })();
                                    if (vgIdx >= 0) {
                                      contextMenuPosition = { x: e.clientX, y: e.clientY };
                                      contextMenuMember = { vcGroupIdx: vgIdx, roleId: typedRole.id, memberId, isSubRole: true, subRoleId: typedSubRole.id };
                                      contextMenuOpen = true;
                                    }
                                  }
                                }}
                                  >
                                    {#if managingMembers}
                                      <Checkbox 
                                        checked={selectedMembers.has(memberId)}
                                        onCheckedChange={() => toggleMemberSelection(memberId)}
                                        onclick={(e) => e.stopPropagation()}
                                      />
                                    {/if}
                                    <Avatar class="h-8 w-8">
                                      {#if getMemberAvatar(memberId)}
                                        <AvatarImage src={getMemberAvatar(memberId)} alt={getMemberName(memberId)} />
                                      {/if}
                                      <AvatarFallback>{getMemberInitials(memberId)}</AvatarFallback>
                                    </Avatar>
                                    <span class="flex-1">{getMemberName(memberId)}</span>
                                    {#if displaySubRole.leaderID === memberId}
                                      <Badge variant="default">Leader</Badge>
                                    {/if}
                                    {#if tentative}
                                      <Badge variant="outline">Tentative</Badge>
                                    {/if}
                                  </div>
                                {/each}
                              </div>
                            {:else if managingMembers}
                              <div 
                                role="region"
                                aria-label="Drop zone for members"
                                class="min-h-[100px] border-2 border-dashed border-muted-foreground/30 rounded-lg flex items-center justify-center text-muted-foreground text-sm transition-colors"
                                ondragover={createDragOverHandler()}
                                ondragleave={handleMemberDragLeave}
                                ondrop={mgmtVGIdx >= 0 ? createDropHandler(mgmtVGIdx, typedRole.id, typedSubRole.id) : undefined}
                              >
                                Drop members here
                              </div>
                            {/if}
                          </div>
                        {/each}
                      {:else}
                        <!-- Regular role display -->
                        {@const mgmtVCGroup = managingMembers ? memberManagementVCGroups.find((vg) => vg.id === vcGroupId) : null}
                        {@const mgmtRole = mgmtVCGroup?.roles ? mgmtVCGroup.roles[typedRole.id] : null}
                        {@const displayRole = managingMembers && mgmtRole ? mgmtRole : typedRole}
                        {@const displayMemberIDs = managingMembers && mgmtRole ? (mgmtRole.memberIDs || []) : (typedRole.memberIDs || [])}
                        {@const displayTentativeMemberIDs = managingMembers && mgmtRole ? (mgmtRole.tentativeMemberIDs || []) : (typedRole.tentativeMemberIDs || [])}
                        {@const allMembers = [...displayMemberIDs.map(id => ({ id, tentative: false })), ...displayTentativeMemberIDs.map(id => ({ id, tentative: true }))]}
                        {@const mgmtVGIdx = managingMembers ? memberManagementVCGroups.findIndex((vg) => vg.id === vcGroupId) : -1}
                        {#if allMembers.length > 0}
                          <div 
                            role="list"
                            class="space-y-2 transition-colors {managingMembers ? 'min-h-[100px] rounded-lg p-2' : ''}"
                            ondragover={managingMembers ? createDragOverHandler() : undefined}
                            ondragleave={managingMembers ? handleMemberDragLeave : undefined}
                            ondrop={managingMembers && mgmtVGIdx >= 0 ? createDropHandler(mgmtVGIdx, typedRole.id) : undefined}
                          >
                            {#each allMembers as { id: memberId, tentative }}
                              <div 
                                role="listitem"
                                class="flex items-center gap-2 p-2 rounded hover:bg-muted transition-all {displayRole.leaderID === memberId ? 'bg-primary/10 border border-primary/20' : ''} {managingMembers ? 'cursor-grab active:cursor-grabbing' : ''} {tentative ? 'opacity-75' : ''} {selectedMembers.has(memberId) ? 'bg-primary/20 border border-primary/40' : ''}"
                                draggable={managingMembers ? 'true' : 'false'}
                                ondragstart={managingMembers && mgmtVGIdx >= 0 ? (e) => {
                                  handleMemberDragStart(e, memberId, mgmtVGIdx, typedRole.id);
                                } : undefined}
                                ondragend={managingMembers ? handleMemberDragEnd : undefined}
                                ondragover={managingMembers ? (e) => {
                                  // CRITICAL: preventDefault allows drops, don't stop propagation so parent receives it too
                                  e.preventDefault();
                                } : undefined}
                                oncontextmenu={(e) => {
                                  if (canEdit) {
                                    e.preventDefault();
                                    // Find the VC group index - use memberManagementVCGroups if in manage mode, otherwise use roster
                                    const vgIdx = managingMembers 
                                      ? mgmtVGIdx 
                                      : (() => {
                                          const vcGroupArray = vcGroupsToArray(roster?.vcGroups);
                                          return vcGroupArray.findIndex((vg: any) => vg.id === vcGroupId);
                                        })();
                                    if (vgIdx >= 0) {
                                      contextMenuPosition = { x: e.clientX, y: e.clientY };
                                      contextMenuMember = { vcGroupIdx: vgIdx, roleId: typedRole.id, memberId, isSubRole: false };
                                      contextMenuOpen = true;
                                    }
                                  }
                                }}
                              >
                                {#if managingMembers}
                                  <Checkbox 
                                    checked={selectedMembers.has(memberId)}
                                    onCheckedChange={() => toggleMemberSelection(memberId)}
                                    onclick={(e) => e.stopPropagation()}
                                  />
                                {/if}
                                <Avatar class="h-8 w-8">
                                  {#if getMemberAvatar(memberId)}
                                    <AvatarImage src={getMemberAvatar(memberId)} alt={getMemberName(memberId)} />
                                  {/if}
                                  <AvatarFallback>{getMemberInitials(memberId)}</AvatarFallback>
                                </Avatar>
                                <span class="flex-1">{getMemberName(memberId)}</span>
                                {#if displayRole.leaderID === memberId}
                                  <Badge variant="default">Leader</Badge>
                                {/if}
                                {#if tentative}
                                  <Badge variant="outline">Tentative</Badge>
                                {/if}
                              </div>
                            {/each}
                          </div>
                        {:else if managingMembers}
                          <div 
                            role="region"
                            aria-label="Drop zone for members"
                            class="min-h-[100px] border-2 border-dashed border-muted-foreground/30 rounded-lg flex items-center justify-center text-muted-foreground text-sm transition-colors"
                            ondragover={createDragOverHandler()}
                            ondragleave={handleMemberDragLeave}
                            ondrop={mgmtVGIdx >= 0 ? createDropHandler(mgmtVGIdx, typedRole.id) : undefined}
                          >
                            Drop members here
                          </div>
                        {/if}
                        {#if (!typedRole.memberIDs || typedRole.memberIDs.length === 0) && (!typedRole.tentativeMemberIDs || typedRole.tentativeMemberIDs.length === 0)}
                          <p class="text-muted-foreground text-center py-4 italic">No members signed up</p>
                        {/if}
                      {/if}
                    </CardContent>
                  </Panel>
                {/each}
              </CardContent>
            </Panel>
          {/each}
        {:else if roster.roles}
          <!-- Fallback to old roles structure if vcGroups not available -->
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardTitle>Roles</CardTitle>
            </CardHeader>
            <CardContent class="space-y-4">
              {#each Object.values(roster.roles || {}).filter((r: any) => r.id !== 'none') as role}
                {@const typedRole = role as any}
                {@const currentRole = getUserCurrentRole()}
                {@const isLinked = !roster.draft}
                {@const roleIsFull = isRoleFull(typedRole)}
                <Panel class="bg-muted/50" bodyClass="p-0">
                  <CardHeader>
                    <div class="flex justify-between items-center">
                      <div class="flex items-center gap-2">
                        <CardTitle class="text-lg">{typedRole.roleName}</CardTitle>
                      </div>
                      <div class="flex items-center gap-4">
                        <span class="text-sm {roleIsFull ? 'text-warning font-semibold' : 'text-muted-foreground'}">
                          {typedRole.memberIDs?.length || 0} / {(typedRole.maxMembers === -1 || typedRole.maxMembers === 0) ? '∞' : typedRole.maxMembers}
                        </span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {#if typedRole.memberIDs && typedRole.memberIDs.length > 0}
                    <div class="space-y-2">
                      {#each typedRole.memberIDs as memberId}
                          <div class="flex items-center gap-2 p-2 rounded hover:bg-muted">
                          <Avatar class="h-8 w-8">
                            {#if getMemberAvatar(memberId)}
                              <AvatarImage src={getMemberAvatar(memberId)} alt={getMemberName(memberId)} />
                            {/if}
                            <AvatarFallback>{getMemberInitials(memberId)}</AvatarFallback>
                          </Avatar>
                          <span class="flex-1">{getMemberName(memberId)}</span>
                        </div>
                      {/each}
                    </div>
                  {:else}
                    <p class="text-muted-foreground text-center py-4 italic">No members signed up</p>
                  {/if}
                </CardContent>
              </Panel>
            {/each}
          </CardContent>
        </Panel>
        {/if}

        <!-- Changelog and Feedback -->
        <div class="space-y-6">
          <EditHistory rosterId={roster.snowflakeID} serverId={serverId} />

          {#if roster.archived && canEdit}
            <Panel bodyClass="p-0">
              <CardHeader>
                <CardTitle>Event Feedback</CardTitle>
              </CardHeader>
              <CardContent>
                {#if loadingFeedback}
                  <div class="flex items-center gap-2 justify-center py-8">
                    <LoadingSpinner size="small" />
                    <span class="text-muted-foreground">Loading feedback...</span>
                  </div>
                {:else if feedbackData && feedbackData.feedback && feedbackData.feedback.length > 0}
                  <div class="space-y-6">
                    <div class="text-center space-y-2">
                      <div class="text-4xl font-bold text-primary">{feedbackData.averageRating.toFixed(1)}</div>
                      <div class="flex justify-center gap-1">
                        {#each Array(5) as _, i}
                          <span class="text-2xl {i < Math.round(feedbackData.averageRating) ? 'text-primary' : 'text-muted-foreground'}">★</span>
                        {/each}
                      </div>
                      <div class="text-sm text-muted-foreground">{feedbackData.totalFeedback} response{feedbackData.totalFeedback > 1 ? 's' : ''}</div>
                    </div>

                    <div class="space-y-4">
                      {#each feedbackData.feedback as feedback}
                        <Panel class="bg-muted/50" bodyClass="p-0">
                          <CardContent class="pt-6">
                            <div class="flex justify-between items-center mb-2">
                              <div class="flex gap-1">
                                {#each Array(5) as _, i}
                                  <span class="text-sm {i < feedback.rating ? 'text-primary' : 'text-muted-foreground'}">★</span>
                                {/each}
                              </div>
                              <span class="text-xs text-muted-foreground">
                                {new Date(feedback.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                              </span>
                            </div>
                            {#if feedback.comment}
                              <DiscordMentionText content={feedback.comment} {serverId} tag="p" class="text-sm mt-2" />
                            {/if}
                          </CardContent>
                        </Panel>
                      {/each}
                    </div>
                  </div>
                {:else}
                  <p class="text-muted-foreground text-center py-8">No feedback received yet</p>
                {/if}
              </CardContent>
            </Panel>
          {/if}
        </div>
      </div>
    </PageBody>
  {/if}

  <!-- Context Menu for Member Actions -->
  {#if contextMenuMember && contextMenuOpen}
    {@const vcGroupArray = managingMembers ? memberManagementVCGroups : vcGroupsToArray(roster?.vcGroups)}
    {@const vcGroup = vcGroupArray[contextMenuMember.vcGroupIdx]}
    {@const role = vcGroup?.roles?.[contextMenuMember.roleId]}
    {@const subRole = contextMenuMember.isSubRole && contextMenuMember.subRoleId ? role?.subRoles?.[contextMenuMember.subRoleId] : null}
    {@const displayRole = subRole || role}
    {@const memberIDs = subRole ? (subRole.memberIDs || []) : (role?.memberIDs || [])}
    {@const tentativeMemberIDs = subRole ? (subRole.tentativeMemberIDs || []) : (role?.tentativeMemberIDs || [])}
    {@const isLeader = displayRole?.leaderID === contextMenuMember.memberId}
    {@const isTentative = tentativeMemberIDs.includes(contextMenuMember.memberId)}
    <div
      role="menu"
      tabindex="-1"
      data-context-menu
      class="fixed z-50 w-48 rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
      style="left: {contextMenuPosition.x}px; top: {contextMenuPosition.y}px;"
      onclick={(e) => e.stopPropagation()}
      oncontextmenu={(e) => e.preventDefault()}
      onkeydown={(e) => { if (e.key === 'Escape') { contextMenuOpen = false; e.preventDefault(); } }}
    >
      <button
        class="relative flex w-full cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
        onclick={() => {
          if (contextMenuMember) {
            setMemberLeader(
              contextMenuMember.vcGroupIdx,
              contextMenuMember.roleId,
              contextMenuMember.memberId,
              contextMenuMember.isSubRole,
              contextMenuMember.subRoleId
            );
            contextMenuOpen = false;
          }
        }}
      >
        <Crown class="h-4 w-4 mr-2" />
        {isLeader ? 'Remove Leader' : 'Set as Leader'}
      </button>
      <button
        class="relative flex w-full cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
        onclick={() => {
          if (contextMenuMember) {
            toggleMemberTentative(
              contextMenuMember.vcGroupIdx,
              contextMenuMember.roleId,
              contextMenuMember.memberId,
              contextMenuMember.isSubRole,
              contextMenuMember.subRoleId
            );
            contextMenuOpen = false;
          }
        }}
      >
        <UserCheck class="h-4 w-4 mr-2" />
        Swap Status
      </button>
      <button
        class="relative flex w-full cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus:bg-destructive/10 focus:text-destructive"
        onclick={() => {
          if (contextMenuMember) {
            removeMember(
              contextMenuMember.vcGroupIdx,
              contextMenuMember.roleId,
              contextMenuMember.memberId,
              contextMenuMember.isSubRole,
              contextMenuMember.subRoleId
            );
            contextMenuOpen = false;
          }
        }}
      >
        <UserX class="h-4 w-4 mr-2" />
        Remove
      </button>
                  </div>
  {/if}

  <HangarScheduleFloatingButton rosterName={roster?.name} startTime={roster?.startTime} />
</Page>
