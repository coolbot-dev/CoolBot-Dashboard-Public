<script lang="ts">
  import { liveGuildPermissionsStore } from '$lib/stores/liveGuildPermissionsStore';
  import {
    onMount,
    onDestroy,
    untrack,
  } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import DateTimePicker from '$lib/components/DateTimePickerCustom.svelte';
  import GuildRenderedContent from '$lib/components/GuildRenderedContent.svelte';
  import MentionResolutionHint from '$lib/components/MentionResolutionHint.svelte';
  import {
    addRoleToVcGroup,
    addSubRoleToVcGroup,
    addVcGroup,
    deleteRoleFromVcGroup,
    deleteSubRoleFromVcGroup,
    deleteVcGroup,
    moveRoleInVcGroups,
    moveRoleToVcGroup,
    moveSubRoleInVcGroups,
    moveVcGroup,
    toggleRequiredRoleInVcGroups,
    updateRoleInVcGroups,
    updateSubRoleInVcGroups
  } from '$lib/utils/rosterEditorState';
  import { validateRosterRoleLimits } from '$lib/utils/rosterRoleLimits';
  import { rosterStore } from '$lib/stores/rosterStore';
  import { createRoster, getRosterBannedWords, updateRoster } from '$lib/client/rosterRealtime';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Textarea } from '$lib/components/ui/textarea';
  import { Label } from '$lib/components/ui/label';
  import { Switch } from '$lib/components/ui/switch';
  import FieldTooltip from '$lib/components/FieldTooltip.svelte';
  import RosterPageHelpButton from '$lib/components/roster/RosterPageHelpButton.svelte';
  import RosterVoiceSettings from '$lib/components/roster/RosterVoiceSettings.svelte';
  import { inheritVoicePolicy, type VoicePolicy } from '$lib/types/voiceCoordination';
  let editVoice = $state<VoicePolicy | null>(null);
  import { rosterFieldHelp } from '$lib/data/rosterFieldHelp';
  import Predictions from '$lib/components/roster/Predictions.svelte';
  import TagListEditor from '$lib/components/roster/TagListEditor.svelte';
  import RosterEditorVariation3_Sidebar from '$lib/components/roster/variations/RosterEditorVariation3_Sidebar.svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { toast } from '$lib/toast/toast.svelte';
  import { Callout, Page, PageBody, PageFooter, PageState, PageToolbar, Panel } from '$lib/components/page';
  import {
    postGenaiCheckUrls,
    postGenaiCheckFile,
    urlsFingerprint,
    fileFingerprint,
    isGenaiRateLimited,
    type GenaiCheckResultRow
  } from '$lib/client/rosterGenaiCheck';
  import HangarScheduleFloatingButton from '$lib/components/roster/HangarScheduleFloatingButton.svelte';
  import ImageUploadZone from '$lib/components/ImageUploadZone.svelte';
  import RosterCollabIndicator from '$lib/components/roster/RosterCollabIndicator.svelte';
  import CollabTextarea from '$lib/components/roster/CollabTextarea.svelte';
  import CollabInput from '$lib/components/roster/CollabInput.svelte';
  import { getWSClient } from '$lib/client/wsClient';
  import { collabRemoteContent, collabActiveUsers, collabCursors } from '$lib/stores/collaborationStore';
  import { colorFromId, colorFromIdWithAlpha } from '$lib/utils/collabColors';
  import { filenameSuggestsAiGenerated } from '$lib/utils/aiFilenameHeuristics';
  import type { CursorEntry } from '$lib/types/collaboration';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const isCreateMode = $derived(data.rosterId === 'new');
  const canCreate = $derived(data.canCreateRoster === true || data.canManageRoster === true);
  const sightengineGenaiEnabled = $derived(
    Boolean((data as { sightengineGenaiEnabled?: boolean }).sightengineGenaiEnabled)
  );

  // State
  let saving = $state(false);
  let loadingRoster = $state(true);

  /** Collab other users' profiles (avatar_url, user_name) from bulk-members */
  let memberProfiles = $state<Record<string, { avatar_url?: string; user_name?: string }>>({});

  // Local roster state for reactivity
  let localRoster = $state<any>(null);

  let rosterMediaUrls = $state<string[]>([]);

  // Edit state
  let editTitle = $state('');
  let editDescription = $state('');
  let editLocation = $state('');
  let editTagsArray = $state<string[]>([]);
  let editStartTime = $state('');
  let editReadyTimeOffset = $state('30');
  let editVCGroups: Array<{ id: string; name: string; order: number; pttEnabled?: boolean; roles: Record<string, any> }> = $state([]);
  let editEnableRecurrence = $state(false);
  let editRecurrenceDayOfWeek = $state(0);
  let editRecurrenceTime = $state('12:30');
  let editRecurrenceEndDate = $state('');
  let createIsTemplate = $state(false);
  let createChannelId = $state('');
  let loadingTemplate = $state(false);
  let createSourceTemplateId = $state<string | null>(null);
  let dateParamProcessed = $state(false);
  
  // Validation state
  let validationErrors: string[] = $state([]);
  let isValidating = $state(false);
  let validationDebounceTimer: ReturnType<typeof setTimeout> | null = $state(null);
  let invalidVCGroupOrders: Record<number, boolean> = $state({});
  
  const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
  const allowedImageTypes = ['image/png', 'image/jpeg', 'image/webp'];
  const editFileInputId = 'edit-roster-media-input';

  let editImageFile = $state<File | null>(null);
  let editImagePreview = $state<string | null>(null);
  /** When set, user uploaded via ImageUploadZone (UploadThing); up to 4 URLs */
  let uploadThingMediaUrls = $state<string[]>([]);
  let removeImage = $state(false);
  let imageError = $state('');

  /** Sightengine genai: scanning or showing confirm dialog */
  let genCheckingMedia = $state(false);
  let showGenAiDialog = $state(false);
  let genAiDialogResults = $state<GenaiCheckResultRow[]>([]);
  /** When set, user must confirm before these UploadThing URLs are applied */
  let genAiPendingUrls = $state<string[] | null>(null);
  let genAiDialogFromFile = $state(false);
  let genaiAcceptedUrlsKey = $state('');
  let genaiAcceptedFileFingerprint = $state('');
  /** Avoid treating programmatic close after "Use anyway" as cancel */
  let genAiClosingSilently = $state(false);
  const GENAI_USE_ANYWAY_REQUIRED_CLICKS = 300;
  const GENAI_USE_ANYWAY_CLICK_COOLDOWN_MS = 500;
  /** 50% chance per dialog open: must spam "Use anyway" before accepting */
  let genAiUseAnywayChallenge = $state(false);
  let genAiUseAnywayClicks = $state(0);
  let genAiUseAnywayLocked = $state(false);
  let genAiUseAnywayLockTimer: ReturnType<typeof setTimeout> | null = null;
  let editFileName = $derived(
    uploadThingMediaUrls.length > 0
      ? `${uploadThingMediaUrls.length} image${uploadThingMediaUrls.length === 1 ? '' : 's'} (UploadThing)`
      : editImageFile
        ? editImageFile.name
        : removeImage
          ? 'No media selected'
          : rosterMediaUrls.length > 0
            ? `${rosterMediaUrls.length} current`
            : 'No media selected'
  );

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const commsEnabled = $derived.by(() => {
    const live = $liveGuildPermissionsStore;
    if (live && live.guildId === serverId) {
      return live.permissions.voiceCoordinationEnabled === true;
    }
    return data.permissions?.voiceCoordinationEnabled === true;
  });
  const basePath = $derived(`/u/${serverId}/roster`);

  // Autocomplete state (for showing ghost text)
  let showEditRosterNameAutocomplete = $state(false);
  let showEditRoleNameAutocomplete = $state<Record<string, boolean>>({});

  // Load historical data and extract suggestions (min 2 occurrences)
  const MIN_OCCURRENCES = 2;

  // Historical roster names (with count >= 2)
  const historicalRosterNames = $derived.by(() => {
    if (!serverId) return [];
    
    const nameCounts = new Map<string, number>();
    
    // Count from all rosters (linked, draft, template) - access store properties directly
    const allRosters = [
      ...($rosterStore.linkedRosters || []),
      ...($rosterStore.draftRosters || []),
      ...($rosterStore.templateRosters || [])
    ];
    
    allRosters.forEach((roster: any) => {
      if (roster?.name && roster.guildID === serverId) {
        const normalizedName = roster.name.trim();
        if (normalizedName && normalizedName !== editTitle.trim()) {
          nameCounts.set(normalizedName, (nameCounts.get(normalizedName) || 0) + 1);
        }
      }
    });
    
    // Also check archived rosters if available
    const archivedRosters = $rosterStore.archivedRosters || [];
    archivedRosters.forEach((roster: any) => {
      if (roster?.name && roster.guildID === serverId) {
        const normalizedName = roster.name.trim();
        if (normalizedName && normalizedName !== editTitle.trim()) {
          nameCounts.set(normalizedName, (nameCounts.get(normalizedName) || 0) + 1);
        }
      }
    });
    
    // Filter by minimum occurrences and sort by count (desc) then name
    return Array.from(nameCounts.entries())
      .filter(([, count]) => count >= MIN_OCCURRENCES)
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1]; // Higher count first
        return a[0].localeCompare(b[0]); // Then alphabetically
      })
      .map(([name]) => name);
  });

  // Historical role names (with count >= 2)
  const historicalRoleNames = $derived.by(() => {
    if (!serverId) return [];
    
    const roleNameCounts = new Map<string, number>();
    
    // Count from all rosters - access store properties directly
    const allRosters = [
      ...($rosterStore.linkedRosters || []),
      ...($rosterStore.draftRosters || []),
      ...($rosterStore.templateRosters || [])
    ];
    
    allRosters.forEach((roster: any) => {
      if (roster.guildID === serverId) {
        // Check vcGroups (primary structure)
        if (roster.vcGroups) {
          Object.values(roster.vcGroups).forEach((vcGroup: any) => {
            Object.values(vcGroup.roles || {}).forEach((role: any) => {
              if (role?.roleName) {
                const normalizedName = role.roleName.trim();
                if (normalizedName) {
                  roleNameCounts.set(normalizedName, (roleNameCounts.get(normalizedName) || 0) + 1);
                }
              }
              // Check sub-roles
              if (role.subRoles) {
                Object.values(role.subRoles).forEach((subRole: any) => {
                  if (subRole?.roleName) {
                    const normalizedName = subRole.roleName.trim();
                    if (normalizedName) {
                      roleNameCounts.set(normalizedName, (roleNameCounts.get(normalizedName) || 0) + 1);
                    }
                  }
                });
              }
            });
          });
        }
        // Fallback to old roles structure
        if (roster.roles) {
          Object.values(roster.roles).forEach((role: any) => {
            if (role?.roleName) {
              const normalizedName = role.roleName.trim();
              if (normalizedName) {
                roleNameCounts.set(normalizedName, (roleNameCounts.get(normalizedName) || 0) + 1);
              }
            }
          });
        }
      }
    });
    
    // Also check archived rosters
    const archivedRosters = $rosterStore.archivedRosters || [];
    archivedRosters.forEach((roster: any) => {
      if (roster.guildID === serverId) {
        // Check vcGroups
        if (roster.vcGroups) {
          Object.values(roster.vcGroups).forEach((vcGroup: any) => {
            Object.values(vcGroup.roles || {}).forEach((role: any) => {
              if (role?.roleName) {
                const normalizedName = role.roleName.trim();
                if (normalizedName) {
                  roleNameCounts.set(normalizedName, (roleNameCounts.get(normalizedName) || 0) + 1);
                }
              }
              if (role.subRoles) {
                Object.values(role.subRoles).forEach((subRole: any) => {
                  if (subRole?.roleName) {
                    const normalizedName = subRole.roleName.trim();
                    if (normalizedName) {
                      roleNameCounts.set(normalizedName, (roleNameCounts.get(normalizedName) || 0) + 1);
                    }
                  }
                });
              }
            });
          });
        }
        // Fallback to old roles
        if (roster.roles) {
          Object.values(roster.roles).forEach((role: any) => {
            if (role?.roleName) {
              const normalizedName = role.roleName.trim();
              if (normalizedName) {
                roleNameCounts.set(normalizedName, (roleNameCounts.get(normalizedName) || 0) + 1);
              }
            }
          });
        }
      }
    });
    
    // Filter by minimum occurrences and sort
    return Array.from(roleNameCounts.entries())
      .filter(([, count]) => count >= MIN_OCCURRENCES)
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0]);
      })
      .map(([name]) => name);
  });

  // Get best matching suggestion for roster name (for ghost text and completion)
  const editRosterNameSuggestion = $derived.by(() => {
    if (!editTitle.trim() || historicalRosterNames.length === 0) return null;
    const searchTerm = editTitle.toLowerCase();
    const matches = historicalRosterNames.filter(rosterName => 
      rosterName.toLowerCase().startsWith(searchTerm)
    );
    if (matches.length === 0) return null;
    // Return the full match (for correct capitalization)
    return matches[0];
  });

  // Get the completion part for display
  const editRosterNameSuggestionSuffix = $derived.by(() => {
    if (!editRosterNameSuggestion) return null;
    return editRosterNameSuggestion.substring(editTitle.length);
  });

  // Handle Tab key for roster name completion
  function handleEditRosterNameKeydown(event: KeyboardEvent) {
    if (event.key === 'Tab' || event.code === 'Tab') {
      const suggestion = editRosterNameSuggestion;
      if (suggestion) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        editTitle = suggestion; // Replace with full suggestion (correct capitalization)
        showEditRosterNameAutocomplete = false;
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      showEditRosterNameAutocomplete = false;
    }
  }

  // Validation - using string keys for vcGroups structure
  let invalidFields: Record<string, { maxMembers?: boolean; roleName?: boolean; bannedWord?: string; subRoleCapacity?: boolean; whitelistRole?: boolean; whitelistVcGroup?: boolean }> = $state({});

  // Error handling
  let errorMsg = $state('');
  /** True when save failed with CONFLICT (stale lastUpdated); show reload action. */
  let rosterSaveConflict = $state(false);
  
  // Banned words and whitelist state
  let bannedWords = $state<string[]>([]);
  let whitelistedRoleNames = $state<string[]>([]);
  let whitelistedVcGroupNames = $state<string[]>([]);
  let loadingBannedWords = $state(false);

  // Get available Discord roles and channels from server
  const serverRoles = $derived((data.server as any)?.roles || []);
  const textChannels = $derived((data.server as any)?.channels?.filter((c: any) => c.type === 0) || []);
  const voiceChannels = $derived((data.server as any)?.channels?.filter((c: any) => c.type === 2) || []);
  
  // Search state for each role's required roles selector (using string keys for vcGroups structure)
  let editRoleSearchTerms = $state<Record<string, string>>({});
  // Expanded state for each role's required roles selector (using string keys for vcGroups structure)
  let editRoleSelectorsExpanded = $state<Record<string, boolean>>({});

  // Check if a role name contains any banned words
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
  
  // Check if any roles contain banned words
  function hasRolesWithBannedWords(): boolean {
    for (const vcGroup of editVCGroups) {
      for (const role of Object.values(vcGroup.roles)) {
        if (containsBannedWord(role.roleName) !== null) return true;
        if (role.subRoles) {
          for (const subRole of Object.values(role.subRoles)) {
            if (containsBannedWord(subRole.roleName) !== null) return true;
          }
        }
      }
    }
    return false;
  }

  function violatesRoleNameWhitelist(roleName: string): boolean {
    if (whitelistedRoleNames.length === 0) return false;
    if (!roleName || !roleName.trim()) return true; /* empty "Select role..." is invalid when whitelist is set */
    const n = roleName.trim().toLowerCase();
    return !whitelistedRoleNames.some((w) => w?.trim().toLowerCase() === n);
  }

  function violatesVcGroupNameWhitelist(vcGroupName: string): boolean {
    if (whitelistedVcGroupNames.length === 0) return false;
    if (!vcGroupName || !vcGroupName.trim()) return true; /* empty "Select VC group..." is invalid when whitelist is set */
    const n = vcGroupName.trim().toLowerCase();
    return !whitelistedVcGroupNames.some((w) => w?.trim().toLowerCase() === n);
  }

  function hasWhitelistViolations(): boolean {
    for (const vcGroup of editVCGroups) {
      if (violatesVcGroupNameWhitelist(vcGroup.name)) return true;
      for (const role of Object.values(vcGroup.roles)) {
        if (violatesRoleNameWhitelist(role.roleName)) return true;
        if (role.subRoles) {
          for (const subRole of Object.values(role.subRoles)) {
            if (violatesRoleNameWhitelist(subRole.roleName)) return true;
          }
        }
      }
    }
    return false;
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
    const urls = fromState?.mediaUrls;
    rosterMediaUrls = Array.isArray(urls)
      ? urls.filter((u: any) => u && String(u).trim()).slice(0, 4)
      : (fromState?.mediaUrl || fromState?.imageUrl)
        ? [fromState.mediaUrl || fromState.imageUrl]
        : [];
    loadingRoster = false;
  }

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
        const urls = rosterData?.mediaUrls;
        rosterMediaUrls = Array.isArray(urls)
          ? urls.filter((u: any) => u && String(u).trim()).slice(0, 4)
          : (rosterData?.mediaUrl || rosterData?.imageUrl)
            ? [rosterData.mediaUrl || rosterData.imageUrl]
            : [];

      }
    } catch (error) {
      console.error('Error loading roster:', error);
    } finally {
      loadingRoster = false;
    }
  }

  async function reloadRosterAfterConflict() {
    rosterSaveConflict = false;
    errorMsg = '';
    await loadRosterData(true);
    if (localRoster) {
      initializeEditForm();
    }
  }

  let roster = $derived(localRoster as any);
  const isTemplateEditor = $derived(isCreateMode ? createIsTemplate : Boolean(roster?.template));
  const canCreateForm = $derived(
    editTitle.trim() !== '' &&
    editDescription.trim() !== '' &&
    editLocation.trim() !== '' &&
    (isTemplateEditor || editStartTime !== '') &&
    editDescription.length <= 500 &&
    Object.keys(invalidFields).length === 0 &&
    !hasRolesWithBannedWords() &&
    !hasWhitelistViolations() &&
    editVCGroups.length > 0 &&
    editVCGroups.some((vg) => Object.keys(vg.roles).length > 0)
  );

  // For exec hangar floating button: use edited start time if valid, else roster start time (Unix seconds)
  const hangarStartTimeSeconds = $derived.by(() => {
    if (editStartTime) {
      const t = new Date(editStartTime).getTime();
      if (!isNaN(t)) return Math.floor(t / 1000);
    }
    return roster?.startTime ?? null;
  });

  let canEdit = $derived(
    roster &&
    (
      data.canManageRoster === true ||
      (data.currentUserDiscordId && roster.ownerID === data.currentUserDiscordId)
    )
  );

  $effect(() => {
    if (!isCreateMode || dateParamProcessed) return;

    const url = page.url;
    const dateParam = url.searchParams.get('date');
    if (dateParam && (!editStartTime || editStartTime.trim() === '')) {
      try {
        const [year, month, day] = dateParam.split('-').map(Number);
        if (year && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
          editStartTime = `${String(year)}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T12:00`;
        }
      } catch (e) {
        console.error('Failed to parse date parameter:', e);
      } finally {
        dateParamProcessed = true;
      }
      return;
    }

    if (!dateParam) {
      dateParamProcessed = true;
    }
  });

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

  // Helper function to generate IDs
  function generateId(): string {
    return crypto.randomUUID().replace(/-/g, '').substring(0, 16);
  }

  function cloneRoleRecordWithNewIds(roles: Record<string, any> = {}, vcGroupName: string) {
    const newRoles: Record<string, any> = {};

    for (const role of Object.values(roles)) {
      const typedRole = role as any;
      const newRoleId = generateId();
      newRoles[newRoleId] = {
        ...typedRole,
        id: newRoleId,
        memberIDs: [],
        tentativeMemberIDs: [],
        leaderID: null,
        vcGroup: vcGroupName
      };

      if (typedRole.subRoles) {
        const newSubRoles: Record<string, any> = {};
        for (const subRole of Object.values(typedRole.subRoles)) {
          const typedSubRole = subRole as any;
          const newSubRoleId = generateId();
          newSubRoles[newSubRoleId] = {
            ...typedSubRole,
            id: newSubRoleId,
            memberIDs: [],
            tentativeMemberIDs: [],
            leaderID: null,
            vcGroup: vcGroupName
          };
        }
        newRoles[newRoleId].subRoles = newSubRoles;
      }
    }

    return newRoles;
  }

  function buildCreateVcGroupsFromSource(source: any) {
    if (source?.vcGroups) {
      return Object.values(source.vcGroups)
        .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
        .map((vcGroup: any) => ({
          id: generateId(),
          name: vcGroup.name,
          order: vcGroup.order || 0,
          pttEnabled: Boolean(vcGroup.pttEnabled),
          roles: cloneRoleRecordWithNewIds(vcGroup.roles || {}, vcGroup.name)
        }));
    }

    if (source?.roles) {
      const rolesList = Object.values(source.roles).filter((r: any) => r.id !== 'none');
      if (rolesList.length > 0) {
        return [{
          id: generateId(),
          name: 'Default Group',
          order: 0,
          pttEnabled: false,
          roles: Object.fromEntries(rolesList.map((role: any) => {
            const newRoleId = generateId();
            return [newRoleId, {
              ...role,
              id: newRoleId,
              memberIDs: [],
              tentativeMemberIDs: [],
              leaderID: null,
              requiredRoleIds: role.requiredRoleIds || [],
              subRoles: role.subRoles || null,
              allowOverflow: role.allowOverflow || false,
              maxOverflowRoles: role.maxOverflowRoles || 0,
              requiredFirstSubRoleId: role.requiredFirstSubRoleId || null,
              baseRoleId: null
            }];
          }))
        }];
      }
    }

    return [{
      id: generateId(),
      name: 'Default Group',
      order: 0,
      pttEnabled: false,
      roles: {
        [generateId()]: {
          id: generateId(),
          roleName: '',
          maxMembers: 1,
          memberIDs: [],
          tentativeMemberIDs: [],
          leaderID: null,
          vcID: null,
          vcGroup: 'Default Group',
          requiredRoleIds: [],
          subRoles: null,
          allowOverflow: false,
          maxOverflowRoles: 0,
          requiredFirstSubRoleId: null,
          baseRoleId: null
        }
      }
    }];
  }

  function applyCreateSource(source: any) {
    createSourceTemplateId = source?.template === true ? source.snowflakeID ?? null : null;
    editTitle = source?.name || '';
    editDescription = source?.description || '';
    editLocation = source?.rondevous || '';
    editTagsArray = source?.tags && Array.isArray(source.tags) ? [...source.tags] : [];
    editReadyTimeOffset = source?.readyTimeOffset !== null && source?.readyTimeOffset !== undefined
      ? source.readyTimeOffset.toString()
      : '30';

    resetImageSelection();
    removeImage = false;
    imageError = '';
    rosterMediaUrls = Array.isArray(source?.mediaUrls)
      ? source.mediaUrls.filter((u: any) => u && String(u).trim()).slice(0, 4)
      : (source?.mediaUrl || source?.imageUrl)
        ? [source.mediaUrl || source.imageUrl]
        : [];

    editVCGroups = buildCreateVcGroupsFromSource(source);
    editVoice = inheritVoicePolicy(source?.voiceCoordination, Object.values(source?.vcGroups ?? {}) as { id: string; order?: number }[], editVCGroups);
  }

  function buildRecurrencePayload(dayOfWeek: number, time: string, endDate: string) {
    const [localHour, localMinute] = time.split(':').map((n) => parseInt(n));
    const today = new Date();
    const currentDay = today.getDay();
    const targetDay = dayOfWeek;
    const daysUntilTarget = (targetDay - currentDay + 7) % 7;
    const targetDate = new Date(today);
    targetDate.setDate(today.getDate() + daysUntilTarget);
    targetDate.setHours(localHour, localMinute, 0, 0);

    return {
      dayOfWeek: targetDate.getUTCDay(),
      hour: targetDate.getUTCHours(),
      minute: targetDate.getUTCMinutes(),
      endDate: endDate ? Math.floor(new Date(endDate).getTime() / 1000) : null,
      enabled: true
    };
  }

  // Helper function to convert vcGroups Record to Array for editing
  function vcGroupsToArray(vcGroups: Record<string, any> | undefined): Array<{ id: string; name: string; order: number; pttEnabled?: boolean; roles: Record<string, any> }> {
    if (!vcGroups) return [];
    return Object.values(vcGroups)
      .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
      .map((vcGroup: any) => ({
        id: vcGroup.id,
        name: vcGroup.name,
        order: vcGroup.order || 0,
        pttEnabled: Boolean(vcGroup.pttEnabled),
        roles: vcGroup.roles || {}
      }));
  }

  // Helper function to convert vcGroups Array back to Record for API
  function vcGroupsArrayToRecord(
    vcGroupsArray: Array<{ id: string; name: string; order: number; pttEnabled?: boolean; roles: Record<string, any> }>,
    options?: { omitMembership?: boolean }
  ): Record<string, any> {
    const omitMembership = options?.omitMembership === true;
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
          leaderID: omitMembership ? null : role.leaderID,
          memberIDs: omitMembership ? [] : [...(role.memberIDs || [])],
          tentativeMemberIDs: omitMembership ? [] : [...(role.tentativeMemberIDs || [])],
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
              leaderID: omitMembership ? null : subRole.leaderID,
              memberIDs: omitMembership ? [] : [...(subRole.memberIDs || [])],
              tentativeMemberIDs: omitMembership ? [] : [...(subRole.tentativeMemberIDs || [])],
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
        pttEnabled: Boolean(vcGroup.pttEnabled),
        roles: cleanedRoles
      };
    }
    
    return result;
  }

  // Initialize edit form from roster data
  function initializeEditForm() {
    if (!roster) return;
    
    editVoice = roster.voiceCoordination ? structuredClone(roster.voiceCoordination) : null;
    editTitle = roster.name;
    editDescription = roster.description || '';
    editLocation = roster.rondevous || '';
    editTagsArray = roster.tags && Array.isArray(roster.tags) ? [...roster.tags] : [];
    editStartTime = roster.startTime ? toLocalInputValue(roster.startTime) : '';
    editReadyTimeOffset = roster.readyTimeOffset !== null && roster.readyTimeOffset !== undefined ? roster.readyTimeOffset.toString() : '30';
    
    // Load vcGroups structure (backend handles migration from roles)
    editVCGroups = vcGroupsToArray(roster.vcGroups);
    
    // If no vcGroups but has roles (shouldn't happen with backend migration, but handle gracefully)
    if (editVCGroups.length === 0 && roster.roles) {
      // Create a default VC Group from existing roles
      const roles = Object.values(roster.roles).filter((role: any) => role.id !== 'none');
      if (roles.length > 0) {
        editVCGroups = [{
          id: generateId(),
          name: 'Default Group',
          order: 0,
          pttEnabled: false,
          roles: Object.fromEntries(roles.map((r: any) => [r.id, {
            ...r,
            requiredRoleIds: r.requiredRoleIds || [],
            tentativeMemberIDs: r.tentativeMemberIDs || [],
            subRoles: r.subRoles || null,
            allowOverflow: r.allowOverflow || false,
            maxOverflowRoles: r.maxOverflowRoles || 0,
            requiredFirstSubRoleId: r.requiredFirstSubRoleId || null,
            baseRoleId: r.baseRoleId || null
          }]))
        }];
      }
    }
    
    // Load recurrence data if it exists
    if (roster.recurrence) {
      editEnableRecurrence = roster.recurrence.enabled || false;
      editRecurrenceEndDate = roster.recurrence.endDate ? toLocalInputValue(roster.recurrence.endDate) : '';
      
      // Convert UTC day/hour/minute to local time for display
      const utcDay = roster.recurrence.dayOfWeek || 0;
      const utcHour = roster.recurrence.hour || 0;
      const utcMinute = roster.recurrence.minute || 30;
      
      // Create a date with the target UTC day/hour/minute
      // Use a known reference: Jan 1, 2024 was a Monday (UTC day 1)
      // Calculate which date has the target UTC day of week
      const referenceDate = new Date(Date.UTC(2024, 0, 1)); // Jan 1, 2024 (Monday = 1)
      const referenceUTCDay = referenceDate.getUTCDay(); // 1 = Monday
      
      // Calculate offset to reach target UTC day
      let dayOffset = (utcDay - referenceUTCDay + 7) % 7;
      if (dayOffset === 0 && utcDay !== referenceUTCDay) {
        dayOffset = 7;
      }
      
      // Create date with target UTC day/hour/minute using Date.UTC
      const utcTimestamp = Date.UTC(2024, 0, 1 + dayOffset, utcHour, utcMinute, 0, 0);
      const localDate = new Date(utcTimestamp);
      
      // Get local day and time
      editRecurrenceDayOfWeek = localDate.getDay();
      const localHour = localDate.getHours();
      const localMinute = localDate.getMinutes();
      editRecurrenceTime = `${String(localHour).padStart(2, '0')}:${String(localMinute).padStart(2, '0')}`;
    }
    
    errorMsg = '';
    resetImageSelection();
    removeImage = false;
    imageError = '';
  }

  function cancelEdit() {
    if (isCreateMode) {
      goto(`${basePath}/list`);
      return;
    }

    goto(`${basePath}/${roster.snowflakeID}`);
  }

  // VC Group management
  function addVCGroup() {
    editVCGroups = addVcGroup(editVCGroups, generateId);
  }

  function deleteVCGroup(vcGroupIdx: number) {
    editVCGroups = deleteVcGroup(editVCGroups, vcGroupIdx);
  }

  function addRole(vcGroupIdx: number) {
    const nextGroups = addRoleToVcGroup(editVCGroups, vcGroupIdx, generateId);
    if (nextGroups) {
      editVCGroups = nextGroups;
    }
  }

  function deleteRole(vcGroupIdx: number, roleId: string) {
    const nextGroups = deleteRoleFromVcGroup(editVCGroups, vcGroupIdx, roleId);
    if (nextGroups) {
      editVCGroups = nextGroups;
    }
  }

  function addSubRole(vcGroupIdx: number, roleId: string) {
    const nextGroups = addSubRoleToVcGroup(editVCGroups, vcGroupIdx, roleId, generateId);
    if (nextGroups) {
      editVCGroups = nextGroups;
    }
  }

  function deleteSubRole(vcGroupIdx: number, roleId: string, subRoleId: string) {
    const nextGroups = deleteSubRoleFromVcGroup(editVCGroups, vcGroupIdx, roleId, subRoleId);
    if (nextGroups) {
      editVCGroups = nextGroups;
    }
  }

  function handleMoveVCGroup(vgIdx: number, direction: 'up' | 'down') {
    const nextGroups = moveVcGroup(editVCGroups, vgIdx, direction);
    if (nextGroups) {
      editVCGroups = nextGroups;
    }
  }

  function handleUpdateRole(vgIdx: number, roleId: string, updates: Record<string, any>) {
    const result = updateRoleInVcGroups(editVCGroups, vgIdx, roleId, updates);
    if (!result) return;

    skipNextValidation = true;
    editVCGroups = result.vcGroups;
  }

  function handleMoveRole(vgIdx: number, roleId: string, direction: 'up' | 'down') {
    const nextGroups = moveRoleInVcGroups(editVCGroups, vgIdx, roleId, direction);
    if (nextGroups) {
      editVCGroups = nextGroups;
    }
  }

  function handleMoveRoleToVcGroup(fromVgIdx: number, roleId: string, toVgIdx: number) {
    const nextGroups = moveRoleToVcGroup(editVCGroups, fromVgIdx, roleId, toVgIdx);
    if (nextGroups) {
      editVCGroups = nextGroups;
    }
  }

  function handleUpdateSubRole(vgIdx: number, roleId: string, subRoleId: string, updates: Record<string, any>) {
    const result = updateSubRoleInVcGroups(editVCGroups, vgIdx, roleId, subRoleId, updates);
    if (!result) return;

    const newHash = JSON.stringify(result.vcGroups);
    lastVCGroupsHash = newHash;
    skipNextValidation = true;
    editVCGroups = result.vcGroups;
  }

  function handleMoveSubRole(vgIdx: number, roleId: string, subRoleId: string, direction: 'up' | 'down') {
    const nextGroups = moveSubRoleInVcGroups(editVCGroups, vgIdx, roleId, subRoleId, direction);
    if (nextGroups) {
      editVCGroups = nextGroups;
    }
  }

  function handleToggleRequiredRole(key: string, discordRoleId: string, checked: boolean) {
    const nextGroups = toggleRequiredRoleInVcGroups(editVCGroups, key, discordRoleId, checked);
    if (nextGroups) {
      editVCGroups = nextGroups;
    }
  }

  function clearImagePreview() {
    if (editImagePreview) {
      URL.revokeObjectURL(editImagePreview);
    }
    editImagePreview = null;
  }

  function resetImageSelection() {
    clearImagePreview();
    editImageFile = null;
    uploadThingMediaUrls = [];
    genaiAcceptedUrlsKey = '';
    genaiAcceptedFileFingerprint = '';
    const input = document.getElementById(editFileInputId) as HTMLInputElement | null;
    if (input) {
      input.value = '';
    }
  }

  function resetGenAiUseAnywayChallenge() {
    genAiUseAnywayClicks = 0;
    genAiUseAnywayLocked = false;
    genAiUseAnywayChallenge = false;
    if (genAiUseAnywayLockTimer) {
      clearTimeout(genAiUseAnywayLockTimer);
      genAiUseAnywayLockTimer = null;
    }
  }

  function openGenAiDialog() {
    resetGenAiUseAnywayChallenge();
    genAiUseAnywayChallenge = Math.random() < 0.5;
    showGenAiDialog = true;
  }

  function declineGenAiDialog() {
    showGenAiDialog = false;
    genAiDialogResults = [];
    genAiPendingUrls = null;
    genAiDialogFromFile = false;
    resetGenAiUseAnywayChallenge();
    resetImageSelection();
  }

  function handleUseAnywayClick() {
    if (genAiUseAnywayLocked) return;

    if (!genAiUseAnywayChallenge) {
      confirmGenAiDialog();
      return;
    }

    genAiUseAnywayClicks += 1;
    genAiUseAnywayLocked = true;
    if (genAiUseAnywayLockTimer) clearTimeout(genAiUseAnywayLockTimer);
    genAiUseAnywayLockTimer = setTimeout(() => {
      genAiUseAnywayLocked = false;
      genAiUseAnywayLockTimer = null;
    }, GENAI_USE_ANYWAY_CLICK_COOLDOWN_MS);

    if (genAiUseAnywayClicks >= GENAI_USE_ANYWAY_REQUIRED_CLICKS) {
      if (genAiUseAnywayLockTimer) {
        clearTimeout(genAiUseAnywayLockTimer);
        genAiUseAnywayLockTimer = null;
      }
      genAiUseAnywayLocked = false;
      confirmGenAiDialog();
    }
  }

  function confirmGenAiDialog() {
    if (genAiPendingUrls && genAiPendingUrls.length > 0) {
      uploadThingMediaUrls = genAiPendingUrls;
      genaiAcceptedUrlsKey = urlsFingerprint(genAiPendingUrls);
    } else if (genAiDialogFromFile && editImageFile) {
      genaiAcceptedFileFingerprint = fileFingerprint(editImageFile);
    }
    genAiClosingSilently = true;
    showGenAiDialog = false;
    genAiDialogResults = [];
    genAiPendingUrls = null;
    genAiDialogFromFile = false;
    removeImage = false;
    imageError = '';
    resetGenAiUseAnywayChallenge();
    queueMicrotask(() => {
      genAiClosingSilently = false;
    });
  }

  function handleGenAiOpenChange(open: boolean) {
    if (open) return;
    if (genAiClosingSilently) return;
    declineGenAiDialog();
  }

  async function checkLocalFileAfterPick(file: File, previewUrl: string) {
    if (filenameSuggestsAiGenerated(file.name)) {
      editImageFile = file;
      editImagePreview = previewUrl;
      genAiDialogFromFile = true;
      genAiPendingUrls = null;
      genAiDialogResults = [{ url: file.name, ai_generated: 1, flagged: true }];
      openGenAiDialog();
      return;
    }

    genCheckingMedia = true;
    try {
      const data = await postGenaiCheckFile(file);
      if ('disabled' in data && data.disabled) {
        editImageFile = file;
        editImagePreview = previewUrl;
        return;
      }
      if (isGenaiRateLimited(data)) {
        toast.warning(`Image check hit a rate limit${data.retryAfterMs ? ` — try again in ~${Math.ceil(data.retryAfterMs / 1000)}s.` : '.'} Using your selection.`);
        editImageFile = file;
        editImagePreview = previewUrl;
        return;
      }
      const flagged = data.results?.some((r) => r.flagged) ?? false;
      const fp = fileFingerprint(file);
      if (flagged && fp !== genaiAcceptedFileFingerprint) {
        editImageFile = file;
        editImagePreview = previewUrl;
        genAiDialogFromFile = true;
        genAiPendingUrls = null;
        genAiDialogResults = data.results ?? [];
        openGenAiDialog();
        return;
      }
      editImageFile = file;
      editImagePreview = previewUrl;
    } catch (e) {
      console.warn('GenAI check failed', e);
      toast.warning('Could not verify image; you can still use it.');
      editImageFile = file;
      editImagePreview = previewUrl;
    } finally {
      genCheckingMedia = false;
    }
  }

  function handleEditImageChange(event: Event) {
    imageError = '';
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    if (!file) {
      resetImageSelection();
      return;
    }

    if (!allowedImageTypes.includes(file.type)) {
      imageError = 'Unsupported file type. Please upload a PNG, JPG, or WebP image.';
      input.value = '';
      resetImageSelection();
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      imageError = 'Image is too large. Max size is 5 MB.';
      input.value = '';
      resetImageSelection();
      return;
    }

    resetImageSelection();
    uploadThingMediaUrls = [];
    removeImage = false;

    const previewUrl = URL.createObjectURL(file);
    void checkLocalFileAfterPick(file, previewUrl);
  }

  async function onRosterMediaUploaded(files: { ufsUrl: string; name?: string }[]) {
    if (files.length === 0) return;
    clearImagePreview();
    editImageFile = null;
    const urls = files.map((f) => f.ufsUrl).slice(0, 4);

    if (files.some((f) => filenameSuggestsAiGenerated(f.name ?? ''))) {
      genAiPendingUrls = urls;
      genAiDialogFromFile = false;
      genAiDialogResults = urls.map((url) => ({
        url,
        ai_generated: 1,
        flagged: true
      }));
      openGenAiDialog();
      return;
    }

    genCheckingMedia = true;
    try {
      const data = await postGenaiCheckUrls(urls);
      if ('disabled' in data && data.disabled) {
        uploadThingMediaUrls = urls;
        removeImage = false;
        imageError = '';
        return;
      }
      if (isGenaiRateLimited(data)) {
        toast.warning(`Image check hit a rate limit${data.retryAfterMs ? ` — try again in ~${Math.ceil(data.retryAfterMs / 1000)}s.` : '.'} Using your selection.`);
        uploadThingMediaUrls = urls;
        removeImage = false;
        imageError = '';
        return;
      }
      const key = urlsFingerprint(urls);
      const flagged = data.results?.some((r) => r.flagged) ?? false;
      if (flagged && key !== genaiAcceptedUrlsKey) {
        genAiPendingUrls = urls;
        genAiDialogFromFile = false;
        genAiDialogResults = data.results ?? [];
        openGenAiDialog();
        return;
      }
      uploadThingMediaUrls = urls;
      removeImage = false;
      imageError = '';
    } catch (e) {
      console.warn('GenAI check failed', e);
      toast.warning('Could not verify images; continuing with your selection.');
      uploadThingMediaUrls = urls;
      removeImage = false;
      imageError = '';
    } finally {
      genCheckingMedia = false;
    }
  }

  async function uploadRosterMediaFile(file: File, rosterId?: string) {
    throw new Error('Legacy media upload endpoint is disabled. Use the Upload widget.');
  }

  // Collab sync: receive remote updates for structured fields and debounced send
  const COLLAB_DEBOUNCE_MS = 400;
  const ENTITY_TYPE = 'roster';
  let collabSendTimers: Record<string, ReturnType<typeof setTimeout>> = {};
  let collabLastSent: Record<string, string> = {};
  /** Last remote content we applied per field – skip re-apply when same (avoids overwriting local edits when store re-emits on cursor). */
  let collabLastApplied: Record<string, string> = {};
  let collabUnsubs: (() => void)[] = [];
  let wsEventUnsub: (() => void) | null = null;

  // Collab highlight: which non-typing fields have another user's cursor (VC groups, start time, etc.)
  let collabCursorMap = $state<Map<string, CursorEntry[]>>(new Map());
  $effect(() => {
    if (isCreateMode) {
      collabCursorMap = new Map();
      return;
    }
    const rosterId = data.rosterId;
    if (!rosterId) return;
    const store = collabCursors(ENTITY_TYPE, rosterId);
    const unsub = store.subscribe((v) => {
      collabCursorMap = v ?? new Map();
    });
    return () => unsub();
  });
  /** For each field, the first other user's id who has cursor there (for highlight color). */
  const fieldToRemoteUserId = $derived.by(() => {
    const map = collabCursorMap;
    const out: Record<string, string> = {};
    const current = (data as any).currentUserDiscordId;
    for (const [userId, entries] of map) {
      if (userId === current) continue;
      for (const e of entries) {
        if (e?.field && out[e.field] == null) out[e.field] = userId;
      }
    }
    return out;
  });

  /** Set of field names that have a remote cursor (for any code that still references this). */
  const fieldsWithRemoteCursor = $derived(new Set(Object.keys(fieldToRemoteUserId)));

  /** For vcGroups field: which VC group/role another user has focused (for sidebar highlight). */
  const vcGroupsRemoteHighlight = $derived.by(() => {
    const map = collabCursorMap;
    const current = (data as any).currentUserDiscordId;
    for (const [userId, entries] of map) {
      if (userId === current) continue;
      for (const e of entries) {
        if (e?.field === 'vcGroups') {
          const ctx = e.context;
          const vcGroupIndex = ctx?.vcGroupIndex != null ? Number(ctx.vcGroupIndex) : 0;
          const roleId = ctx?.roleId != null ? String(ctx.roleId) : undefined;
          return { userId, vcGroupIndex, roleId };
        }
      }
    }
    return null;
  });

  $effect(() => {
    const h = vcGroupsRemoteHighlight;
    const map = collabCursorMap;
    const vcEntries = [];
    for (const [uid, entries] of map) {
      for (const e of entries) {
        if (e?.field === 'vcGroups') vcEntries.push({ mapUserId: uid, entry: e });
      }
    }
    console.debug('[Collab VC] vcGroupsRemoteHighlight / cursor map', {
      vcGroupsRemoteHighlight: h,
      vcGroupsCursorEntries: vcEntries,
      cursorMapSize: map.size,
    });
  });

  function reportCollabCursor(field: string) {
    const apiBaseUrl = (data as any).apiBaseUrl ?? '';
    const rosterId = data.rosterId;
    if (!apiBaseUrl || !rosterId) return;
    try {
      const ws = getWSClient(apiBaseUrl);
      if (ws.isConnected()) ws.updateCursor(ENTITY_TYPE, rosterId, field, 0, 0, 0);
    } catch (_) {}
  }

  function reportCollabCursorVcGroups(vcGroupIndex: number, roleId?: string) {
    const apiBaseUrl = (data as any).apiBaseUrl ?? '';
    const rosterId = data.rosterId;
    if (!apiBaseUrl || !rosterId) return;
    try {
      const ws = getWSClient(apiBaseUrl);
      if (ws.isConnected()) {
        const context = { vcGroupIndex, ...(roleId != null ? { roleId } : {}) };
        ws.updateCursor(ENTITY_TYPE, rosterId, 'vcGroups', vcGroupIndex, roleId ? 1 : 0, 0, context);
        console.debug('[Collab VC] Sent cursor vcGroups', { vcGroupIndex, roleId, context });
      }
    } catch (e) {
      console.debug('[Collab VC] reportCollabCursorVcGroups error', e);
    }
  }

  function sendCollabField(field: string, content: string) {
    if (collabLastSent[field] === content) return;
    collabLastSent[field] = content;
    const apiBaseUrl = (data as any).apiBaseUrl ?? '';
    const rosterId = data.rosterId;
    if (!apiBaseUrl || !rosterId) return;
    try {
      const ws = getWSClient(apiBaseUrl);
      if (ws.isConnected()) ws.updateContent(ENTITY_TYPE, rosterId, field, content);
    } catch (_) {}
  }

  function scheduleCollabSend(field: string, getContent: () => string) {
    if (collabSendTimers[field]) clearTimeout(collabSendTimers[field]);
    collabSendTimers[field] = setTimeout(() => {
      collabSendTimers[field] = null as unknown as ReturnType<typeof setTimeout>;
      const content = getContent();
      if (collabLastSent[field] === content) return;
      collabLastSent[field] = content;
      const apiBaseUrl = (data as any).apiBaseUrl ?? '';
      const rosterId = data.rosterId;
      if (!apiBaseUrl || !rosterId) return;
      try {
        const ws = getWSClient(apiBaseUrl);
        if (ws.isConnected()) ws.updateContent(ENTITY_TYPE, rosterId, field, content);
      } catch (_) {}
    }, COLLAB_DEBOUNCE_MS);
  }

  // Debounced collab send when form state changes (so others see updates)
  $effect(() => {
    if (!roster?.snowflakeID || !data.rosterId) return;
    editTagsArray;
    scheduleCollabSend('tags', () => JSON.stringify(editTagsArray));
  });
  $effect(() => {
    if (!roster?.snowflakeID || !data.rosterId) return;
    editVCGroups;
    scheduleCollabSend('vcGroups', () => JSON.stringify(editVCGroups));
  });
  $effect(() => {
    if (!roster?.snowflakeID || !data.rosterId) return;
    const urls = removeImage ? [] : (uploadThingMediaUrls.length > 0 ? uploadThingMediaUrls : rosterMediaUrls);
    scheduleCollabSend('mediaUrls', () => JSON.stringify(urls));
  });
  $effect(() => {
    if (!roster?.snowflakeID || !data.rosterId) return;
    editStartTime;
    scheduleCollabSend('startTime', () => editStartTime);
  });
  $effect(() => {
    if (!roster?.snowflakeID || !data.rosterId) return;
    editReadyTimeOffset;
    scheduleCollabSend('readyTimeOffset', () => editReadyTimeOffset);
  });
  $effect(() => {
    if (!roster?.snowflakeID || !data.rosterId) return;
    editEnableRecurrence;
    editRecurrenceDayOfWeek;
    editRecurrenceTime;
    editRecurrenceEndDate;
    scheduleCollabSend('recurrence', () =>
      JSON.stringify({
        enabled: editEnableRecurrence,
        dayOfWeek: editRecurrenceDayOfWeek,
        time: editRecurrenceTime,
        endDate: editRecurrenceEndDate
      })
    );
  });

  onDestroy(() => {
    clearImagePreview();
    collabUnsubs.forEach((u) => u());
    Object.values(collabSendTimers).forEach((t) => t && clearTimeout(t));
    wsEventUnsub?.();
  });

  function triggerEditFileSelect() {
    if (saving) return;
    const input = document.getElementById(editFileInputId) as HTMLInputElement | null;
    input?.click();
  }

  function handleEditMediaKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      triggerEditFileSelect();
    }
  }

  // Validation
  function validateVCGroups(): boolean {
    const fields: Record<string, { maxMembers?: boolean; roleName?: boolean; bannedWord?: string; subRoleCapacity?: boolean; whitelistRole?: boolean; whitelistVcGroup?: boolean }> = {};
    const vcGroupOrderErrors: Record<number, boolean> = {};
    let hasErrors = false;

    // Check for duplicate order values
    const orderCounts: Record<number, number[]> = {};
    for (let vgIdx = 0; vgIdx < editVCGroups.length; vgIdx++) {
      const order = editVCGroups[vgIdx].order || 0;
      if (!orderCounts[order]) {
        orderCounts[order] = [];
      }
      orderCounts[order].push(vgIdx);
    }
    
    // Mark groups with duplicate orders
    for (const [order, indices] of Object.entries(orderCounts)) {
      if (indices.length > 1) {
        hasErrors = true;
        indices.forEach(vgIdx => {
          vcGroupOrderErrors[vgIdx] = true;
        });
      }
    }
    
    invalidVCGroupOrders = vcGroupOrderErrors;

    for (let vgIdx = 0; vgIdx < editVCGroups.length; vgIdx++) {
      const vcGroup = editVCGroups[vgIdx];
      if (!vcGroup.name || vcGroup.name.trim() === '') {
        hasErrors = true;
        fields[`vcgroup-${vgIdx}`] = { whitelistVcGroup: true };
      } else {
        const whitelistVcGroup = violatesVcGroupNameWhitelist(vcGroup.name);
        if (whitelistVcGroup) {
          fields[`vcgroup-${vgIdx}`] = { whitelistVcGroup: true };
          hasErrors = true;
        }
      }

      for (const [roleId, role] of Object.entries(vcGroup.roles)) {
        const key = `${vgIdx}-${roleId}`;
        const maxMembersInvalid = !Number.isInteger(Number(role.maxMembers)) || role.maxMembers < 0;
        const roleNameInvalid = !role.roleName || role.roleName.trim() === '';
        const bannedWord = containsBannedWord(role.roleName);
        const whitelistRole = violatesRoleNameWhitelist(role.roleName);

        // Validate sub-roles capacity sum equals parent capacity
                    let subRoleCapacityInvalid = false;
                    if (role.subRoles && Object.keys(role.subRoles).length > 0) {
                      const hasUnlimited = Object.values(role.subRoles).some((sr: any) => sr.maxMembers <= 0);
                      const expectedParentMax = hasUnlimited ? 0 : Object.values(role.subRoles).reduce((sum: number, subRole: any) => sum + (subRole.maxMembers || 0), 0);
                      if (expectedParentMax !== role.maxMembers) {
                        subRoleCapacityInvalid = true;
                      }
          // Roles with sub-roles cannot have direct members
          if (role.memberIDs && role.memberIDs.length > 0) {
            hasErrors = true;
          }
          // Roles with sub-roles cannot have Discord role requirements
          if (role.requiredRoleIds && role.requiredRoleIds.length > 0) {
            hasErrors = true;
          }
        }

        if (maxMembersInvalid || roleNameInvalid || bannedWord || subRoleCapacityInvalid || whitelistRole) {
          fields[key] = {
            maxMembers: maxMembersInvalid,
            roleName: roleNameInvalid,
            bannedWord: bannedWord || undefined,
            subRoleCapacity: subRoleCapacityInvalid,
            whitelistRole: whitelistRole || undefined
          };
          hasErrors = true;
        }

        // Validate sub-roles
        if (role.subRoles) {
          for (const [subRoleId, subRole] of Object.entries(role.subRoles)) {
            const subKey = `${vgIdx}-${roleId}-${subRoleId}`;
            const subMaxMembersInvalid = !Number.isInteger(Number(subRole.maxMembers)) || subRole.maxMembers < 0;
            const subRoleNameInvalid = !subRole.roleName || subRole.roleName.trim() === '';
            const subBannedWord = containsBannedWord(subRole.roleName);
            const subWhitelistRole = violatesRoleNameWhitelist(subRole.roleName);

            if (subMaxMembersInvalid || subRoleNameInvalid || subBannedWord || subWhitelistRole) {
              fields[subKey] = {
                maxMembers: subMaxMembersInvalid,
                roleName: subRoleNameInvalid,
                bannedWord: subBannedWord || undefined,
                whitelistRole: subWhitelistRole || undefined
              };
              hasErrors = true;
            }
          }
        }
      }
    }

    const roleLimitError = validateRosterRoleLimits(editVCGroups);
    if (roleLimitError) {
      fields['roster-role-limits'] = { roleLimits: roleLimitError };
      hasErrors = true;
    }

    invalidFields = fields;
    return hasErrors;
  }

  // Keep invalidFields (and whitelist/banned-word highlights) in sync while editing
  $effect(() => {
    if (editVCGroups?.length || whitelistedRoleNames.length || whitelistedVcGroupNames.length) {
      validateVCGroups();
    }
  });

  let hasValidationErrors = $derived(Object.keys(invalidFields).length > 0);

  // Debounced validation - runs 2s after any change to editVCGroups
  async function debouncedValidate() {
    if (!roster || !editVCGroups || editVCGroups.length === 0) return;
    
    // Clear existing timer
    if (validationDebounceTimer) {
      clearTimeout(validationDebounceTimer);
    }
    
    // Set new timer
    validationDebounceTimer = setTimeout(async () => {
      if (!roster || !editVCGroups || editVCGroups.length === 0) return;
      
      isValidating = true;
      try {
        const hasErrors = validateVCGroups();
        if (!hasErrors) {
          validationErrors = [];
        }
      } catch (error) {
        console.error('Error during debounced validation:', error);
        // Don't show errors for debounced validation failures
      } finally {
        isValidating = false;
      }
    }, 2000);
  }

  // Watch for changes to editVCGroups and trigger debounced validation
  let lastVCGroupsHash = $state('');
  let skipNextValidation = $state(false);
  
  $effect(() => {
    // Skip validation if flag is set
    if (skipNextValidation) {
      skipNextValidation = false;
      // Update hash to match current state so next change triggers validation
      try {
        lastVCGroupsHash = JSON.stringify(editVCGroups);
      } catch (e) {
        console.error('[Validation Effect] Error updating hash', e);
      }
      return;
    }
    
    if (!editVCGroups || !roster) {
      // Clear timer if we exit edit mode
      if (validationDebounceTimer) {
        clearTimeout(validationDebounceTimer);
        validationDebounceTimer = null;
      }
      return;
    }
    
    // Create a hash of the current state to detect changes
    try {
      const currentHash = JSON.stringify(editVCGroups);
      
      // Only trigger if the hash changed
      if (currentHash !== lastVCGroupsHash) {
        lastVCGroupsHash = currentHash;
        debouncedValidate();
      }
    } catch (hashError) {
      console.error('[Validation Effect] Error creating hash', hashError);
    }
    
    // Cleanup on unmount
    return () => {
      if (validationDebounceTimer) {
        clearTimeout(validationDebounceTimer);
      }
    };
  });

  // Save changes via API
  async function saveChanges() {
    if (isCreateMode) {
      if (!canCreate) {
        toast.error('You do not have permission to create rosters in this server.');
        return;
      }

      const hasInvalid = validateVCGroups();
      if (hasInvalid) {
        toast.error(validateRosterRoleLimits(editVCGroups) ?? 'Please fix all highlighted errors before creating.');
        return;
      }

      if (!canCreateForm || saving) return;

      saving = true;
      validationErrors = [];
      try {
        let mediaUrls = removeImage ? [] : rosterMediaUrls.slice(0, 4);

        if (uploadThingMediaUrls.length > 0) {
          mediaUrls = uploadThingMediaUrls;
        } else if (editImageFile) {
          try {
            const url = await uploadRosterMediaFile(editImageFile);
            mediaUrls = [url];
          } catch (uploadError) {
            console.error('Roster media upload failed:', uploadError);
            imageError = 'Legacy media upload is unavailable. Use the upload widget instead.';
            mediaUrls = [];
          }
        }

        const recurrence = createIsTemplate && editEnableRecurrence
          ? buildRecurrencePayload(editRecurrenceDayOfWeek, editRecurrenceTime, editRecurrenceEndDate)
          : null;
        const rosterId = generateId();
        const rosterPayload = {
          channelID: createChannelId || null,
          guildID: serverId,
          messageID: null,
          ownerID: data.currentUserDiscordId,
          owner: {
            avatar_url: data.userImage,
            user_name: data.userName,
            valid: true,
            version: 1,
            object_id: data.currentUserDiscordId,
            object_name: data.userName,
            type: 'MEMBER'
          },
          name: editTitle.trim(),
          description: editDescription.trim(),
          startTime: (createIsTemplate || !editStartTime) ? null : Math.floor(new Date(editStartTime).getTime() / 1000),
          readyTimeOffset: editReadyTimeOffset ? parseInt(editReadyTimeOffset) : 30,
          rondevous: editLocation.trim(),
          tags: editTagsArray.slice(0, 10),
          recurrence,
          parentTemplateId: createIsTemplate ? null : createSourceTemplateId,
          roles: {
            none: {
              id: 'none',
              roleName: 'None',
              maxMembers: -1,
              leaderID: null,
              memberIDs: [],
              vcID: 'none',
              vcGroup: 'none'
            }
          },
          roleID: 'DEFAULT_VALUE',
          voiceChannels: {},
          memberMap: {},
          snowflakeID: rosterId,
          version: 2,
          readOnly: false,
          lastUpdated: Date.now(),
          rosterStructureUpdatedAt: 0,
          draft: true,
          template: createIsTemplate,
          memberCount: 0,
          mediaUrl: mediaUrls[0] ?? null,
          mediaUrls: mediaUrls.length > 0 ? mediaUrls.slice(0, 4) : null,
          voiceCoordination: editVoice,
          vcGroups: vcGroupsArrayToRecord(editVCGroups) || null
        };

        const created = await createRoster(rosterPayload);
        rosterStore.invalidate();

        const createdRosterId = created?.snowflakeID || rosterId;
        goto(createdRosterId ? `${basePath}/${createdRosterId}` : `${basePath}/list`);
        resetImageSelection();
      } catch (error) {
        console.error('Error creating roster:', error);
        toast.error('Failed to create roster');
      } finally {
        saving = false;
        isValidating = false;
      }
      return;
    }

    // Check permissions before allowing save
    if (!canEdit) {
      toast.error('You do not have permission to edit this roster.');
      return;
    }
    
    const hasInvalid = validateVCGroups();
    if (hasInvalid) {
      toast.error(validateRosterRoleLimits(editVCGroups) ?? 'Please fix all highlighted errors before saving.');
      return;
    }
    
    saving = true;
    isValidating = true;
    rosterSaveConflict = false;
    try {
      let updatedMediaUrls: string[] = roster?.mediaUrls && Array.isArray(roster.mediaUrls)
        ? roster.mediaUrls.filter((u: any) => u && String(u).trim()).slice(0, 4)
        : (roster?.mediaUrl || roster?.imageUrl) ? [roster.mediaUrl || roster.imageUrl] : [];

      if (removeImage) {
        updatedMediaUrls = [];
      } else if (uploadThingMediaUrls.length > 0) {
        updatedMediaUrls = uploadThingMediaUrls;
      } else if (editImageFile) {
        try {
          const url = await uploadRosterMediaFile(editImageFile, roster.snowflakeID);
          updatedMediaUrls = [url];
        } catch (uploadError) {
          console.error('Roster media upload failed:', uploadError);
          imageError = 'Legacy media upload is unavailable. Use the upload widget instead.';
        }
      }

      // Convert vcGroups array back to Record format (omit membership: server is authoritative)
      const vcGroupsRecord = vcGroupsArrayToRecord(editVCGroups, { omitMembership: true });

      const updatedRoster = {
        ...roster,
        name: editTitle,
        description: editDescription,
        rondevous: editLocation,
        tags: editTagsArray.slice(0, 10),
        startTime: editStartTime ? Math.floor(new Date(editStartTime).getTime() / 1000) : null,
        readyTimeOffset: editReadyTimeOffset ? parseInt(editReadyTimeOffset) : null,
        lastUpdated: roster.lastUpdated || 0,
        rosterStructureUpdatedAt:
          typeof roster.rosterStructureUpdatedAt === 'number' ? roster.rosterStructureUpdatedAt : 0,
        voiceCoordination: editVoice,
        vcGroups: vcGroupsRecord,
        // Do NOT include roles - API will sync it automatically
        mediaUrls: updatedMediaUrls,
        mediaUrl: updatedMediaUrls[0] ?? null,
        imageUrl: undefined,
        recurrence: roster.template && editEnableRecurrence
          ? buildRecurrencePayload(editRecurrenceDayOfWeek, editRecurrenceTime, editRecurrenceEndDate)
          : null
      };

      // Preserve immutable fields
      updatedRoster.snowflakeID = roster.snowflakeID;
      updatedRoster.guildID = roster.guildID;
      updatedRoster.ownerID = roster.ownerID;
      updatedRoster.createdAt = roster.createdAt || Math.floor(Date.now() / 1000);

      // Validate before saving (client-side only)
      const hasLocalValidationErrors = validateVCGroups();
      isValidating = false;

      if (hasLocalValidationErrors) {
        const displayMessage =
          validateRosterRoleLimits(editVCGroups) ?? 'Roster validation failed. Please fix highlighted fields.';
        toast.error(displayMessage);
        saving = false;
        isValidating = false;
        return;
      }

      validationErrors = [];
      
      await updateRoster(roster.snowflakeID, updatedRoster);
      
      rosterSaveConflict = false;
      // Redirect to detail page after successful save
      await rosterStore.invalidateRoster(roster.snowflakeID);
      goto(`${basePath}/${roster.snowflakeID}`);
    } catch (error) {
      console.error('Error saving roster:', error);
      const err = error as Error & { code?: string };
      const msg = err?.message ?? String(error);
      const isConflict =
        err?.code === 'CONFLICT' ||
        /^CONFLICT:/i.test(msg) ||
        /newer version of this roster/i.test(msg);
      if (isConflict) {
        rosterSaveConflict = true;
        errorMsg =
          'This roster was updated elsewhere (newer version on the server). Reload the latest roster, then save again.';
      } else {
        rosterSaveConflict = false;
        const displayMessage = error instanceof Error ? error.message : 'Failed to save changes';
        toast.error(displayMessage);
      }
      isValidating = false;
    } finally {
      saving = false;
    }
  }

  // Load roster on mount
  onMount(async () => {
    if (isCreateMode) {
      loadingRoster = false;

      if (serverId) {
        loadingBannedWords = true;
        try {
          const compatibilityRosterId = page.url.searchParams.get('template') || page.url.searchParams.get('archived') || undefined;
          const result = await getRosterBannedWords(serverId, compatibilityRosterId);
          bannedWords = result.bannedWords;
          whitelistedRoleNames = result.whitelistRoleNames;
          whitelistedVcGroupNames = result.whitelistVcGroupNames;
        } catch (e) {
          console.error('Error loading banned words:', e);
        } finally {
          loadingBannedWords = false;
        }
      }

      const templateId = page.url.searchParams.get('template');
      const archivedId = page.url.searchParams.get('archived');

      if (templateId) {
        loadingTemplate = true;
        try {
          const template = await rosterStore.getRoster(templateId, serverId);
          if (template) {
            applyCreateSource(template);
          } else {
            console.error('Failed to load template:', templateId);
          }
        } catch (e) {
          console.error('Error loading template:', e);
        } finally {
          loadingTemplate = false;
        }
      }

      if (archivedId) {
        loadingTemplate = true;
        try {
          const archived = await rosterStore.getArchivedRoster(archivedId, serverId);
          if (archived) {
            applyCreateSource(archived);
          } else {
            console.error('Failed to load archived roster:', archivedId);
          }
        } catch (e) {
          console.error('Error loading archived roster:', e);
        } finally {
          loadingTemplate = false;
        }
      }

      return;
    }

    if (data.rosterId) {
      seedRosterFromStore(data.rosterId);
      await loadRosterData(false);
      
      // Check permissions and redirect if cannot edit
      if (roster && !canEdit) {
        goto(`${basePath}/${roster.snowflakeID}`);
        return;
      }
      
      // Initialize form with current roster snapshot
      if (roster) {
        initializeEditForm();
      }
    }

    // Collab: listen for roster.updated so we refetch and re-init when someone saves
    const apiBaseUrl = (data as any).apiBaseUrl ?? '';
    const rosterId = data.rosterId;
    const currentUserId = (data as any).currentUserDiscordId ?? null;
    if (apiBaseUrl && rosterId) {
      try {
        wsEventUnsub = getWSClient(apiBaseUrl).onEvent((event: { eventType: string; payload?: { rosterId?: string } }) => {
          if (event.eventType === 'roster.updated' && event.payload?.rosterId === rosterId) {
            loadRosterData(true).then(() => {
              if (localRoster) initializeEditForm();
            });
          }
        });
      } catch (_) {}

      // Hydrate avatar/name for collab users from current roster memberMap (no HTTP dependency)
      const guildId = serverId;
      if (guildId) {
        let profileFetchTimer: ReturnType<typeof setTimeout> | null = null;
        const activeStore = collabActiveUsers(ENTITY_TYPE, rosterId);
        const cursorsStore = collabCursors(ENTITY_TYPE, rosterId);
        const scheduleProfileFetch = () => {
          if (profileFetchTimer) clearTimeout(profileFetchTimer);
          profileFetchTimer = setTimeout(async () => {
            profileFetchTimer = null;
            const ids = new Set<string>();
            const unsubA = activeStore.subscribe((users) => {
              users?.forEach((_, id) => { if (id !== currentUserId) ids.add(id); });
            });
            const unsubC = cursorsStore.subscribe((cursors) => {
              cursors?.forEach((_, id) => { if (id !== currentUserId) ids.add(id); });
            });
            unsubA();
            unsubC();
            if (ids.size === 0) return;
            const nextProfiles: Record<string, { avatar_url?: string; user_name?: string }> = {};
            const memberMap = (localRoster?.memberMap || {}) as Record<string, any>;
            ids.forEach((id) => {
              const member = memberMap[id];
              if (!member || typeof member !== 'object') return;
              nextProfiles[id] = {
                avatar_url: member.avatar_url,
                user_name: member.user_name || member.object_name || member.name
              };
            });
            memberProfiles = { ...memberProfiles, ...nextProfiles };
          }, 400);
        };
        collabUnsubs.push(
          activeStore.subscribe(() => scheduleProfileFetch()),
          cursorsStore.subscribe(() => scheduleProfileFetch())
        );
        scheduleProfileFetch();
      }

      // Subscribe to remote content for synced fields (tags, vcGroups, mediaUrls, startTime, readyTimeOffset, recurrence)
      for (const field of ['tags', 'vcGroups', 'mediaUrls', 'startTime', 'readyTimeOffset', 'recurrence'] as const) {
        const store = collabRemoteContent(ENTITY_TYPE, rosterId, field);
        collabUnsubs.push(store.subscribe((update) => {
          if (!update || (currentUserId && update.userId === currentUserId)) return;
          const content = update.content ?? '';
          if (content === collabLastApplied[field]) return;
          try {
            if (field === 'tags') {
              const parsed = JSON.parse(content || '[]');
              if (Array.isArray(parsed)) editTagsArray = parsed.slice(0, 10);
            } else if (field === 'vcGroups') {
              const parsed = JSON.parse(content || '[]');
              if (Array.isArray(parsed)) editVCGroups = parsed;
            } else if (field === 'mediaUrls') {
              const parsed = JSON.parse(update.content || '[]');
              if (Array.isArray(parsed)) {
                rosterMediaUrls = parsed.slice(0, 4);
                uploadThingMediaUrls = [];
                removeImage = false;
              }
            } else if (field === 'startTime') {
              editStartTime = update.content ?? '';
            } else if (field === 'readyTimeOffset') {
              editReadyTimeOffset = update.content ?? '30';
            } else if (field === 'recurrence') {
              const parsed = JSON.parse(update.content || '{}');
              if (parsed && typeof parsed === 'object') {
                editEnableRecurrence = !!parsed.enabled;
                if (typeof parsed.dayOfWeek === 'number') editRecurrenceDayOfWeek = parsed.dayOfWeek;
                if (parsed.time != null) editRecurrenceTime = String(parsed.time);
                if (parsed.endDate != null) editRecurrenceEndDate = String(parsed.endDate);
              }
            }
            collabLastApplied[field] = content;
            collabLastSent[field] = content;
          } catch (_) {}
        }));
      }
    }

    // Load banned words
    if (serverId) {
      loadingBannedWords = true;
      try {
        const result = await getRosterBannedWords(serverId, data.rosterId);
        bannedWords = result.bannedWords;
        whitelistedRoleNames = result.whitelistRoleNames;
        whitelistedVcGroupNames = result.whitelistVcGroupNames;
      } catch (e) {
        console.error('Error loading banned words:', e);
      } finally {
        loadingBannedWords = false;
      }
    }
  });
