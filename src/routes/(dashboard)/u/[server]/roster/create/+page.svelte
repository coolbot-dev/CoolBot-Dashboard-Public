<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount, onDestroy } from 'svelte';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import DateTimePicker from '$lib/components/DateTimePickerCustom.svelte';
  import FieldTooltip from '$lib/components/FieldTooltip.svelte';
  import MentionResolutionHint from '$lib/components/MentionResolutionHint.svelte';
  import Predictions from '$lib/components/roster/Predictions.svelte';
  import { rosterStore } from '$lib/stores/rosterStore';
  import { createRoster, getRosterBannedWords } from '$lib/client/rosterRealtime';
  import { rosterFieldHelp } from '$lib/data/rosterFieldHelp';
  import TagListEditor from '$lib/components/roster/TagListEditor.svelte';
  import { CardContent } from '$lib/components/ui/card';
  import { Page, PageBody, PageFooter, PageState } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Textarea } from '$lib/components/ui/textarea';
  import { Label } from '$lib/components/ui/label';
  import { Switch } from '$lib/components/ui/switch';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { ScrollArea } from '$lib/components/ui/scroll-area';
  import RosterEditorVariation3_Sidebar from '$lib/components/roster/variations/RosterEditorVariation3_Sidebar.svelte';
  import HangarScheduleFloatingButton from '$lib/components/roster/HangarScheduleFloatingButton.svelte';
  import ImageUploadZone from '$lib/components/ImageUploadZone.svelte';
  import {
    addRoleToVcGroup,
    addSubRoleToVcGroup,
    moveRoleToVcGroup
  } from '$lib/utils/rosterEditorState';
  import { validateRosterRoleLimits } from '$lib/utils/rosterRoleLimits';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  // Form state
  let name = $state('');
  let description = $state('');
  let location = $state('');
  let tagsArray = $state<string[]>([]);
  let startTime = $state('');
  let readyTimeOffset = $state('30');
  let dateParamProcessed = $state(false);
  
  // Set date from query parameter immediately (runs before component renders)
  $effect(() => {
    // Only process once when page loads
    if (dateParamProcessed) return;
    
    // Track the URL to re-run when it changes
    const url = page.url;
    const dateParam = url.searchParams.get('date');
    if (dateParam && (!startTime || startTime.trim() === '')) {
      try {
        const [year, month, day] = dateParam.split('-').map(Number);
        // Validate the date values directly without creating a Date object
        // This avoids any timezone or date rollover issues
        if (year && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
          // Use the parsed values directly - don't create a Date and re-extract
          // This ensures we use exactly what was passed in the URL
          const yearStr = String(year);
          const monthStr = String(month).padStart(2, '0');
          const dayStr = String(day).padStart(2, '0');
          // Default to noon (12:00 PM) for better UX
          const hourStr = '12';
          const minuteStr = '00';
          startTime = `${yearStr}-${monthStr}-${dayStr}T${hourStr}:${minuteStr}`;
          dateParamProcessed = true;
        }
      } catch (e) {
        console.error('Failed to parse date parameter:', e);
        dateParamProcessed = true; // Mark as processed even on error to avoid retrying
      }
    } else if (!dateParam) {
      // No date param, mark as processed
      dateParamProcessed = true;
    }
  });
  let isTemplate = $state(false);
  let channelId = $state('');
  let vcGroups: Array<{ id: string; name: string; order: number; pttEnabled?: boolean; roles: Record<string, any> }> = $state([]);
  
  // Validation state
  let validationErrors: string[] = $state([]);
  let invalidFields: Record<string, { maxMembers?: boolean; roleName?: boolean; bannedWord?: string; subRoleCapacity?: boolean; whitelistRole?: boolean; whitelistVcGroup?: boolean }> = $state({});
  let invalidVCGroupOrders: Record<number, boolean> = $state({});
  
  const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
  const allowedImageTypes = ['image/png', 'image/jpeg', 'image/webp'];
  const fileInputId = 'roster-media-input';

  type ServerRoleOption = { object_id: string; object_name?: string; name?: string; colorRaw?: number };

  let imageFile = $state<File | null>(null);
  let imagePreview = $state<string | null>(null);
  /** When set, user uploaded via ImageUploadZone (UploadThing); up to 4 URLs */
  let uploadThingMediaUrls = $state<string[]>([]);
  let imageError = $state('');
  let templateMediaUrls = $state<string[]>([]);
  let imageFileName = $derived(
    uploadThingMediaUrls.length > 0
      ? `${uploadThingMediaUrls.length} image${uploadThingMediaUrls.length === 1 ? '' : 's'} (UploadThing)`
      : imageFile
        ? imageFile.name
        : templateMediaUrls.length > 0
          ? `${templateMediaUrls.length} from template`
          : 'No media selected'
  );

  // Get available Discord roles and channels from server
  const serverRoles = $derived(((data.server as any)?.roles || []) as ServerRoleOption[]);
  const textChannels = $derived((data.server as any)?.channels?.filter((c: any) => c.type === 0) || []);
  const voiceChannels = $derived((data.server as any)?.channels?.filter((c: any) => c.type === 2) || []);
  
  // Search state for each role's required roles selector (using string keys for vcGroups structure)
  let roleSearchTerms = $state<Record<string, string>>({});
  // Expanded state for each role's required roles selector (using string keys for vcGroups structure)
  let roleSelectorsExpanded = $state<Record<string, boolean>>({});
  
  // Autocomplete state (for showing ghost text)
  let showRosterNameAutocomplete = $state(false);
  
  // Load historical data and extract suggestions (min 2 occurrences)
  const MIN_OCCURRENCES = 2;
  
  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  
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
        if (normalizedName) {
          nameCounts.set(normalizedName, (nameCounts.get(normalizedName) || 0) + 1);
        }
      }
    });
    
    // Also check archived rosters if available
    const archivedRosters = $rosterStore.archivedRosters || [];
    archivedRosters.forEach((roster: any) => {
      if (roster?.name && roster.guildID === serverId) {
        const normalizedName = roster.name.trim();
        if (normalizedName) {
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
      if (roster?.roles && roster.guildID === serverId) {
        Object.values(roster.roles).forEach((role: any) => {
          if (role?.roleName) {
            const normalizedName = role.roleName.trim();
            if (normalizedName) {
              roleNameCounts.set(normalizedName, (roleNameCounts.get(normalizedName) || 0) + 1);
            }
          }
        });
      }
    });
    
    // Also check archived rosters
    const archivedRosters = $rosterStore.archivedRosters || [];
    archivedRosters.forEach((roster: any) => {
      if (roster?.roles && roster.guildID === serverId) {
        Object.values(roster.roles).forEach((role: any) => {
          if (role?.roleName) {
            const normalizedName = role.roleName.trim();
            if (normalizedName) {
              roleNameCounts.set(normalizedName, (roleNameCounts.get(normalizedName) || 0) + 1);
            }
          }
        });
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
  const rosterNameSuggestion = $derived.by(() => {
    if (!name.trim() || historicalRosterNames.length === 0) return null;
    const searchTerm = name.toLowerCase();
    const matches = historicalRosterNames.filter(rosterName => 
      rosterName.toLowerCase().startsWith(searchTerm)
    );
    if (matches.length === 0) return null;
    // Return the full match (for correct capitalization)
    return matches[0];
  });

  // Get the completion part for display
  const rosterNameSuggestionSuffix = $derived.by(() => {
    if (!rosterNameSuggestion) return null;
    return rosterNameSuggestion.substring(name.length);
  });
  
  // Handle Tab key for roster name completion
  function handleRosterNameKeydown(event: KeyboardEvent) {
    if (event.key === 'Tab' || event.code === 'Tab') {
      const suggestion = rosterNameSuggestion;
      if (suggestion) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        name = suggestion; // Replace with full suggestion (correct capitalization)
        showRosterNameAutocomplete = false;
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      showRosterNameAutocomplete = false;
    }
  }
  
  // Recurrence state
  let enableRecurrence = $state(false);
  let recurrenceDayOfWeek = $state(0); // 0 = Sunday
  let recurrenceTime = $state('12:30'); // HH:MM format
  let recurrenceEndDate = $state('');

  // UI state
  let creating = $state(false);
  let loadingTemplate = $state(false);
  
  // Banned words and whitelist state
  let bannedWords = $state<string[]>([]);
  let whitelistedRoleNames = $state<string[]>([]);
  let whitelistedVcGroupNames = $state<string[]>([]);
  let loadingBannedWords = $state(false);

  const basePath = $derived(`/u/${serverId}/roster`);

  // For exec hangar floating button: start time in Unix seconds when valid
  const hangarStartTimeSeconds = $derived.by(() => {
    if (startTime) {
      const t = new Date(startTime).getTime();
      if (!isNaN(t)) return Math.floor(t / 1000);
    }
    return null;
  });
  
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
    for (const vcGroup of vcGroups) {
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
    for (const vcGroup of vcGroups) {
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

  // Validation
  function validateVCGroups(): boolean {
    const fields: Record<string, { maxMembers?: boolean; roleName?: boolean; bannedWord?: string; subRoleCapacity?: boolean; whitelistRole?: boolean; whitelistVcGroup?: boolean }> = {};
    const vcGroupOrderErrors: Record<number, boolean> = {};
    let hasErrors = false;

    // Check for duplicate order values
    const orderCounts: Record<number, number[]> = {};
    for (let vgIdx = 0; vgIdx < vcGroups.length; vgIdx++) {
      const order = vcGroups[vgIdx].order || 0;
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

    for (let vgIdx = 0; vgIdx < vcGroups.length; vgIdx++) {
      const vcGroup = vcGroups[vgIdx];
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

    const roleLimitError = validateRosterRoleLimits(vcGroups);
    if (roleLimitError) {
      fields['roster-role-limits'] = { roleLimits: roleLimitError };
      hasErrors = true;
    }

    invalidFields = fields;
    return hasErrors;
  }

  // Keep invalidFields (and whitelist/banned-word highlights) in sync while editing
  $effect(() => {
    if (vcGroups.length > 0 || whitelistedRoleNames.length > 0 || whitelistedVcGroupNames.length > 0) {
      validateVCGroups();
    }
  });

  // Helper function to generate IDs
  function generateId(): string {
    return crypto.randomUUID().replace(/-/g, '').substring(0, 16);
  }

  // Helper function to convert vcGroups Array to Record for API
  function vcGroupsArrayToRecord(vcGroupsArray: Array<{ id: string; name: string; order: number; pttEnabled?: boolean; roles: Record<string, any> }>): Record<string, any> {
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
        pttEnabled: Boolean(vcGroup.pttEnabled),
        roles: cleanedRoles
      };
    }
    
    return result;
  }

  // VC Group management
  function addVCGroup() {
    vcGroups = [
      ...vcGroups,
      {
        id: generateId(),
        name: 'New VC Group',
        order: vcGroups.length,
        pttEnabled: false,
        roles: {}
      }
    ];
  }

  function deleteVCGroup(vcGroupIdx: number) {
    vcGroups = vcGroups.filter((_, i) => i !== vcGroupIdx);
    // Reorder remaining groups
    vcGroups = vcGroups.map((vg, idx) => ({ ...vg, order: idx }));
  }

  function addRole(vcGroupIdx: number) {
    const nextGroups = addRoleToVcGroup(vcGroups, vcGroupIdx, generateId);
    if (nextGroups) {
      vcGroups = nextGroups;
    }
  }

  function deleteRole(vcGroupIdx: number, roleId: string) {
    const vcGroup = vcGroups[vcGroupIdx];
    if (!vcGroup) return;
    delete vcGroup.roles[roleId];
    vcGroups = [...vcGroups];
  }

  function addSubRole(vcGroupIdx: number, roleId: string) {
    const nextGroups = addSubRoleToVcGroup(vcGroups, vcGroupIdx, roleId, generateId);
    if (nextGroups) {
      vcGroups = nextGroups;
    }
  }

  function handleMoveRoleToVcGroup(fromVgIdx: number, roleId: string, toVgIdx: number) {
    const nextGroups = moveRoleToVcGroup(vcGroups, fromVgIdx, roleId, toVgIdx);
    if (nextGroups) {
      vcGroups = nextGroups;
    }
  }

  function deleteSubRole(vcGroupIdx: number, roleId: string, subRoleId: string) {
    const vcGroup = vcGroups[vcGroupIdx];
    if (!vcGroup) return;
    const role = vcGroup.roles[roleId];
    if (!role || !role.subRoles) return;
    delete role.subRoles[subRoleId];
    if (Object.keys(role.subRoles).length === 0) {
      role.subRoles = null;
    } else {
      // Auto-calculate parent role capacity from sum of remaining sub-roles
      // If any sub-role is unlimited (<= 0), parent is unlimited (0)
      const hasUnlimited = Object.values(role.subRoles).some((sr: any) => sr.maxMembers <= 0);
      role.maxMembers = hasUnlimited ? 0 : Object.values(role.subRoles).reduce((total: number, sr: any) => total + (sr.maxMembers || 0), 0);
    }
    vcGroups = [...vcGroups];
  }

  function clearImagePreview() {
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    imagePreview = null;
  }

  function resetImageSelection() {
    clearImagePreview();
    imageFile = null;
    uploadThingMediaUrls = [];
    templateMediaUrls = [];
    imageError = '';
    const input = typeof document !== 'undefined'
      ? (document.getElementById(fileInputId) as HTMLInputElement | null)
      : null;
    if (input) input.value = '';
  }

  function handleImageChange(event: Event) {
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
    imageFile = file;
    imagePreview = URL.createObjectURL(file);
  }

  function onRosterMediaUploaded(files: { ufsUrl: string }[]) {
    if (files.length === 0) return;
    clearImagePreview();
    imageFile = null;
    uploadThingMediaUrls = files.map((f) => f.ufsUrl).slice(0, 4);
    imagePreview = uploadThingMediaUrls[0] ?? null;
    imageError = '';
  }

  async function uploadRosterMediaFile(file: File, rosterId?: string) {
    throw new Error('Legacy media upload endpoint is disabled. Use the Upload widget.');
  }

  onDestroy(() => {
    clearImagePreview();
  });

  function triggerFileSelect() {
    if (creating) return;
    const input = typeof document !== 'undefined'
      ? (document.getElementById(fileInputId) as HTMLInputElement | null)
      : null;
    input?.click();
  }

  function handleMediaKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      triggerFileSelect();
    }
  }

  // Validation
  let isFormValid = $derived(
    name.trim() !== '' &&
    description.trim() !== '' &&
    location.trim() !== '' &&
    (isTemplate || startTime !== '') &&
    description.length <= 500 &&
    Object.keys(invalidFields).length === 0 &&
    !hasRolesWithBannedWords() &&
    !hasWhitelistViolations() &&
    vcGroups.length > 0 &&
    vcGroups.some(vg => Object.keys(vg.roles).length > 0)
  );


  // Load template data if template query param is present
  onMount(async () => {
    // Load banned words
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
          
          // Pre-populate form with template data
          name = template.name;
          description = template.description || '';
          location = template.rondevous || '';
          tagsArray = template.tags && Array.isArray(template.tags) ? [...template.tags] : [];
          readyTimeOffset = template.readyTimeOffset !== null && template.readyTimeOffset !== undefined ? template.readyTimeOffset.toString() : '30';
          
          // Copy template media if it exists
          if (template.mediaUrls && Array.isArray(template.mediaUrls)) {
            templateMediaUrls = template.mediaUrls.filter((u: any) => u && String(u).trim()).slice(0, 4);
            imagePreview = templateMediaUrls[0] ?? null;
          } else if (template.mediaUrl || template.imageUrl) {
            templateMediaUrls = [template.mediaUrl || template.imageUrl];
            imagePreview = templateMediaUrls[0];
          }
          
          // Copy vcGroups from template (backend handles migration)
          if (template.vcGroups) {
            vcGroups = Object.values(template.vcGroups)
              .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
              .map((vcGroup: any) => {
                const newVCGroupId = generateId();
                const newRoles: Record<string, any> = {};
                
                // Copy roles without members
                for (const [roleId, role] of Object.entries(vcGroup.roles || {})) {
                  const newRoleId = generateId();
                  const typedRole = role as any;
                  newRoles[newRoleId] = {
                    ...typedRole,
                    id: newRoleId,
                    memberIDs: [],
                    tentativeMemberIDs: [],
                    leaderID: null,
                    vcGroup: vcGroup.name
                  };
                  
                  // Copy sub-roles if they exist
                  if (typedRole.subRoles) {
                    const newSubRoles: Record<string, any> = {};
                    for (const [subRoleId, subRole] of Object.entries(typedRole.subRoles)) {
                      const newSubRoleId = generateId();
                      newSubRoles[newSubRoleId] = {
                        ...(subRole as any),
                        id: newSubRoleId,
                        memberIDs: [],
                        tentativeMemberIDs: [],
                        leaderID: null,
                        vcGroup: vcGroup.name
                      };
                    }
                    newRoles[newRoleId].subRoles = newSubRoles;
                  }
                }
                
                return {
                  id: newVCGroupId,
                  name: vcGroup.name,
                  order: vcGroup.order || 0,
                  pttEnabled: Boolean(vcGroup.pttEnabled),
                  roles: newRoles
                };
              });
          } else if (template.roles) {
            // Fallback: create default VC Group from old roles structure
            const rolesList = Object.values(template.roles).filter((r: any) => r.id !== 'none');
            if (rolesList.length > 0) {
              const newVCGroupId = generateId();
              const newRoles: Record<string, any> = {};
              for (const role of rolesList) {
                const typedRole = role as any;
                const newRoleId = generateId();
                newRoles[newRoleId] = {
                  ...typedRole,
                  id: newRoleId,
                  memberIDs: [],
                  tentativeMemberIDs: [],
                  leaderID: null,
                  requiredRoleIds: typedRole.requiredRoleIds || [],
                  subRoles: typedRole.subRoles || null,
                  allowOverflow: typedRole.allowOverflow || false,
                  maxOverflowRoles: typedRole.maxOverflowRoles || 0,
                  requiredFirstSubRoleId: typedRole.requiredFirstSubRoleId || null,
                  baseRoleId: null
                };
              }
              vcGroups = [{
                id: newVCGroupId,
                name: 'Default Group',
                order: 0,
                pttEnabled: false,
                roles: newRoles
              }];
            }
          }
          
          // Ensure at least one VC Group with one role
          if (vcGroups.length === 0) {
            vcGroups = [{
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
        } else {
          console.error('Failed to load template:', templateId);
        }
      } catch (e) {
        console.error('Error loading template:', e);
      } finally {
        loadingTemplate = false;
      }
    }
    
    // Load archived roster data if archived query param is present
    if (archivedId) {
      loadingTemplate = true;
      try {
        const archived = await rosterStore.getArchivedRoster(archivedId, serverId);
        if (archived) {
          
          // Pre-populate form with archived roster data (same as template)
          name = archived.name;
          description = archived.description || '';
          location = archived.rondevous || '';
          tags = archived.tags ? archived.tags.join(', ') : '';
          readyTimeOffset = archived.readyTimeOffset !== null && archived.readyTimeOffset !== undefined ? archived.readyTimeOffset.toString() : '30';
          
          // Copy archived media if it exists
          if (archived.mediaUrls && Array.isArray(archived.mediaUrls)) {
            templateMediaUrls = archived.mediaUrls.filter((u: any) => u && String(u).trim()).slice(0, 4);
            imagePreview = templateMediaUrls[0] ?? null;
          } else if (archived.mediaUrl || archived.imageUrl) {
            templateMediaUrls = [archived.mediaUrl || archived.imageUrl];
            imagePreview = templateMediaUrls[0];
          }
          
          // Copy vcGroups from archived roster (backend handles migration)
          if (archived.vcGroups) {
            vcGroups = Object.values(archived.vcGroups)
              .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
              .map((vcGroup: any) => {
                const newVCGroupId = generateId();
                const newRoles: Record<string, any> = {};
                
                // Copy roles without members
                for (const [roleId, role] of Object.entries(vcGroup.roles || {})) {
                  const newRoleId = generateId();
                  const typedRole = role as any;
                  newRoles[newRoleId] = {
                    ...typedRole,
                    id: newRoleId,
                    memberIDs: [],
                    tentativeMemberIDs: [],
                    leaderID: null,
                    vcGroup: vcGroup.name
                  };
                  
                  // Copy sub-roles if they exist
                  if (typedRole.subRoles) {
                    const newSubRoles: Record<string, any> = {};
                    for (const [subRoleId, subRole] of Object.entries(typedRole.subRoles)) {
                      const newSubRoleId = generateId();
                      newSubRoles[newSubRoleId] = {
                        ...(subRole as any),
                        id: newSubRoleId,
                        memberIDs: [],
                        tentativeMemberIDs: [],
                        leaderID: null,
                        vcGroup: vcGroup.name
                      };
                    }
                    newRoles[newRoleId].subRoles = newSubRoles;
                  }
                }
                
                return {
                  id: newVCGroupId,
                  name: vcGroup.name,
                  order: vcGroup.order || 0,
                  pttEnabled: Boolean(vcGroup.pttEnabled),
                  roles: newRoles
                };
              });
          } else if (archived.roles) {
            // Fallback: create default VC Group from old roles structure
            const rolesList = Object.values(archived.roles).filter((r: any) => r.id !== 'none');
            if (rolesList.length > 0) {
              const newVCGroupId = generateId();
              const newRoles: Record<string, any> = {};
              for (const role of rolesList) {
                const typedRole = role as any;
                const newRoleId = generateId();
                newRoles[newRoleId] = {
                  ...typedRole,
                  id: newRoleId,
                  memberIDs: [],
                  tentativeMemberIDs: [],
                  leaderID: null,
                  requiredRoleIds: typedRole.requiredRoleIds || [],
                  subRoles: typedRole.subRoles || null,
                  allowOverflow: typedRole.allowOverflow || false,
                  maxOverflowRoles: typedRole.maxOverflowRoles || 0,
                  requiredFirstSubRoleId: typedRole.requiredFirstSubRoleId || null,
                  baseRoleId: null
                };
              }
              vcGroups = [{
                id: newVCGroupId,
                name: 'Default Group',
                order: 0,
                pttEnabled: false,
                roles: newRoles
              }];
            }
          }
          
          // Ensure at least one VC Group with one role
          if (vcGroups.length === 0) {
            vcGroups = [{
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
        } else {
          console.error('Failed to load archived roster:', archivedId);
        }
      } catch (e) {
        console.error('Error loading archived roster:', e);
      } finally {
        loadingTemplate = false;
      }
    }
  });

  async function handleSubmit() {
    // Validate before submitting
    const hasInvalid = validateVCGroups();
    if (hasInvalid) {
      toast.error(validateRosterRoleLimits(vcGroups) ?? 'Please fix all highlighted errors before creating.');
      return;
    }
    
    if (!isFormValid || creating) return;

    creating = true;
    validationErrors = [];

    try {
      // Tags are already a normalized array from TagListEditor
      const tagsList = tagsArray.slice(0, 10);

      // Convert vcGroups array to Record format
      const vcGroupsRecord = vcGroupsArrayToRecord(vcGroups);

      // Build recurrence object
      let recurrence = null;
      if (isTemplate && enableRecurrence) {
        // Parse local time and convert to UTC
        const [localHour, localMinute] = recurrenceTime.split(':').map(n => parseInt(n));
        
        // Create a date on the selected day of week to get the correct UTC conversion
        const today = new Date();
        const currentDay = today.getDay(); // 0=Sunday
        const targetDay = recurrenceDayOfWeek; // 0=Sunday
        const daysUntilTarget = (targetDay - currentDay + 7) % 7;
        const targetDate = new Date(today);
        targetDate.setDate(today.getDate() + daysUntilTarget);
        targetDate.setHours(localHour, localMinute, 0, 0);
        
        // Get UTC day of week (might be different if time crosses midnight)
        const utcDay = targetDate.getUTCDay(); // 0=Sunday
        
        recurrence = {
          dayOfWeek: utcDay,
          hour: targetDate.getUTCHours(),
          minute: targetDate.getUTCMinutes(),
          endDate: recurrenceEndDate ? Math.floor(new Date(recurrenceEndDate).getTime() / 1000) : null,
          enabled: true
        };
      }

      let mediaUrls: string[] = [];
      if (uploadThingMediaUrls.length > 0) {
        mediaUrls = uploadThingMediaUrls;
      } else if (imageFile) {
        try {
          const url = await uploadRosterMediaFile(imageFile);
          mediaUrls = [url];
        } catch (uploadError) {
          console.error('Roster media upload failed:', uploadError);
          imageError = 'Legacy media upload is unavailable. Use the upload widget instead.';
          mediaUrls = [];
        }
      } else if (templateMediaUrls.length > 0) {
        mediaUrls = templateMediaUrls;
      }

      const rosterId = crypto.randomUUID().replace(/-/g, '').substring(0, 16);
      const rosterPayload = {
        channelID: channelId || null,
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
        name: name.trim(),
        description: description.trim(),
        startTime: (isTemplate || !startTime) ? null : Math.floor(new Date(startTime).getTime() / 1000),
        readyTimeOffset: readyTimeOffset ? parseInt(readyTimeOffset) : 30,
        rondevous: location.trim(),
        tags: tagsList,
        recurrence: recurrence || null,
        parentTemplateId: null,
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
        template: isTemplate,
        memberCount: 0,
        mediaUrl: mediaUrls[0] ?? null,
        mediaUrls: mediaUrls.length > 0 ? mediaUrls.slice(0, 4) : null,
        vcGroups: vcGroupsRecord || null
      };

      const created = await createRoster(rosterPayload);

      // Invalidate cache before redirecting
      rosterStore.invalidate();

      // Redirect to the newly created roster
      const createdRosterId = created?.snowflakeID || rosterId;
      if (createdRosterId) {
        goto(`${basePath}/${createdRosterId}`);
      } else {
        goto(`${basePath}/list`);
      }
      resetImageSelection();
    } catch (error) {
      console.error('Error creating roster:', error);
      toast.fail(error, 'Failed to create roster');
    } finally {
      creating = false;
    }
  }
</script>

<svelte:head>
  <title>Create Roster - {(data.server as any)?.object_name || (data.server as any)?.name}</title>
</svelte:head>

<Page>
  {#if !data.canCreateRoster}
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
    <PageBody>
      <div class="w-full space-y-6">
      <Predictions
        serverId={serverId || ''}
        tags={tagsArray}
        {startTime}
        title={name}
      />

      {#if loadingTemplate}
        <div class="flex items-center gap-2 text-info">
          <LoadingSpinner size="small" />
          <span>Loading template data...</span>
        </div>
      {/if}

            <form id="roster-create-form" onsubmit={(e) => { e.preventDefault(); handleSubmit(); }} class="space-y-6">
              <!-- Name -->
              <div class="space-y-2" data-guide="roster-name">
                <Label for="roster-name" class="flex items-center gap-2">
                  Name *
                  <FieldTooltip content={rosterFieldHelp.name} />
                </Label>
                <div class="relative">
                  <div class="relative bg-background border border-input rounded-md has-[:focus-visible]:border-ring has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background overflow-hidden">
                    {#if showRosterNameAutocomplete && rosterNameSuggestionSuffix}
                      <div class="absolute inset-0 pointer-events-none flex items-center z-0 rounded-md" style="padding-left: 0.75rem; padding-right: 0.75rem;">
                        <span class="text-muted-foreground/40 whitespace-pre text-sm md:text-sm" style="line-height: 2.5rem; font-family: inherit;">{name}<span class="text-muted-foreground/60">{rosterNameSuggestionSuffix}</span></span>
                      </div>
                    {/if}
                    <Input
                      id="roster-name"
                      type="text"
                      bind:value={name}
                      placeholder="Roster name"
                      required
                      disabled={creating}
                      autocomplete="off"
                      data-form-type="other"
                      onkeydown={(e) => {
                        handleRosterNameKeydown(e);
                      }}
                      onfocus={() => { showRosterNameAutocomplete = true; }}
                      onblur={() => { 
                        setTimeout(() => { showRosterNameAutocomplete = false; }, 200);
                      }}
                      class="relative z-10 bg-transparent border-0 focus-visible:ring-0 focus-visible:ring-offset-0 rounded-md"
                    />
                  </div>
                  {#if showRosterNameAutocomplete && rosterNameSuggestionSuffix}
                    <p class="text-xs text-muted-foreground mt-2">Press <kbd class="px-1 py-0.5 text-xs font-semibold text-foreground bg-muted border border-border rounded">Tab</kbd> to complete</p>
                  {/if}
                </div>
              </div>

              <!-- Description -->
              <div class="space-y-2" data-guide="roster-description">
                <Label for="roster-description" class="flex items-center gap-2">
                  Description *
                  <FieldTooltip content={rosterFieldHelp.description} />
                </Label>
                <Textarea
                  id="roster-description"
                  bind:value={description}
                  mentionAutocomplete={{ serverId: data.serverId }}
                  placeholder="Enter description"
                  maxlength={500}
                  required
                  disabled={creating}
                  class="min-h-[100px]"
                />
                <div class="text-sm text-muted-foreground text-right">{description.length}/500</div>
                <MentionResolutionHint content={description} serverId={data.serverId} />
              </div>

              <!-- Location -->
              <div class="space-y-2" data-guide="roster-location">
                <Label for="roster-location" class="flex items-center gap-2">
                  Location *
                  <FieldTooltip content={rosterFieldHelp.location} />
                </Label>
                <Input
                  id="roster-location"
                  type="text"
                  bind:value={location}
                  placeholder="Location"
                  required
                  disabled={creating}
                />
              </div>

              <!-- Tags -->
              <div class="space-y-2" data-guide="roster-tags">
                <Label for="tag-list-editor" class="flex items-center gap-2">
                  Tags
                  <FieldTooltip content={rosterFieldHelp.tags} />
                </Label>
                <TagListEditor
                  id="roster-tags"
                  bind:tags={tagsArray}
                  disabled={creating}
                  placeholder="e.g. PVP, COMBAT, MINING-OP"
                />
              </div>

              <!-- Media Upload -->
              <div class="space-y-2" data-guide="roster-media">
                <Label for="roster-image" class="flex items-center gap-2">
                  Roster Media (up to 4 images)
                  <FieldTooltip content="Optional images for the Discord roster post. PNG, JPG, or WebP up to 4 MB each." />
                </Label>
                <div class="space-y-2">
                  {#if imagePreview}
                    <button
                      type="button"
                      class="relative inline-block max-w-[360px] rounded-lg overflow-hidden border cursor-pointer p-0 border-0 bg-transparent text-left"
                      aria-label="Change roster media"
                      onclick={triggerFileSelect}
                    >
                      <img src={imagePreview} alt="Selected roster media" class="max-h-[200px] w-auto" />
                      <div class="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity pointer-events-none">
                        <span class="text-2xl">✎</span>
                      </div>
                    </button>
                    <Button type="button" variant="outline" size="sm" onclick={resetImageSelection} disabled={creating}>
                      Clear selected media
                    </Button>
                  {:else}
                    <ImageUploadZone
                      endpoint="rosterMedia"
                      label="Drop images here or click to choose (up to 4)"
                      onComplete={onRosterMediaUploaded}
                      onError={(msg: string) => (imageError = msg)}
                    />
                  {/if}
                  <input
                    id={fileInputId}
                    class="hidden"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onchange={handleImageChange}
                  />
                  {#if imageError}
                    <div class="p-2 bg-destructive/10 text-destructive text-sm rounded">{imageError}</div>
                  {/if}
                </div>
              </div>

              <!-- Channel Selection -->
              {#if !isTemplate && textChannels.length > 0}
                <div class="space-y-2" data-guide="roster-channel">
                  <Label for="roster-channel">Post to Channel (Optional)</Label>
                  <select
                    id="roster-channel"
                    bind:value={channelId}
                    disabled={creating}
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

              <!-- Start Time -->
              <div class="space-y-2" data-guide="roster-start-time">
                <Label for="roster-start-time" class="flex items-center gap-2">
                  Start Time {isTemplate ? '' : '*'}
                  <FieldTooltip content={rosterFieldHelp.startTime} />
                </Label>
                <DateTimePicker
                  id="roster-start-time"
                  bind:value={startTime}
                  required={!isTemplate}
                  disabled={creating || isTemplate}
                  placeholder={isTemplate ? "Templates don't require a start time" : "Select the date and time when the roster event starts"}
                />
              </div>

              <!-- Ready Time Offset -->
              <div class="space-y-2" data-guide="roster-ready-time">
                <Label for="roster-ready-time" class="flex items-center gap-2">
                  Ready Time Offset (minutes)
                  <FieldTooltip content={rosterFieldHelp.readyTimeOffset} />
                </Label>
                <Input
                  id="roster-ready-time"
                  type="number"
                  min="0"
                  step="1"
                  bind:value={readyTimeOffset}
                  placeholder="Minutes before start time (default: 30)"
                  disabled={creating}
                />
              </div>

              <!-- VC Groups Section -->
              <div data-guide="roles-section">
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
                  
                  <RosterEditorVariation3_Sidebar
                      vcGroups={vcGroups}
                      disabled={creating}
                      {invalidFields}
                      {invalidVCGroupOrders}
                      {serverRoles}
                      whitelistedRoleNames={whitelistedRoleNames}
                      whitelistedVcGroupNames={whitelistedVcGroupNames}
                      voiceChannels={voiceChannels}
                      roleSelectorsExpanded={roleSelectorsExpanded}
                      roleSearchTerms={roleSearchTerms}
                      onAddVCGroup={addVCGroup}
                      onUpdateVCGroup={(vgIdx, updates) => {
                        Object.assign(vcGroups[vgIdx], updates);
                        vcGroups = [...vcGroups];
                      }}
                      onMoveVCGroup={(vgIdx, direction) => {
                        if (direction === 'up' && vgIdx > 0) {
                          const newGroups = [...vcGroups];
                          [newGroups[vgIdx - 1], newGroups[vgIdx]] = [newGroups[vgIdx], newGroups[vgIdx - 1]];
                          // Update order values
                          newGroups[vgIdx - 1].order = vgIdx - 1;
                          newGroups[vgIdx].order = vgIdx;
                          vcGroups = newGroups;
                        } else if (direction === 'down' && vgIdx < vcGroups.length - 1) {
                          const newGroups = [...vcGroups];
                          [newGroups[vgIdx], newGroups[vgIdx + 1]] = [newGroups[vgIdx + 1], newGroups[vgIdx]];
                          // Update order values
                          newGroups[vgIdx].order = vgIdx;
                          newGroups[vgIdx + 1].order = vgIdx + 1;
                          vcGroups = newGroups;
                        }
                      }}
                      onDeleteVCGroup={(vgIdx) => deleteVCGroup(vgIdx)}
                      onAddRole={(vgIdx) => addRole(vgIdx)}
                      onUpdateRole={(vgIdx, roleId, updates) => {
                        const vcGroup = vcGroups[vgIdx];
                        const role = vcGroup?.roles[roleId];
                        if (!role || !vcGroup) return;
                        
                        // Check if any values actually changed before updating
                        let hasChanges = false;
                        for (const [key, value] of Object.entries(updates)) {
                          if (role[key as keyof typeof role] !== value) {
                            hasChanges = true;
                            break;
                          }
                        }
                        
                        if (!hasChanges) return;
                        
                        // Create updated role object
                        let updatedRole = { ...role, ...updates };
                        let shouldShowToast = false;
                        
                        // If updating maxMembers for a role without sub-roles, check if we need to disable overflow
                        if (updates.maxMembers !== undefined && (!role.subRoles || Object.keys(role.subRoles).length === 0)) {
                          const newMaxMembers = updates.maxMembers;
                          // If role becomes unlimited (0 or -1) and overflow is enabled, disable it
                          if ((newMaxMembers === 0 || newMaxMembers === -1) && role.allowOverflow) {
                            updatedRole.allowOverflow = false;
                            updatedRole.maxOverflowRoles = 0;
                            updatedRole.requiredFirstSubRoleId = null;
                            shouldShowToast = true;
                          }
                        }
                        
                        // Create new objects for all levels to ensure proper reactivity
                        const updatedRoles = { ...vcGroup.roles, [roleId]: updatedRole };
                        const updatedVCGroup = { ...vcGroup, roles: updatedRoles };
                        const updatedVCGroups = [...vcGroups];
                        updatedVCGroups[vgIdx] = updatedVCGroup;
                        vcGroups = updatedVCGroups;
                        
                        // Show toast if overflow was disabled
                        if (shouldShowToast) {
                          toast.warning('Overflow has been disabled because the role has unlimited membership.', { duration: 4000 });
                        }
                      }}
                      onMoveRole={(vgIdx, roleId, direction) => {
                        const vcGroup = vcGroups[vgIdx];
                        if (!vcGroup || !vcGroup.roles) return;

                        const roleEntries = Object.entries(vcGroup.roles);
                        const roleIndex = roleEntries.findIndex(([id]) => id === roleId);

                        if (roleIndex === -1) return;

                        const newRoleEntries = [...roleEntries];
                        if (direction === 'up' && roleIndex > 0) {
                          [newRoleEntries[roleIndex - 1], newRoleEntries[roleIndex]] = [newRoleEntries[roleIndex], newRoleEntries[roleIndex - 1]];
                        } else if (direction === 'down' && roleIndex < newRoleEntries.length - 1) {
                          [newRoleEntries[roleIndex], newRoleEntries[roleIndex + 1]] = [newRoleEntries[roleIndex + 1], newRoleEntries[roleIndex]];
                        } else {
                          return;
                        }

                        const newRoles: Record<string, any> = {};
                        newRoleEntries.forEach(([id, role]) => {
                          newRoles[id] = role;
                        });

                        vcGroups[vgIdx].roles = newRoles;
                        vcGroups = [...vcGroups];
                      }}
                      onMoveRoleToVcGroup={handleMoveRoleToVcGroup}
                      onDeleteRole={(vgIdx, roleId) => deleteRole(vgIdx, roleId)}
                      onAddSubRole={(vgIdx, roleId) => addSubRole(vgIdx, roleId)}
                      onUpdateSubRole={(vgIdx, roleId, subRoleId, updates) => {
                        const vcGroup = vcGroups[vgIdx];
                        const role = vcGroup?.roles[roleId];
                        const subRole = role?.subRoles?.[subRoleId];
                        if (!subRole || !role || !vcGroup) return;
                        
                        // Store old values
                        const oldSubRoleMax = subRole.maxMembers;
                        const oldParentMax = role.maxMembers;
                        
                        // Create new sub-role object with updates
                        const updatedSubRole = { ...subRole, ...updates };
                        
                        // If updating maxMembers, calculate new parent role capacity
                        let updatedRole = role;
                        let needsUpdate = false;
                        
                        if (updates.maxMembers !== undefined) {
                          // Create updated sub-roles object
                          const updatedSubRoles = { ...role.subRoles, [subRoleId]: updatedSubRole };
                          
                          const hasUnlimited = Object.values(updatedSubRoles).some((sr: any) => sr.maxMembers <= 0);
                          const parentMax = hasUnlimited ? 0 : Object.values(updatedSubRoles).reduce((total: number, sr: any) => total + (sr.maxMembers || 0), 0);
                          
                          // Build updated role object
                          updatedRole = { ...role, subRoles: updatedSubRoles };
                          
                          // Only update parent maxMembers if it changed
                          if (parentMax !== oldParentMax) {
                            updatedRole.maxMembers = parentMax;
                            needsUpdate = true;
                          }
                          
                          // If sub-role becomes unlimited and overflow is enabled, disable overflow
                          if (hasUnlimited && role.allowOverflow) {
                            updatedRole.allowOverflow = false;
                            updatedRole.maxOverflowRoles = 0;
                            updatedRole.requiredFirstSubRoleId = null;
                            needsUpdate = true;
                            
                            // Show toast notification
                            toast.warning('Overflow has been disabled because a sub-role has unlimited membership.', { duration: 4000 });
                          }
                          
                          // Only update if sub-role maxMembers changed or parent/overflow changed
                          if (updates.maxMembers !== oldSubRoleMax || needsUpdate) {
                            // Create new objects for all levels to ensure proper reactivity
                            const updatedRoles = { ...vcGroup.roles, [roleId]: updatedRole };
                            const updatedVCGroup = { ...vcGroup, roles: updatedRoles };
                            const updatedVCGroups = [...vcGroups];
                            updatedVCGroups[vgIdx] = updatedVCGroup;
                            vcGroups = updatedVCGroups;
                          }
                        } else {
                          // For non-maxMembers updates, just update the sub-role
                          const updatedSubRoles = { ...role.subRoles, [subRoleId]: updatedSubRole };
                          const updatedRoles = { ...vcGroup.roles, [roleId]: { ...role, subRoles: updatedSubRoles } };
                          const updatedVCGroup = { ...vcGroup, roles: updatedRoles };
                          const updatedVCGroups = [...vcGroups];
                          updatedVCGroups[vgIdx] = updatedVCGroup;
                          vcGroups = updatedVCGroups;
                        }
                      }}
                      onMoveSubRole={(vgIdx, roleId, subRoleId, direction) => {
                        const vcGroup = vcGroups[vgIdx];
                        const role = vcGroup?.roles[roleId];
                        if (!role || !role.subRoles) return;

                        const subRoleEntries = Object.entries(role.subRoles);
                        const subRoleIndex = subRoleEntries.findIndex(([id]) => id === subRoleId);

                        if (subRoleIndex === -1) return;

                        const newSubRoleEntries = [...subRoleEntries];
                        if (direction === 'up' && subRoleIndex > 0) {
                          [newSubRoleEntries[subRoleIndex - 1], newSubRoleEntries[subRoleIndex]] = [newSubRoleEntries[subRoleIndex], newSubRoleEntries[subRoleIndex - 1]];
                        } else if (direction === 'down' && subRoleIndex < newSubRoleEntries.length - 1) {
                          [newSubRoleEntries[subRoleIndex], newSubRoleEntries[subRoleIndex + 1]] = [newSubRoleEntries[subRoleIndex + 1], newSubRoleEntries[subRoleIndex]];
                        } else {
                          return;
                        }

                        const newSubRoles: Record<string, any> = {};
                        newSubRoleEntries.forEach(([id, subRole]) => {
                          newSubRoles[id] = subRole;
                        });

                        role.subRoles = newSubRoles;
                        vcGroups = [...vcGroups];
                      }}
                      onDeleteSubRole={(vgIdx, roleId, subRoleId) => deleteSubRole(vgIdx, roleId, subRoleId)}
                      onToggleRoleSelector={(key) => {
                        roleSelectorsExpanded[key] = !roleSelectorsExpanded[key];
                        roleSelectorsExpanded = { ...roleSelectorsExpanded };
                      }}
                      onUpdateRoleSearch={(key, term) => {
                        roleSearchTerms[key] = term;
                        roleSearchTerms = { ...roleSearchTerms };
                      }}
                      onToggleRequiredRole={(key, discordRoleId, checked) => {
                        // Parse key to find the role/sub-role
                        const parts = key.split('-');
                        if (parts.length === 2) {
                          // Main role: vgIdx-roleId
                          const [vgIdx, roleId] = parts;
                          const role = vcGroups[parseInt(vgIdx)]?.roles[roleId];
                          if (role) {
                            if (!role.requiredRoleIds) role.requiredRoleIds = [];
                            if (checked) {
                              role.requiredRoleIds = [...role.requiredRoleIds, discordRoleId];
                            } else {
                              role.requiredRoleIds = role.requiredRoleIds.filter((id: string) => id !== discordRoleId);
                            }
                            vcGroups = [...vcGroups];
                          }
                        } else if (parts.length >= 3) {
                          // Sub-role: vgIdx-roleId-subRoleId
                          const [vgIdx, roleId, ...subRoleIdParts] = parts;
                          const subRoleId = subRoleIdParts.join('-');
                          const subRole = vcGroups[parseInt(vgIdx)]?.roles[roleId]?.subRoles?.[subRoleId];
                          if (subRole) {
                            if (!subRole.requiredRoleIds) subRole.requiredRoleIds = [];
                            if (checked) {
                              subRole.requiredRoleIds = [...subRole.requiredRoleIds, discordRoleId];
                            } else {
                              subRole.requiredRoleIds = subRole.requiredRoleIds.filter((id: string) => id !== discordRoleId);
                            }
                            vcGroups = [...vcGroups];
                          }
                        }
                      }}
                    />
              </div>

              <!-- Template Toggle -->
              <div class="flex items-center space-x-2" data-guide="roster-template">
                <Switch
                  id="template-toggle"
                  bind:checked={isTemplate}
                  disabled={creating}
                />
                <Label for="template-toggle" class="flex items-center gap-2 cursor-pointer">
                  Create as Template
                  <FieldTooltip content={rosterFieldHelp.template} />
                </Label>
              </div>

              <!-- Recurrence Section -->
              {#if isTemplate}
                <div data-guide="roster-recurrence" class="rounded-lg border border-border bg-card">
                  <CardContent class="pt-6 space-y-4">
                    <div class="flex items-center space-x-2">
                      <Switch
                        id="recurrence-toggle"
                        bind:checked={enableRecurrence}
                        disabled={creating}
                      />
                      <Label for="recurrence-toggle" class="flex items-center gap-2 cursor-pointer">
                        Make this a Recurring Roster
                        <FieldTooltip content={rosterFieldHelp.recurrence} />
                      </Label>
                    </div>

                    {#if enableRecurrence}
                      <div class="space-y-4 bg-muted/50 p-4 rounded-md">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div class="space-y-2">
                            <Label for="recurrence-day">Day of Week</Label>
                            <select
                              id="recurrence-day"
                              bind:value={recurrenceDayOfWeek}
                              disabled={creating}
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
                            <Label for="recurrence-time">Time (Local)</Label>
                            <Input
                              id="recurrence-time"
                              type="time"
                              bind:value={recurrenceTime}
                              disabled={creating}
                            />
                          </div>
                        </div>

                        <div class="space-y-2">
                          <Label for="recurrence-end-date">End Date (Optional)</Label>
                          <DateTimePicker
                            id="recurrence-end-date"
                            bind:value={recurrenceEndDate}
                            disabled={creating}
                            placeholder="No end date"
                            openUpward={true}
                          />
                        </div>
                      </div>
                    {/if}
                  </CardContent>
                </div>
              {/if}

            </form>
      </div>
    </PageBody>
    <PageFooter>
      <Button
        type="button"
        variant="outline"
        onclick={() => goto(`${basePath}/list`)}
        disabled={creating}>
        Cancel
      </Button>
      <Button
        type="submit"
        form="roster-create-form"
        disabled={!isFormValid || creating}>
        {creating ? 'Creating...' : 'Create Roster'}
      </Button>
    </PageFooter>
  {/if}
</Page>
<HangarScheduleFloatingButton rosterName={name} startTime={hangarStartTimeSeconds} />