</script>

<svelte:head>
  <title>{isCreateMode ? 'Create Roster' : 'Edit Roster'} - {(data.server as any)?.object_name || (data.server as any)?.name}</title>
</svelte:head>

<Dialog.Root bind:open={showGenAiDialog} onOpenChange={handleGenAiOpenChange}>
  <Dialog.Content class="!max-w-lg w-[min(32rem,92vw)] sm:!max-w-xl">
    <Dialog.Header>
      <Dialog.Title>Likely AI-generated media</Dialog.Title>
      <Dialog.Description class="space-y-4 pt-2">
        <p class="text-base text-foreground">
          This media is likely AI-generated. Remove it and pick another image.
        </p>
        {#if genAiDialogFromFile && editImagePreview}
          <div class="flex justify-center">
            <img
              src={editImagePreview}
              alt=""
              class="max-h-[220px] max-w-full rounded-lg border object-contain bg-muted/40"
            />
          </div>
        {:else}
          <div class="flex flex-wrap justify-center gap-3">
            {#each genAiDialogResults.filter((r) => r.flagged) as row}
              <img
                src={row.url}
                alt=""
                class="max-h-[140px] max-w-[min(100%,200px)] rounded-lg border object-contain bg-muted/40"
                loading="lazy"
              />
            {/each}
          </div>
        {/if}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer class="flex-col gap-2 sm:flex-row sm:justify-end">
      <Button type="button" class="w-full sm:w-auto order-1 sm:order-2" onclick={() => declineGenAiDialog()}>
        Remove media
      </Button>
      <Button
        type="button"
        variant="outline"
        class="w-full sm:w-auto order-2 sm:order-1"
        disabled={genAiUseAnywayChallenge && genAiUseAnywayLocked}
        onclick={() => handleUseAnywayClick()}
      >
        {#if genAiUseAnywayChallenge}
          Use anyway ({genAiUseAnywayClicks} / {GENAI_USE_ANYWAY_REQUIRED_CLICKS})
        {:else}
          Use anyway
        {/if}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

{#if isCreateMode}
  <Page>
    {#if !canCreate}
      <PageBody>
        <PageState
          variant="error"
          title="Permission Denied"
          message="You do not have permission to create rosters in this server."
        >
          <Button variant="outline" size="sm" onclick={() => goto(`${basePath}/list`)}>
            Return to Roster List
          </Button>
        </PageState>
      </PageBody>
    {:else}
      <PageToolbar>
        {#snippet actions()}
          <RosterPageHelpButton />
        {/snippet}
      </PageToolbar>
      <PageBody>
        <div class="w-full space-y-6">
          <Predictions
            serverId={serverId || ''}
            tags={editTagsArray}
            startTime={editStartTime}
            title={editTitle}
          />

          {#if loadingTemplate}
            <div class="flex items-center gap-2 text-info">
              <LoadingSpinner size="small" />
              <span>Loading template data...</span>
            </div>
          {/if}

          <form id="roster-edit-form" onsubmit={(e) => { e.preventDefault(); saveChanges(); }} class="space-y-6">
            <div class="space-y-2" data-guide="roster-name" data-roster-tour="name">
              <Label for="edit-title" class="flex items-center gap-2">
                Name *
                <FieldTooltip content={rosterFieldHelp.name} />
              </Label>
              <div class="relative">
                <div class="relative bg-background border border-input rounded-md has-[:focus-visible]:border-ring has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background overflow-hidden">
                  {#if showEditRosterNameAutocomplete && editRosterNameSuggestionSuffix}
                    <div class="absolute inset-0 pointer-events-none flex items-center z-0 rounded-md" style="padding-left: 0.75rem; padding-right: 0.75rem;">
                      <span class="text-muted-foreground/40 whitespace-pre text-sm md:text-sm" style="line-height: 2.5rem; font-family: inherit;">{editTitle}<span class="text-muted-foreground/60">{editRosterNameSuggestionSuffix}</span></span>
                    </div>
                  {/if}
                  <Input
                    id="edit-title"
                    type="text"
                    bind:value={editTitle}
                    placeholder="Roster name"
                    required
                    disabled={saving}
                    autocomplete="off"
                    data-form-type="other"
                    onkeydown={(e) => handleEditRosterNameKeydown(e)}
                    onfocus={() => { showEditRosterNameAutocomplete = true; }}
                    onblur={() => { setTimeout(() => { showEditRosterNameAutocomplete = false; }, 200); }}
                    class="relative z-10 bg-transparent border-0 focus-visible:ring-0 focus-visible:ring-offset-0 rounded-md"
                  />
                </div>
                {#if showEditRosterNameAutocomplete && editRosterNameSuggestionSuffix}
                  <p class="text-xs text-muted-foreground mt-2">Press <kbd class="px-1 py-0.5 text-xs font-semibold text-foreground bg-muted border border-border rounded">Tab</kbd> to complete</p>
                {/if}
              </div>
            </div>

            <div class="space-y-2" data-guide="roster-description" data-roster-tour="description">
              <Label for="edit-description" class="flex items-center gap-2">
                Description * (Markdown supported)
                <FieldTooltip content={rosterFieldHelp.description} />
              </Label>
              <Textarea
                id="edit-description"
                bind:value={editDescription}
                mentionAutocomplete={{ serverId: data.serverId }}
                maxlength={500}
                required
                disabled={saving}
                class="min-h-[100px]"
              />
              <div class="text-sm text-muted-foreground text-right">{editDescription.length}/500</div>
              {#if editDescription}
                <div class="mt-2 p-4 bg-muted rounded-md">
                  <strong class="text-sm text-muted-foreground block mb-2">Preview:</strong>
                  <div class="prose prose-invert max-w-none text-sm">
                    <GuildRenderedContent content={editDescription} serverId={data.serverId} />
                  </div>
                </div>
              {/if}
            </div>

            <div class="space-y-2" data-guide="roster-location" data-roster-tour="location">
              <Label for="edit-location" class="flex items-center gap-2">
                Location *
                <FieldTooltip content={rosterFieldHelp.location} />
              </Label>
              <Input
                id="edit-location"
                type="text"
                bind:value={editLocation}
                required
                disabled={saving}
              />
            </div>

            <div class="space-y-2" data-guide="roster-tags" data-roster-tour="tags">
              <Label for="edit-tags" class="flex items-center gap-2">
                Tags
                <FieldTooltip content={rosterFieldHelp.tags} />
              </Label>
              <TagListEditor
                id="edit-tags"
                bind:tags={editTagsArray}
                disabled={saving}
                placeholder="e.g. PVP, COMBAT, MINING-OP"
              />
            </div>

            <div class="space-y-2" data-guide="roster-media" data-roster-tour="media">
              <Label class="flex items-center gap-2">
                Roster Media (up to 4 images)
                <FieldTooltip content={rosterFieldHelp.media} />
              </Label>
              {#if !sightengineGenaiEnabled}
                <p class="text-sm text-muted-foreground rounded-md border border-dashed border-muted-foreground/30 px-3 py-2 bg-muted/30">
                  AI image check is not active. Add <code class="text-xs">SIGHTENGINE_API_USER</code> and <code class="text-xs">SIGHTENGINE_API_SECRET</code> to your dashboard env and restart the dev server so uploads can be analyzed.
                </p>
              {/if}
              <div class="space-y-2">
                {#each [removeImage ? [] : (uploadThingMediaUrls.length > 0 ? uploadThingMediaUrls : rosterMediaUrls)] as currentUrls ('media')}
                  {#if currentUrls.length > 0}
                    <div class="flex flex-wrap gap-2">
                      {#each currentUrls as url}
                        <img src={url} alt="Roster media" class="max-h-[120px] rounded-lg object-contain border" />
                      {/each}
                    </div>
                    <Button type="button" variant="outline" size="sm" onclick={() => { resetImageSelection(); removeImage = true; }} disabled={saving}>
                      Clear selected media
                    </Button>
                  {:else if removeImage}
                    <p class="text-sm text-muted-foreground">No media selected.</p>
                  {/if}

                  <ImageUploadZone
                    endpoint="rosterMedia"
                    label={currentUrls.length > 0 ? 'Drop to add or replace (up to 4)' : 'Drop images here or click to choose (up to 4)'}
                    onComplete={async (files) => {
                      await onRosterMediaUploaded(files);
                      removeImage = false;
                    }}
                    onError={(msg: string) => (imageError = msg)}
                  />
                {/each}
                <input
                  id={editFileInputId}
                  class="hidden"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onchange={handleEditImageChange}
                  disabled={genCheckingMedia}
                />
                {#if genCheckingMedia}
                  <div class="flex items-center gap-2 text-sm text-muted-foreground">
                    <LoadingSpinner size="small" />
                    Uploading…
                  </div>
                {/if}
                {#if imageError}
                  <div class="p-2 bg-destructive/10 text-destructive text-sm rounded">{imageError}</div>
                {/if}
              </div>
            </div>

            {#if !createIsTemplate && textChannels.length > 0}
              <div class="space-y-2" data-guide="roster-channel" data-roster-tour="channel">
                <Label for="roster-channel">Post to Channel (Optional)</Label>
                <select
                  id="roster-channel"
                  bind:value={createChannelId}
                  disabled={saving}
                  class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="">Use current channel when linking</option>
                  {#each textChannels as channel}
                    <option value={channel.object_id}>
                      #{channel.object_name || channel.name}
                    </option>
                  {/each}
                </select>
              </div>
            {/if}

            <div class="space-y-2" data-guide="roster-start-time" data-roster-tour="startTime">
              <Label for="edit-start-time" class="flex items-center gap-2">
                Start Time {createIsTemplate ? '' : '*'}
                <FieldTooltip content={rosterFieldHelp.startTime} />
              </Label>
              <DateTimePicker
                id="edit-start-time"
                bind:value={editStartTime}
                required={!createIsTemplate}
                disabled={saving || createIsTemplate}
                placeholder={createIsTemplate ? "Templates don't require a start time" : 'Select start time'}
              />
            </div>

            <div class="space-y-2" data-guide="roster-ready-time" data-roster-tour="readyTimeOffset">
              <Label for="edit-ready-time" class="flex items-center gap-2">
                Ready Time Offset (minutes)
                <FieldTooltip content={rosterFieldHelp.readyTimeOffset} />
              </Label>
              <Input
                id="edit-ready-time"
                type="number"
                bind:value={editReadyTimeOffset}
                disabled={saving}
              />
            </div>

            {#if validationErrors.length > 0}
              <div class="p-4 bg-destructive/10 text-destructive rounded-md">
                <strong>Validation Errors:</strong>
                <ul class="list-disc list-inside mt-2">
                  {#each validationErrors as error}
                    <li>{error}</li>
                  {/each}
                </ul>
              </div>
            {/if}

            <div data-guide="roles-section" data-roster-tour="rolesIntro">
              <RosterEditorVariation3_Sidebar
                vcGroups={editVCGroups}
                disabled={saving}
                {invalidFields}
                {invalidVCGroupOrders}
                {serverRoles}
                {voiceChannels}
                whitelistedRoleNames={whitelistedRoleNames}
                whitelistedVcGroupNames={whitelistedVcGroupNames}
                roleSelectorsExpanded={editRoleSelectorsExpanded}
                roleSearchTerms={editRoleSearchTerms}
                onAddVCGroup={addVCGroup}
                onUpdateVCGroup={(vgIdx, updates) => {
                  Object.assign(editVCGroups[vgIdx], updates);
                  editVCGroups = [...editVCGroups];
                }}
                onMoveVCGroup={handleMoveVCGroup}
                onDeleteVCGroup={(vgIdx) => deleteVCGroup(vgIdx)}
                onAddRole={(vgIdx) => addRole(vgIdx)}
                onUpdateRole={handleUpdateRole}
                onMoveRole={handleMoveRole}
                onMoveRoleToVcGroup={handleMoveRoleToVcGroup}
                onDeleteRole={(vgIdx, roleId) => deleteRole(vgIdx, roleId)}
                onAddSubRole={(vgIdx, roleId) => addSubRole(vgIdx, roleId)}
                onUpdateSubRole={handleUpdateSubRole}
                onMoveSubRole={handleMoveSubRole}
                onDeleteSubRole={(vgIdx, roleId, subRoleId) => deleteSubRole(vgIdx, roleId, subRoleId)}
                onToggleRoleSelector={(key) => {
                  editRoleSelectorsExpanded[key] = !editRoleSelectorsExpanded[key];
                  editRoleSelectorsExpanded = { ...editRoleSelectorsExpanded };
                }}
                onUpdateRoleSearch={(key, term) => {
                  editRoleSearchTerms[key] = term;
                  editRoleSearchTerms = { ...editRoleSearchTerms };
                }}
                onToggleRequiredRole={handleToggleRequiredRole}
              />
            </div>

            <div class="flex items-center space-x-2" data-guide="roster-template" data-roster-tour="template">
              <Switch
                id="template-toggle"
                bind:checked={createIsTemplate}
                disabled={saving}
              />
              <Label for="template-toggle" class="flex items-center gap-2 cursor-pointer">
                Create as Template
                <FieldTooltip content={rosterFieldHelp.template} />
              </Label>
            </div>

            {#if createIsTemplate}
              <div data-guide="roster-recurrence" data-roster-tour="recurrence" class="rounded-lg border border-border bg-card">
                <CardContent class="pt-6 space-y-4">
                  <div class="flex items-center space-x-2">
                    <Switch
                      id="edit-recurrence-toggle"
                      bind:checked={editEnableRecurrence}
                      disabled={saving}
                    />
                    <Label for="edit-recurrence-toggle" class="flex items-center gap-2 cursor-pointer">
                      Make this a Recurring Roster
                      <FieldTooltip content={rosterFieldHelp.recurrence} />
                    </Label>
                  </div>

                  {#if editEnableRecurrence}
                    <div class="space-y-4 bg-muted/50 p-4 rounded-md">
                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div class="space-y-2">
                          <Label for="edit-recurrence-day">Day of Week</Label>
                          <select
                            id="edit-recurrence-day"
                            bind:value={editRecurrenceDayOfWeek}
                            disabled={saving}
                            class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <option value={0}>Sunday</option>
                            <option value={1}>Monday</option>
                            <option value={2}>Tuesday</option>
                            <option value={3}>Wednesday</option>
                            <option value={4}>Thursday</option>
                            <option value={5}>Friday</option>
                            <option value={6}>Saturday</option>
                          </select>
                        </div>

                        <div class="space-y-2">
                          <Label for="edit-recurrence-time">Time (Local)</Label>
                          <Input
                            id="edit-recurrence-time"
                            type="time"
                            bind:value={editRecurrenceTime}
                            disabled={saving}
                          />
                        </div>
                      </div>

                      <div class="space-y-2">
                        <Label for="edit-recurrence-end">End Date (Optional)</Label>
                        <DateTimePicker
                          id="edit-recurrence-end"
                          bind:value={editRecurrenceEndDate}
                          disabled={saving}
                          placeholder="No end date"
                          openUpward={true}
                        />
                      </div>
                    </div>
                  {/if}
                </CardContent>
              </div>
            {/if}

            {#if commsEnabled}
              <RosterVoiceSettings bind:value={editVoice} groups={editVCGroups} guildId={serverId} template={createIsTemplate} disabled={saving} />
            {/if}
          </form>
        </div>
      </PageBody>
      <PageFooter>
        <Button
          type="button"
          variant="outline"
          onclick={cancelEdit}
          disabled={saving}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="roster-edit-form"
          disabled={!canCreateForm || saving}>
          {saving ? 'Creating...' : 'Create Roster'}
        </Button>
      </PageFooter>
    {/if}
  </Page>
{:else if loadingRoster}
  <Page>
    <PageToolbar />
    <PageBody>
      <PageState variant="loading" skeleton="form" />
    </PageBody>
  </Page>
{:else if !roster}
  <Page>
    <PageToolbar />
    <PageBody>
      <PageState
        variant="error"
        title="Roster unavailable"
        message="Unable to load this roster right now."
        onRetry={() => loadRosterData(true)}
      />
    </PageBody>
  </Page>
{:else if !canEdit}
  <Page>
    <PageToolbar />
    <PageBody>
      <PageState
        variant="error"
        title="Permission Denied"
        message="You do not have permission to edit this roster"
      >
        <Button size="sm" onclick={() => goto(`${basePath}/${roster.snowflakeID}`)}>
          Back to Roster
        </Button>
      </PageState>
    </PageBody>
  </Page>
{:else}
  <Page>
    <PageToolbar>
      {#snippet actions()}
        <RosterPageHelpButton />
        <RosterCollabIndicator
          rosterId={roster.snowflakeID}
          apiBaseUrl={(data as any).apiBaseUrl ?? ''}
          currentUserId={(data as any).currentUserDiscordId}
          memberProfiles={memberProfiles}
        />
      {/snippet}
    </PageToolbar>
    <PageBody>
      {@const voiceChannels = (data.server as any)?.channels?.filter((c: any) => c.type === 2) || []}
      <div class="w-full space-y-6">
      {#if rosterSaveConflict && errorMsg}
        <Callout variant="danger">
          {errorMsg}
          {#snippet action()}
            <Button type="button" variant="secondary" size="sm" disabled={saving} onclick={() => reloadRosterAfterConflict()}>
              Reload latest roster
            </Button>
          {/snippet}
        </Callout>
      {/if}
      <div class="space-y-2" data-roster-tour="name">
        <Label for="edit-title">
          Name *
          <FieldTooltip content={rosterFieldHelp.name} />
        </Label>
        <div class="relative">
          <div class="relative bg-background border border-input rounded-md has-[:focus-visible]:border-ring has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background overflow-hidden">
            {#if showEditRosterNameAutocomplete && editRosterNameSuggestionSuffix}
              <div class="absolute inset-0 pointer-events-none flex items-center z-0 rounded-md" style="padding-left: 0.75rem; padding-right: 0.75rem;">
                <span class="text-muted-foreground/40 whitespace-pre text-sm md:text-sm" style="line-height: 2.5rem; font-family: inherit;">{editTitle}<span class="text-muted-foreground/60">{editRosterNameSuggestionSuffix}</span></span>
              </div>
            {/if}
            <CollabInput
              id="edit-title"
              type="text"
              entityType="roster"
              entityId={roster.snowflakeID}
              field="title"
              apiBaseUrl={(data as any).apiBaseUrl ?? ''}
              currentUserId={(data as any).currentUserDiscordId}
              memberProfiles={memberProfiles}
              bind:value={editTitle}
              placeholder="Roster name"
              required
              disabled={saving}
              autocomplete="off"
              data-form-type="other"
              onkeydown={(e: KeyboardEvent) => handleEditRosterNameKeydown(e)}
              onfocus={() => { showEditRosterNameAutocomplete = true; }}
              onblur={() => { setTimeout(() => { showEditRosterNameAutocomplete = false; }, 200); }}
              class="relative z-10 bg-transparent border-0 focus-visible:ring-0 focus-visible:ring-offset-0 rounded-md"
            />
          </div>
        </div>
        {#if showEditRosterNameAutocomplete && editRosterNameSuggestionSuffix}
          <p class="text-xs text-muted-foreground mt-2">Press <kbd class="px-1 py-0.5 text-xs font-semibold text-foreground bg-muted border border-border rounded">Tab</kbd> to complete</p>
        {/if}
      </div>

      <div class="space-y-2" data-roster-tour="description">
        <Label for="edit-description">
          Description * (Markdown supported)
          <FieldTooltip content={rosterFieldHelp.description} />
        </Label>
        <CollabTextarea
          id="edit-description"
          entityType="roster"
          entityId={roster.snowflakeID}
          field="description"
          apiBaseUrl={(data as any).apiBaseUrl ?? ''}
          currentUserId={(data as any).currentUserDiscordId}
          memberProfiles={memberProfiles}
          bind:value={editDescription}
          mentionAutocomplete={{ serverId: data.serverId }}
          maxlength={500}
          required
          disabled={saving}
          class="min-h-[100px]"
        />
        <div class="text-sm text-muted-foreground text-right">{editDescription.length}/500</div>
        {#if editDescription}
          <div class="mt-2 p-4 bg-muted rounded-md">
            <strong class="text-sm text-muted-foreground block mb-2">Preview:</strong>
            <div class="prose prose-invert max-w-none text-sm">
              <GuildRenderedContent content={editDescription} serverId={data.serverId} />
            </div>
          </div>
        {/if}
      </div>

      <div class="space-y-2" data-roster-tour="location">
        <Label for="edit-location">
          Location *
          <FieldTooltip content={rosterFieldHelp.location} />
        </Label>
        <CollabInput
          id="edit-location"
          type="text"
          entityType="roster"
          entityId={roster.snowflakeID}
          field="location"
          apiBaseUrl={(data as any).apiBaseUrl ?? ''}
          currentUserId={(data as any).currentUserDiscordId}
          memberProfiles={memberProfiles}
          bind:value={editLocation}
          required
          disabled={saving}
        />
      </div>

      <div
        class="collab-field-section space-y-2 rounded-md border-l-[3px] border-transparent pl-2 -ml-2 transition-[border-color,background-color] duration-200"
        style={fieldToRemoteUserId['tags'] ? `border-left-color: ${colorFromId(fieldToRemoteUserId['tags'])}; background-color: ${colorFromIdWithAlpha(fieldToRemoteUserId['tags'], 0.14)};` : ''}
        data-roster-tour="tags"
        onfocusin={() => reportCollabCursor('tags')}
      >
        <Label for="edit-tags">
          Tags
          <FieldTooltip content={rosterFieldHelp.tags} />
        </Label>
        <TagListEditor
          id="edit-tags"
          bind:tags={editTagsArray}
          disabled={saving}
          placeholder="e.g. PVP, MINING, EXPLORATION"
        />
      </div>

      <!-- Media Upload -->
      <div
        class="collab-field-section space-y-2 rounded-md border-l-[3px] border-transparent pl-2 -ml-2 transition-[border-color,background-color] duration-200"
        style={fieldToRemoteUserId['mediaUrls'] ? `border-left-color: ${colorFromId(fieldToRemoteUserId['mediaUrls'])}; background-color: ${colorFromIdWithAlpha(fieldToRemoteUserId['mediaUrls'], 0.14)};` : ''}
        data-guide="roster-media"
        data-roster-tour="media"
        onfocusin={() => reportCollabCursor('mediaUrls')}
      >
        <Label>
          Roster Media (up to 4 images)
          <FieldTooltip content={rosterFieldHelp.media} />
        </Label>
        {#if !sightengineGenaiEnabled}
          <p class="text-sm text-muted-foreground rounded-md border border-dashed border-muted-foreground/30 px-3 py-2 bg-muted/30">
            AI image check is not active. Add <code class="text-xs">SIGHTENGINE_API_USER</code> and <code class="text-xs">SIGHTENGINE_API_SECRET</code> to your dashboard env and restart the dev server so uploads can be analyzed.
          </p>
        {/if}
        <div class="space-y-2">
          {#each [removeImage ? [] : (uploadThingMediaUrls.length > 0 ? uploadThingMediaUrls : rosterMediaUrls)] as currentUrls ('media')}
            {#if currentUrls.length > 0}
              <div class="flex flex-wrap gap-2">
                {#each currentUrls as url}
                  <img src={url} alt="Roster media" class="max-h-[120px] rounded-lg object-contain border" />
                {/each}
              </div>
              <Button type="button" variant="outline" size="sm" onclick={() => { resetImageSelection(); removeImage = true; }} disabled={saving}>
                Remove all media
              </Button>
            {:else if removeImage}
              <p class="text-sm text-muted-foreground">The existing roster media will be removed when you save.</p>
            {/if}

            <ImageUploadZone
              endpoint="rosterMedia"
              label={currentUrls.length > 0 ? 'Drop to add or replace (up to 4)' : 'Drop images here or click to choose (up to 4)'}
              onComplete={async (files) => {
                await onRosterMediaUploaded(files);
                removeImage = false;
              }}
              onError={(msg: string) => (imageError = msg)}
            />
          {/each}
          <input
            id={editFileInputId}
            class="hidden"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onchange={handleEditImageChange}
            disabled={genCheckingMedia}
          />
          {#if genCheckingMedia}
            <div class="flex items-center gap-2 text-sm text-muted-foreground">
              <LoadingSpinner size="small" />
              Uploading…
            </div>
          {/if}
          {#if imageError}
            <div class="p-2 bg-destructive/10 text-destructive text-sm rounded">{imageError}</div>
          {/if}
        </div>
      </div>

      <div
        class="collab-field-section space-y-2 rounded-md border-l-[3px] border-transparent pl-2 -ml-2 transition-[border-color,background-color] duration-200"
        style={fieldToRemoteUserId['startTime'] ? `border-left-color: ${colorFromId(fieldToRemoteUserId['startTime'])}; background-color: ${colorFromIdWithAlpha(fieldToRemoteUserId['startTime'], 0.14)};` : ''}
        data-roster-tour="startTime"
        onfocusin={() => reportCollabCursor('startTime')}
      >
        <Label for="edit-start-time">
          Start Time
          <FieldTooltip content={rosterFieldHelp.startTime} />
        </Label>
        <DateTimePicker
          id="edit-start-time"
          bind:value={editStartTime}
          disabled={saving}
          placeholder="Select start time"
        />
      </div>

      <div
        class="collab-field-section space-y-2 rounded-md border-l-[3px] border-transparent pl-2 -ml-2 transition-[border-color,background-color] duration-200"
        style={fieldToRemoteUserId['readyTimeOffset'] ? `border-left-color: ${colorFromId(fieldToRemoteUserId['readyTimeOffset'])}; background-color: ${colorFromIdWithAlpha(fieldToRemoteUserId['readyTimeOffset'], 0.14)};` : ''}
        data-roster-tour="readyTimeOffset"
        onfocusin={() => reportCollabCursor('readyTimeOffset')}
      >
        <Label for="edit-ready-time">
          Ready Time Offset (minutes)
          <FieldTooltip content={rosterFieldHelp.readyTimeOffset} />
        </Label>
        <Input
          id="edit-ready-time"
          type="number"
          bind:value={editReadyTimeOffset}
          disabled={saving}
        />
      </div>

      <!-- VC Groups Edit Section -->
      <div
        class="collab-field-section rounded-md border-l-[3px] border-transparent pl-2 -ml-2 transition-[border-color,background-color] duration-200"
        style={fieldToRemoteUserId['vcGroups'] ? `border-left-color: ${colorFromId(fieldToRemoteUserId['vcGroups'])}; background-color: ${colorFromIdWithAlpha(fieldToRemoteUserId['vcGroups'], 0.14)};` : ''}
        data-roster-tour="rolesIntro"
        onfocusin={() => reportCollabCursor('vcGroups')}
      >
      <RosterEditorVariation3_Sidebar
            vcGroups={editVCGroups}
            disabled={saving}
            {invalidFields}
            {invalidVCGroupOrders}
            {serverRoles}
            {voiceChannels}
            whitelistedRoleNames={whitelistedRoleNames}
            whitelistedVcGroupNames={whitelistedVcGroupNames}
            roleSelectorsExpanded={editRoleSelectorsExpanded}
            roleSearchTerms={editRoleSearchTerms}
            remoteHighlight={vcGroupsRemoteHighlight}
            onFocusVCGroup={(vgIdx) => reportCollabCursorVcGroups(vgIdx)}
            onFocusRole={(vgIdx, roleId) => reportCollabCursorVcGroups(vgIdx, roleId)}
            onAddVCGroup={addVCGroup}
            onUpdateVCGroup={(vgIdx, updates) => {
              Object.assign(editVCGroups[vgIdx], updates);
              editVCGroups = [...editVCGroups];
            }}
            onMoveVCGroup={handleMoveVCGroup}
            onDeleteVCGroup={(vgIdx) => deleteVCGroup(vgIdx)}
            onAddRole={(vgIdx) => addRole(vgIdx)}
            onUpdateRole={handleUpdateRole}
            onMoveRole={handleMoveRole}
            onMoveRoleToVcGroup={handleMoveRoleToVcGroup}
            onDeleteRole={(vgIdx, roleId) => deleteRole(vgIdx, roleId)}
            onAddSubRole={(vgIdx, roleId) => addSubRole(vgIdx, roleId)}
            onUpdateSubRole={handleUpdateSubRole}
            onMoveSubRole={handleMoveSubRole}
            onDeleteSubRole={(vgIdx, roleId, subRoleId) => deleteSubRole(vgIdx, roleId, subRoleId)}
            onToggleRoleSelector={(key) => {
              editRoleSelectorsExpanded[key] = !editRoleSelectorsExpanded[key];
              editRoleSelectorsExpanded = { ...editRoleSelectorsExpanded };
            }}
            onUpdateRoleSearch={(key, term) => {
              editRoleSearchTerms[key] = term;
              editRoleSearchTerms = { ...editRoleSearchTerms };
            }}
            onToggleRequiredRole={handleToggleRequiredRole}
          />
      </div>

      {#if roster.template}
        <div
          class="collab-field-section rounded-md border-l-[3px] border-transparent pl-2 -ml-2 transition-[border-color,background-color] duration-200"
          style={fieldToRemoteUserId['recurrence'] ? `border-left-color: ${colorFromId(fieldToRemoteUserId['recurrence'])}; background-color: ${colorFromIdWithAlpha(fieldToRemoteUserId['recurrence'], 0.14)};` : ''}
          data-roster-tour="recurrence"
          onfocusin={() => reportCollabCursor('recurrence')}
        >
        <Panel bodyClass="p-0">
          <CardContent class="pt-6 space-y-4">
            <div class="flex items-center space-x-2">
              <Switch
                id="edit-recurrence-toggle"
                bind:checked={editEnableRecurrence}
                disabled={saving}
              />
              <Label for="edit-recurrence-toggle" class="cursor-pointer">
                Recurring Roster
                <FieldTooltip content={rosterFieldHelp.recurrence} />
              </Label>
            </div>

            {#if editEnableRecurrence}
              <div class="space-y-4 bg-muted/50 p-4 rounded-md">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div class="space-y-2">
                    <Label for="edit-recurrence-day">Day of Week</Label>
                    <select
                      id="edit-recurrence-day"
                      bind:value={editRecurrenceDayOfWeek}
                      disabled={saving}
                      class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <option value={0}>Sunday</option>
                      <option value={1}>Monday</option>
                      <option value={2}>Tuesday</option>
                      <option value={3}>Wednesday</option>
                      <option value={4}>Thursday</option>
                      <option value={5}>Friday</option>
                      <option value={6}>Saturday</option>
                    </select>
                  </div>

                  <div class="space-y-2">
                    <Label for="edit-recurrence-time">Time (Local)</Label>
                    <Input
                      id="edit-recurrence-time"
                      type="time"
                      bind:value={editRecurrenceTime}
                      disabled={saving}
                    />
                  </div>
                </div>

                <div class="space-y-2">
                  <Label for="edit-recurrence-end">End Date (Optional)</Label>
                  <DateTimePicker
                    id="edit-recurrence-end"
                    bind:value={editRecurrenceEndDate}
                    disabled={saving}
                    placeholder="No end date"
                    openUpward={true}
                  />
                </div>
              </div>
            {/if}
          </CardContent>
        </Panel>
        </div>
      {/if}

      {#if commsEnabled}
        <RosterVoiceSettings bind:value={editVoice} groups={editVCGroups} guildId={serverId} rosterId={roster.snowflakeID} template={roster.template} disabled={saving} />
      {/if}
      </div>
    </PageBody>
    <PageFooter>
      <Button
        type="button"
        variant="outline"
        onclick={cancelEdit}
        disabled={saving}>
        Cancel
      </Button>
      <Button
        type="button"
        disabled={saving || isValidating || hasValidationErrors}
        onclick={saveChanges}
      >
        {isValidating ? 'Validating...' : saving ? 'Saving...' : 'Save Changes'}
      </Button>
    </PageFooter>
  </Page>
{/if}
<HangarScheduleFloatingButton rosterName={editTitle} startTime={hangarStartTimeSeconds} />
