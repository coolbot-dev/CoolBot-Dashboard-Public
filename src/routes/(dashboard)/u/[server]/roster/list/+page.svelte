<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import { truncateMarkdown } from '$lib/utils/markdown';
  import { rosterStore } from '$lib/stores/rosterStore';
  import { getRosterBannedWords } from '$lib/client/rosterRealtime';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import '$lib/styles/status-rows.css';
  import { Badge } from '$lib/components/ui/badge';
  import type { BadgeVariant } from '$lib/components/ui/badge/badge.svelte';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Label } from '$lib/components/ui/label';
  import { Popover, PopoverContent, PopoverTrigger } from '$lib/components/ui/popover';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { ScrollArea } from '$lib/components/ui/scroll-area';
  import * as Dialog from '$lib/components/ui/dialog';
  import * as Table from '$lib/components/ui/table';
  import { ChevronDown, RefreshCw } from 'lucide-svelte';
  import RosterPageHelpButton from '$lib/components/roster/RosterPageHelpButton.svelte';
  import { Callout, Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import type { PageData } from './$types';

  type RosterStatusFilter = 'linked' | 'draft' | 'template';

  const UNTAGGED_FILTER_VALUE = '__untagged__';
  const STATUS_FILTER_OPTIONS: Array<{
    value: RosterStatusFilter;
    label: string;
    requiresElevatedAccess?: boolean;
  }> = [
    { value: 'linked', label: 'Linked' },
    { value: 'draft', label: 'Drafts', requiresElevatedAccess: true },
    { value: 'template', label: 'Templates', requiresElevatedAccess: true }
  ];

  let { data }: { data: PageData } = $props();
  // Get roster data from the store (reactive) with deduplication
  const rostersData = $derived.by(() => {
    const allRosters = [
      ...$rosterStore.linkedRosters,
      ...$rosterStore.draftRosters,
      ...$rosterStore.templateRosters
    ];
    
    // Deduplicate by snowflakeID - keep first occurrence
    const seen = new Set();
    return allRosters.filter((roster: any) => {
      if (!roster?.snowflakeID) return false;
      if (seen.has(roster.snowflakeID)) return false;
      seen.add(roster.snowflakeID);
      return true;
    });
  });

  // State
  let searchTerm = $state('');
  let selectedStatuses = $state<Set<RosterStatusFilter>>(new Set());
  let selectedOrganizers = $state<Set<string>>(new Set());
  let selectedTags = $state<Set<string>>(new Set());
  let sortBy = $state<'date' | 'name' | 'status' | 'organizer'>('date');
  let sortDirection = $state<'asc' | 'desc'>('desc');
  let pendingSavedStatuses = $state<RosterStatusFilter[] | null>(null);
  let pendingSavedOrganizers = $state<string[] | null>(null);
  let pendingSavedTags = $state<string[] | null>(null);
  let filterStateLoaded = $state(false);
  let filtersInitialized = $state(false);
  let previousStatusValues: RosterStatusFilter[] = [];
  let previousOrganizerValues: string[] = [];
  let previousTagValues: string[] = [];
  
  // Delete/Archive modal state
  let showDeleteConfirm = $state(false);
  let deleteError = $state('');
  let isDeleting = $state(false);
  let rosterToDelete = $state<any>(null);
  
  // Banned words and whitelist state
  let bannedWords = $state<string[]>([]);
  let whitelistedRoleNames = $state<string[]>([]);
  let whitelistedVcGroupNames = $state<string[]>([]);
  let loadingBannedWords = $state(false);

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  // Show loading when store is loading OR when we have a server but store has no data for it yet (avoids flashing "No rosters" before layout effect runs)
  const loading = $derived(
    $rosterStore.loading ||
    (serverId != null && ($rosterStore.serverId !== serverId || ($rosterStore.lastFetched == null && !$rosterStore.loading)))
  );
  const basePath = $derived(`/u/${serverId}/roster`);
  const hasElevatedRosterAccess = $derived(data.canManageRoster || data.canCreateRoster);
  const availableStatusOptions = $derived.by(() =>
    STATUS_FILTER_OPTIONS.filter((option) => !option.requiresElevatedAccess || hasElevatedRosterAccess)
  );
  const availableStatusValues = $derived.by(() => availableStatusOptions.map((option) => option.value));
  
  // Check if a role name contains any banned words
  function containsBannedWord(roleName: string): boolean {
    if (!roleName || bannedWords.length === 0) return false;
    const lowerRoleName = roleName.toLowerCase();
    return bannedWords.some(word => lowerRoleName.includes(word.toLowerCase()));
  }

  // Collect all role names and VC group names from a roster (vcGroups or legacy roles)
  function getRosterRoleAndVcGroupNames(roster: any): { roleNames: string[]; vcGroupNames: string[] } {
    const roleNames: string[] = [];
    const vcGroupNames: string[] = [];
    if (roster?.vcGroups && typeof roster.vcGroups === 'object') {
      for (const vcGroup of Object.values(roster.vcGroups) as any[]) {
        if (vcGroup?.name?.trim()) vcGroupNames.push(vcGroup.name.trim());
        if (!vcGroup?.roles) continue;
        for (const role of Object.values(vcGroup.roles) as any[]) {
          if (role?.roleName?.trim()) roleNames.push(role.roleName.trim());
          if (role?.subRoles) {
            for (const sub of Object.values(role.subRoles) as any[]) {
              if (sub?.roleName?.trim()) roleNames.push(sub.roleName.trim());
            }
          }
        }
      }
    }
    if (roster?.roles && typeof roster.roles === 'object') {
      for (const role of Object.values(roster.roles) as any[]) {
        if (role?.id !== 'none' && role?.roleName?.trim()) roleNames.push(role.roleName.trim());
      }
    }
    return { roleNames, vcGroupNames };
  }
  
  // Check if roster has any roles with banned words (vcGroups or legacy roles)
  function rosterHasBannedWords(roster: any): boolean {
    if (bannedWords.length === 0) return false;
    const { roleNames } = getRosterRoleAndVcGroupNames(roster);
    return roleNames.some((name) => containsBannedWord(name));
  }

  // Check if roster has whitelist violations (role or VC group name not in allowed list)
  function rosterHasWhitelistViolations(roster: any): boolean {
    if (whitelistedRoleNames.length === 0 && whitelistedVcGroupNames.length === 0) return false;
    const { roleNames, vcGroupNames } = getRosterRoleAndVcGroupNames(roster);
    const allowedRoleLower = new Set(whitelistedRoleNames.map((w) => w?.trim().toLowerCase()).filter(Boolean));
    const allowedVcGroupLower = new Set(whitelistedVcGroupNames.map((w) => w?.trim().toLowerCase()).filter(Boolean));
    if (whitelistedRoleNames.length > 0 && roleNames.some((n) => !allowedRoleLower.has(n.toLowerCase()))) return true;
    if (whitelistedVcGroupNames.length > 0 && vcGroupNames.some((n) => !allowedVcGroupLower.has(n.toLowerCase()))) return true;
    return false;
  }
  
  // Load saved filter state from localStorage on mount
  onMount(() => {
    if (!serverId) {
      filterStateLoaded = true;
      return;
    }

    try {
      const savedState = localStorage.getItem(`roster_list_filters_${serverId}`);
      if (savedState) {
        const state = JSON.parse(savedState);
        if (state.searchTerm !== undefined) searchTerm = state.searchTerm;
        if (state.sortBy && ['date', 'name', 'status', 'organizer'].includes(state.sortBy)) {
          sortBy = state.sortBy;
        }
        if (state.sortDirection && ['asc', 'desc'].includes(state.sortDirection)) {
          sortDirection = state.sortDirection;
        }

        pendingSavedStatuses = getSavedStatusSelection(state);
        pendingSavedOrganizers = getSavedTextSelection(state, 'selectedOrganizers', 'organizerFilter');
        pendingSavedTags = getSavedTextSelection(state, 'selectedTags', 'tagFilter');
      }
    } catch (e) {
      console.error('Failed to load filter state:', e);
    } finally {
      filterStateLoaded = true;
    }
  });

  // Ensure rosters are loading when list is the first roster page; load banned words once we have data
  onMount(async () => {
    if (serverId) {
      const hasDataForServer = $rosterStore.serverId === serverId && $rosterStore.lastFetched != null;
      if (!hasDataForServer && !$rosterStore.loading) {
        void loadRostersData();
      }

      loadingBannedWords = true;
      try {
        const result = await getRosterBannedWords(serverId, rostersData[0]?.snowflakeID);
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

  // Save filter state to localStorage whenever it changes
  $effect(() => {
    if (!serverId || !filterStateLoaded || !filtersInitialized) return;

    try {
      const state = {
        searchTerm,
        selectedStatuses: Array.from(selectedStatuses),
        selectedOrganizers: Array.from(selectedOrganizers),
        selectedTags: Array.from(selectedTags),
        sortBy,
        sortDirection
      };
      localStorage.setItem(`roster_list_filters_${serverId}`, JSON.stringify(state));
    } catch (e) {
      console.error('Failed to save filter state:', e);
    }
  });

  $effect(() => {
    if (!serverId || !filterStateLoaded || loading || filtersInitialized) return;

    selectedStatuses = buildSelectedSet(pendingSavedStatuses, availableStatusValues);
    selectedOrganizers = buildSelectedSet(pendingSavedOrganizers, uniqueOrganizers);
    selectedTags = buildSelectedSet(pendingSavedTags, uniqueTagValues);
    filtersInitialized = true;
  });

  $effect(() => {
    if (!filtersInitialized) return;

    const nextSelectedStatuses = new Set(untrack(() => selectedStatuses));
    const nextSelectedOrganizers = new Set(untrack(() => selectedOrganizers));
    const nextSelectedTags = new Set(untrack(() => selectedTags));

    if (pendingSavedStatuses == null && previousStatusValues.length === 0 && availableStatusValues.length > 0 && nextSelectedStatuses.size === 0) {
      availableStatusValues.forEach((value) => nextSelectedStatuses.add(value));
    }

    const previouslyAllStatusesSelected = areAllSelected(nextSelectedStatuses, previousStatusValues);
    if (previouslyAllStatusesSelected && previousStatusValues.length > 0 && availableStatusValues.length !== previousStatusValues.length) {
      nextSelectedStatuses.clear();
      availableStatusValues.forEach((value) => nextSelectedStatuses.add(value));
    }

    const validStatusValues = new Set(availableStatusValues);
    const nextStatuses = Array.from(nextSelectedStatuses).filter((value) => validStatusValues.has(value));
    if (nextStatuses.length !== nextSelectedStatuses.size) {
      nextSelectedStatuses.clear();
      nextStatuses.forEach((value) => nextSelectedStatuses.add(value));
    }

    if (pendingSavedOrganizers == null && previousOrganizerValues.length === 0 && uniqueOrganizers.length > 0 && nextSelectedOrganizers.size === 0) {
      uniqueOrganizers.forEach((value) => nextSelectedOrganizers.add(value));
    }

    const previouslyAllOrganizersSelected = areAllSelected(nextSelectedOrganizers, previousOrganizerValues);
    if (previouslyAllOrganizersSelected && previousOrganizerValues.length > 0 && uniqueOrganizers.length !== previousOrganizerValues.length) {
      nextSelectedOrganizers.clear();
      uniqueOrganizers.forEach((value) => nextSelectedOrganizers.add(value));
    }

    const validOrganizers = new Set(uniqueOrganizers);
    const nextOrganizers = Array.from(nextSelectedOrganizers).filter((value) => validOrganizers.has(value));
    if (nextOrganizers.length !== nextSelectedOrganizers.size) {
      nextSelectedOrganizers.clear();
      nextOrganizers.forEach((value) => nextSelectedOrganizers.add(value));
    }

    if (pendingSavedTags == null && previousTagValues.length === 0 && uniqueTagValues.length > 0 && nextSelectedTags.size === 0) {
      uniqueTagValues.forEach((value) => nextSelectedTags.add(value));
    }

    const previouslyAllTagsSelected = areAllSelected(nextSelectedTags, previousTagValues);
    if (previouslyAllTagsSelected && previousTagValues.length > 0 && uniqueTagValues.length !== previousTagValues.length) {
      nextSelectedTags.clear();
      uniqueTagValues.forEach((value) => nextSelectedTags.add(value));
    }

    const validTags = new Set(uniqueTagValues);
    const nextTags = Array.from(nextSelectedTags).filter((value) => validTags.has(value));
    if (nextTags.length !== nextSelectedTags.size) {
      nextSelectedTags.clear();
      nextTags.forEach((value) => nextSelectedTags.add(value));
    }

    if (!setsEqual(nextSelectedStatuses, untrack(() => selectedStatuses))) {
      selectedStatuses = nextSelectedStatuses;
    }

    if (!setsEqual(nextSelectedOrganizers, untrack(() => selectedOrganizers))) {
      selectedOrganizers = nextSelectedOrganizers;
    }

    if (!setsEqual(nextSelectedTags, untrack(() => selectedTags))) {
      selectedTags = nextSelectedTags;
    }

    previousStatusValues = [...availableStatusValues];
    previousOrganizerValues = [...uniqueOrganizers];
    previousTagValues = [...uniqueTagValues];
  });

  // Load rosters using the roster store (with caching)
  async function loadRostersData() {
    try {
      const hasCreateOrManage = data.canManageRoster || data.canCreateRoster;
      await rosterStore.revalidateRosters(serverId, hasCreateOrManage, true);
    } catch (error) {
      console.error('Error loading rosters:', error);
    }
  }

  // Get unique organizers for filter dropdown
  let uniqueOrganizers = $derived.by(() => {
    const organizers = new Set<string>();
    rostersData.forEach((roster: any) => {
      if (!roster.archived) {
        const name = getOrganizerName(roster);
        organizers.add(name);
      }
    });
    return Array.from(organizers).sort();
  });

  // Get unique tags for filter dropdown
  let uniqueTagValues = $derived.by(() => {
    const tags = new Set<string>();
    let hasUntaggedRoster = false;
    rostersData.forEach((roster: any) => {
      if (roster.archived) return;
      const rosterTags = getRosterTagValues(roster);
      if (rosterTags.includes(UNTAGGED_FILTER_VALUE)) hasUntaggedRoster = true;
      rosterTags
        .filter((tag) => tag !== UNTAGGED_FILTER_VALUE)
        .forEach((tag) => tags.add(tag));
    });
    const values = Array.from(tags).sort();
    if (hasUntaggedRoster) values.unshift(UNTAGGED_FILTER_VALUE);
    return values;
  });

  const hasActiveMultiSelectFilters = $derived.by(() =>
    filtersInitialized && (
      !areAllSelected(selectedStatuses, availableStatusValues) ||
      !areAllSelected(selectedOrganizers, uniqueOrganizers) ||
      !areAllSelected(selectedTags, uniqueTagValues)
    )
  );

  const hasActiveFilters = $derived.by(() => searchTerm.trim().length > 0 || hasActiveMultiSelectFilters);

  // Filtered and sorted rosters
  let filteredRosters = $derived.by(() => {
    let filtered = rostersData;

    // ALWAYS exclude archived rosters from main list (they belong in archive page)
    filtered = filtered.filter((r: any) => !r.archived);

    // Apply search filter
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter((r: any) => 
        r.name?.toLowerCase().includes(search) ||
        r.description?.toLowerCase().includes(search) ||
        getOrganizerName(r).toLowerCase().includes(search)
      );
    }

    // Apply status filter
    if (filtersInitialized && !areAllSelected(selectedStatuses, availableStatusValues)) {
      filtered = filtered.filter((r: any) => selectedStatuses.has(getRosterStatusKey(r)));
    }

    // Apply organizer filter
    if (filtersInitialized && !areAllSelected(selectedOrganizers, uniqueOrganizers)) {
      filtered = filtered.filter((r: any) => selectedOrganizers.has(getOrganizerName(r)));
    }

    // Apply tag filter
    if (filtersInitialized && !areAllSelected(selectedTags, uniqueTagValues)) {
      filtered = filtered.filter((r: any) =>
        getRosterTagValues(r).some((tag) => selectedTags.has(tag))
      );
    }

    // Sort
    filtered = [...filtered].sort((a, b) => {
      let comparison = 0;
      
      if (sortBy === 'date') {
        comparison = (a.startTime || 0) - (b.startTime || 0);
      } else if (sortBy === 'name') {
        comparison = (a.name || '').localeCompare(b.name || '');
      } else if (sortBy === 'status') {
        comparison = getRosterStatusKey(a).localeCompare(getRosterStatusKey(b));
      } else if (sortBy === 'organizer') {
        const aOrg = getOrganizerName(a);
        const bOrg = getOrganizerName(b);
        comparison = aOrg.localeCompare(bOrg);
      }

      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return filtered;
  });

  const nonTemplateFilteredRosters = $derived.by(() =>
    filteredRosters.filter((r: any) => !r.template)
  );

  /** Templates only, grouped by organizer (order within each group follows the main list sort). */
  const templateRostersGrouped = $derived.by(() => {
    const buckets = new Map<string, any[]>();
    for (const r of filteredRosters) {
      if (!r?.template) continue;
      const org = getOrganizerName(r);
      if (!buckets.has(org)) buckets.set(org, []);
      buckets.get(org)!.push(r);
    }
    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([organizer, rosters]) => ({ organizer, rosters }));
  });

  /** Organizer names whose template rows are collapsed in the main table. */
  let templateOrganizerCollapsed = $state<Set<string>>(new Set());

  function toggleTemplateOrganizerSection(organizer: string, e: MouseEvent) {
    e.stopPropagation();
    const next = new Set(templateOrganizerCollapsed);
    if (next.has(organizer)) next.delete(organizer);
    else next.add(organizer);
    templateOrganizerCollapsed = next;
  }

  // Format date
  function formatDate(timestamp: number | null): string {
    if (!timestamp) return 'No date';
    const date = new Date(timestamp * 1000);
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric', 
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  // Get status badge
  const STATUS_ROW_CLASS: Record<string, string> = {
    Linked: 'status-linked',
    Draft: 'status-draft',
    Template: 'status-template',
    Archived: 'status-archived'
  };

  function getStatus(roster: any): { text: string; variant: BadgeVariant } {
    if (roster.archived) return { text: 'Archived', variant: 'muted' };
    if (roster.template) return { text: 'Template', variant: 'info' };
    if (roster.draft) return { text: 'Draft', variant: 'warning' };
    return { text: 'Linked', variant: 'success' };
  }

  // Get organizer info - uses 'owner' APIMember object
  function getOrganizerAvatar(roster: any): string | null {
    return roster?.owner?.avatar_url || null;
  }

  function getOrganizerName(roster: any): string {
    return roster?.owner?.object_name || roster?.owner?.user_name || 'Unknown';
  }

  function getRosterStatusKey(roster: any): RosterStatusFilter {
    if (roster?.template) return 'template';
    if (roster?.draft) return 'draft';
    return 'linked';
  }

  function getRosterTagValues(roster: any): string[] {
    const normalizedTags = Array.isArray(roster?.tags)
      ? roster.tags.reduce((tags: string[], tag: unknown) => {
          const normalizedTag = typeof tag === 'string' ? tag.trim() : '';
          if (normalizedTag && !tags.includes(normalizedTag)) tags.push(normalizedTag);
          return tags;
        }, [])
      : [];

    return normalizedTags.length > 0 ? normalizedTags : [UNTAGGED_FILTER_VALUE];
  }

  function getTagFilterLabel(tag: string): string {
    return tag === UNTAGGED_FILTER_VALUE ? '(no tags)' : tag;
  }

  function isRosterStatusFilter(value: unknown): value is RosterStatusFilter {
    return value === 'linked' || value === 'draft' || value === 'template';
  }

  function getSavedStatusSelection(state: any): RosterStatusFilter[] | null {
    if (Array.isArray(state?.selectedStatuses)) {
      return state.selectedStatuses.filter(isRosterStatusFilter);
    }

    if (typeof state?.statusFilter === 'string') {
      if (state.statusFilter === 'all') return null;
      return isRosterStatusFilter(state.statusFilter) ? [state.statusFilter] : null;
    }

    return null;
  }

  function getSavedTextSelection(
    state: any,
    nextKey: 'selectedOrganizers' | 'selectedTags',
    legacyKey: 'organizerFilter' | 'tagFilter'
  ): string[] | null {
    if (Array.isArray(state?.[nextKey])) {
      return state[nextKey].filter((value: unknown): value is string => typeof value === 'string');
    }

    if (typeof state?.[legacyKey] === 'string') {
      return state[legacyKey] === 'all' ? null : [state[legacyKey]];
    }

    return null;
  }

  function buildSelectedSet<T extends string>(savedValues: T[] | null, availableValues: T[]): Set<T> {
    if (savedValues == null) return new Set(availableValues);

    const validValues = savedValues.filter((value): value is T => availableValues.includes(value));
    if (savedValues.length > 0 && validValues.length === 0 && availableValues.length > 0) {
      return new Set(availableValues);
    }

    return new Set(validValues);
  }

  function areAllSelected<T extends string>(selectedValues: Set<T>, allValues: T[]): boolean {
    return selectedValues.size === allValues.length && allValues.every((value) => selectedValues.has(value));
  }

  function setsEqual<T>(left: Set<T>, right: Set<T>): boolean {
    return left.size === right.size && Array.from(left).every((value) => right.has(value));
  }

  function getFilterSummary(selectedCount: number, totalCount: number, allLabel: string, emptyLabel: string): string {
    if (totalCount === 0) return emptyLabel;
    if (!filtersInitialized) return allLabel;
    if (selectedCount === totalCount) return allLabel;
    if (selectedCount === 0) return 'None selected';
    return `${selectedCount} of ${totalCount} selected`;
  }

  function getOrganizerInitials(roster: any): string {
    const name = getOrganizerName(roster);
    const words = name.split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[words.length - 1][0]).toUpperCase();
    }
    return name[0]?.toUpperCase() || '?';
  }

  // Navigate to roster detail
  function viewRoster(rosterId: string) {
    goto(`${basePath}/${rosterId}`);
  }

  // Get confirmed and tentative counts from roster (vcGroups or legacy roles)
  function getConfirmedAndTentativeCounts(roster: any): { confirmed: number; tentative: number } {
    const vcGroups = roster?.vcGroups ?? roster?.VcGroups;
    if (vcGroups && typeof vcGroups === 'object') {
      let confirmed = 0;
      let tentative = 0;
      for (const vcGroup of Object.values(vcGroups) as any[]) {
        const roles = vcGroup?.roles ?? vcGroup?.Roles;
        if (!roles || typeof roles !== 'object') continue;
        for (const role of Object.values(roles) as any[]) {
          confirmed += role?.memberIDs?.length || 0;
          tentative += role?.tentativeMemberIDs?.length || 0;
          const subRoles = role?.subRoles ?? role?.SubRoles;
          if (subRoles && typeof subRoles === 'object') {
            for (const sub of Object.values(subRoles) as any[]) {
              confirmed += sub?.memberIDs?.length || 0;
              tentative += sub?.tentativeMemberIDs?.length || 0;
            }
          }
        }
      }
      return { confirmed, tentative };
    }
    if (!roster?.roles) return { confirmed: 0, tentative: 0 };
    const confirmed = Object.values(roster.roles)
      .filter((r: any) => r.id !== 'none')
      .reduce((sum: number, r: any) => sum + (r.memberIDs?.length || 0), 0);
    return { confirmed, tentative: 0 };
  }

  // Total signed up (confirmed + tentative) for sorting/filtering
  function getSignedUpCount(roster: any): number {
    const { confirmed, tentative } = getConfirmedAndTentativeCounts(roster);
    return confirmed + tentative;
  }

  // Check if user is signed up - calculate from full roster data (vcGroups or legacy roles)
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
      role.memberIDs?.includes(userId)
    );
  }

  // Check if user can edit this roster
  function canEditRoster(roster: any): boolean {
    if (!data.currentUserDiscordId) return false;
    
    return (
      roster.ownerID === data.currentUserDiscordId || // User is owner (ownerID field)
      roster.owner?.object_id === data.currentUserDiscordId || // User is owner (owner object)
      (data.server as any)?.ownerId === data.currentUserDiscordId || // User is server owner
      data.canManageRoster // User has manage permission
    );
  }

  // Toggle sort
  function toggleSort(column: 'date' | 'name' | 'status' | 'organizer') {
    if (sortBy === column) {
      sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      sortBy = column;
      sortDirection = 'desc';
    }
  }

  function toggleStatusFilter(value: RosterStatusFilter) {
    const next = new Set(selectedStatuses);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    selectedStatuses = next;
  }

  function toggleOrganizerFilter(value: string) {
    const next = new Set(selectedOrganizers);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    selectedOrganizers = next;
  }

  function toggleTagFilter(value: string) {
    const next = new Set(selectedTags);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    selectedTags = next;
  }

  function selectAllStatuses() {
    selectedStatuses = new Set(availableStatusValues);
  }

  function deselectAllStatuses() {
    selectedStatuses = new Set();
  }

  function selectAllOrganizers() {
    selectedOrganizers = new Set(uniqueOrganizers);
  }

  function deselectAllOrganizers() {
    selectedOrganizers = new Set();
  }

  function selectAllTags() {
    selectedTags = new Set(uniqueTagValues);
  }

  function deselectAllTags() {
    selectedTags = new Set();
  }

  function clearFilters() {
    searchTerm = '';
    selectAllStatuses();
    selectAllOrganizers();
    selectAllTags();
  }

  // Handle delete/archive - show modal
  function handleDelete(roster: any) {
    rosterToDelete = roster;
    deleteError = '';
    showDeleteConfirm = true;
  }

  // Confirm delete/archive
  async function confirmDelete() {
    if (!rosterToDelete) return;
    const isDelete = rosterToDelete.draft || rosterToDelete.template;
    const action = isDelete ? 'delete' : 'archive';
    deleteError = '';
    isDeleting = true;
    try {
      // Use websocket mutation for delete/archive
      const { success, error } = await rosterStore.deleteOrArchiveRoster(rosterToDelete.snowflakeID, !isDelete);
      if (success) {
        showDeleteConfirm = false;
        rosterToDelete = null;
        await loadRostersData();
      } else {
        deleteError = error || `Failed to ${action} roster`;
      }
    } catch (error) {
      console.error(`${action} error:`, error);
      deleteError = `Failed to ${action} roster`;
    } finally {
      isDeleting = false;
    }
  }
</script>

<svelte:head>
  <title>Rosters - {(data.server as any)?.object_name || (data.server as any)?.name}</title>
</svelte:head>

<Page>
  <!-- Delete/Archive Dialog -->
  <Dialog.Root bind:open={showDeleteConfirm}>
    <Dialog.Content class="!max-w-md w-auto">
      <Dialog.Header>
        <Dialog.Title>
          {rosterToDelete?.draft || rosterToDelete?.template ? 'Delete' : 'Archive'} Roster?
        </Dialog.Title>
        <Dialog.Description>
          {#if rosterToDelete?.draft || rosterToDelete?.template}
            Are you sure you want to permanently delete "<strong>{rosterToDelete?.name}</strong>"? This action cannot be undone.
          {:else}
            Are you sure you want to archive "<strong>{rosterToDelete?.name}</strong>"? You can view it later in the Archive section.
          {/if}
        </Dialog.Description>
      </Dialog.Header>
      {#if deleteError}
        <Callout variant="danger">{deleteError}</Callout>
      {/if}
      <Dialog.Footer>
        <Button variant="destructive" onclick={confirmDelete} disabled={isDeleting}>
          {isDeleting ? (rosterToDelete?.draft || rosterToDelete?.template ? 'Deleting...' : 'Archiving...') : (rosterToDelete?.draft || rosterToDelete?.template ? 'Yes, Delete' : 'Yes, Archive')}
        </Button>
        <Button variant="outline" onclick={() => showDeleteConfirm = false} disabled={isDeleting}>
          Cancel
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>


  <PageToolbar>
    <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2" data-guide="filters" data-roster-tour="listFilters">
      <div class="w-72 max-w-full" data-roster-tour="listSearch">
        <Input
          type="text"
          placeholder="Search by name, description, or organizer..."
          bind:value={searchTerm}
          class="h-8 w-full"
        />
      </div>
          <div class="flex items-center gap-2">
            <Label class="text-muted-foreground whitespace-nowrap">Status</Label>
            <Popover>
              <PopoverTrigger class="inline-flex h-8 w-[190px] items-center justify-between rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
                {getFilterSummary(selectedStatuses.size, availableStatusOptions.length, 'All statuses', 'No statuses')}
                <ChevronDown class="h-4 w-4 opacity-50" />
              </PopoverTrigger>
              <PopoverContent class="w-[220px] p-0" align="start">
                <div class="flex items-center justify-between border-b px-3 py-2">
                  <span class="text-sm font-medium">Show only</span>
                  <div class="flex gap-1">
                    <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllStatuses}>All</Button>
                    <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={deselectAllStatuses}>None</Button>
                  </div>
                </div>
                {#if availableStatusOptions.length === 0}
                  <div class="px-3 py-4 text-sm text-muted-foreground">No statuses available</div>
                {:else}
                  <ScrollArea class="h-[220px] rounded-b-md border-t border-border/50">
                    <div class="space-y-1 p-2">
                      {#each availableStatusOptions as option}
                        <label class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent">
                          <Checkbox checked={selectedStatuses.has(option.value)} onCheckedChange={() => toggleStatusFilter(option.value)} />
                          <span>{option.label}</span>
                        </label>
                      {/each}
                    </div>
                  </ScrollArea>
                {/if}
              </PopoverContent>
            </Popover>
          </div>

          <div class="flex items-center gap-2">
            <Label class="text-muted-foreground whitespace-nowrap">Organizer</Label>
            <Popover>
              <PopoverTrigger class="inline-flex h-8 w-[220px] items-center justify-between rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
                {getFilterSummary(selectedOrganizers.size, uniqueOrganizers.length, 'All organizers', 'No organizers')}
                <ChevronDown class="h-4 w-4 opacity-50" />
              </PopoverTrigger>
              <PopoverContent class="w-[280px] p-0" align="start">
                <div class="flex items-center justify-between border-b px-3 py-2">
                  <span class="text-sm font-medium">Show only</span>
                  <div class="flex gap-1">
                    <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllOrganizers}>All</Button>
                    <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={deselectAllOrganizers}>None</Button>
                  </div>
                </div>
                {#if uniqueOrganizers.length === 0}
                  <div class="px-3 py-4 text-sm text-muted-foreground">No organizers yet</div>
                {:else}
                  <ScrollArea class="h-[240px] rounded-b-md border-t border-border/50">
                    <div class="space-y-1 p-2">
                      {#each uniqueOrganizers as organizer}
                        <label class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent">
                          <Checkbox checked={selectedOrganizers.has(organizer)} onCheckedChange={() => toggleOrganizerFilter(organizer)} />
                          <span>{organizer}</span>
                        </label>
                      {/each}
                    </div>
                  </ScrollArea>
                {/if}
              </PopoverContent>
            </Popover>
          </div>

          <div class="flex items-center gap-2">
            <Label class="text-muted-foreground whitespace-nowrap">Tag</Label>
            <Popover>
              <PopoverTrigger class="inline-flex h-8 w-[210px] items-center justify-between rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
                {getFilterSummary(selectedTags.size, uniqueTagValues.length, 'All tags', 'No tags')}
                <ChevronDown class="h-4 w-4 opacity-50" />
              </PopoverTrigger>
              <PopoverContent class="w-[260px] p-0" align="start">
                <div class="flex items-center justify-between border-b px-3 py-2">
                  <span class="text-sm font-medium">Show only</span>
                  <div class="flex gap-1">
                    <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllTags}>All</Button>
                    <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={deselectAllTags}>None</Button>
                  </div>
                </div>
                {#if uniqueTagValues.length === 0}
                  <div class="px-3 py-4 text-sm text-muted-foreground">No tags yet</div>
                {:else}
                  <ScrollArea class="h-[240px] rounded-b-md border-t border-border/50">
                    <div class="space-y-1 p-2">
                      {#each uniqueTagValues as tag}
                        <label class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent">
                          <Checkbox checked={selectedTags.has(tag)} onCheckedChange={() => toggleTagFilter(tag)} />
                          <span>{getTagFilterLabel(tag)}</span>
                        </label>
                      {/each}
                    </div>
                  </ScrollArea>
                {/if}
              </PopoverContent>
            </Popover>
          </div>


      {#if hasActiveMultiSelectFilters}
        <Button variant="ghost" size="sm" onclick={() => { selectAllStatuses(); selectAllOrganizers(); selectAllTags(); }}>
          Show all
        </Button>
      {/if}
    </div>
    {#snippet actions()}
      <RosterPageHelpButton />
      {#if data.canCreateRoster}
        <Button size="sm" data-guide="create-button" data-roster-tour="listCreate" onclick={() => goto(`${basePath}/new/edit`)}>
          + Create Roster
        </Button>
      {/if}
    {/snippet}
  </PageToolbar>

  <!-- Roster List -->
  <PageBody width="full" flush>
    {#if loading}
      <PageState variant="loading" skeleton="table" />
    {:else if filteredRosters.length === 0}
      <PageState
        variant="empty"
        title={hasActiveFilters ? 'No rosters match your filters' : 'No rosters found'}
      >
        {#if hasActiveFilters}
          <Button variant="outline" size="sm" onclick={clearFilters}>Clear filters</Button>
        {/if}
      </PageState>
    {:else}
      <div data-guide="roster-list" data-roster-tour="listTable">
        <!-- Native table: Table.Root wraps in an overflow container which would break the sticky header. -->
        <table class="w-full caption-bottom text-sm">
          <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
            <Table.Row>
              <Table.Head class="h-10 cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('name')}>
                Name {sortBy === 'name' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
              </Table.Head>
              <Table.Head class="h-10 cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('date')}>
                Date {sortBy === 'date' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
              </Table.Head>
              <Table.Head class="h-10 cursor-pointer hover:bg-muted/50" onclick={() => toggleSort('organizer')}>
                Organizer {sortBy === 'organizer' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
              </Table.Head>
              <Table.Head class="h-10">Tags</Table.Head>
              <Table.Head class="h-10">Members</Table.Head>
              <Table.Head class="h-10 w-[200px]">Actions</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each nonTemplateFilteredRosters as roster (roster.snowflakeID)}
              {@render rosterTableRow(roster)}
            {/each}
            {#each templateRostersGrouped as { organizer, rosters } (organizer)}
              {@const first = rosters[0]}
              {@const sectionCollapsed = templateOrganizerCollapsed.has(organizer)}
              <Table.Row
                class="organizer-template-group-header cursor-pointer border-b border-border/60 hover:bg-muted/40"
                onclick={(e) => toggleTemplateOrganizerSection(organizer, e)}
                data-guide="organizer-template-group"
              >
                <Table.Cell colspan={6} class="bg-muted/20 py-3">
                  <div class="flex items-center gap-3">
                    <ChevronDown
                      class="h-4 w-4 shrink-0 text-muted-foreground transition-transform {sectionCollapsed ? '-rotate-90' : ''}"
                    />
                    <Avatar class="h-9 w-9 shrink-0 border border-border/60">
                      {#if first && getOrganizerAvatar(first)}
                        <AvatarImage src={getOrganizerAvatar(first)} alt={organizer} />
                      {/if}
                      <AvatarFallback class="text-xs">{first ? getOrganizerInitials(first) : '?'}</AvatarFallback>
                    </Avatar>
                    <span class="min-w-0 font-medium">{organizer}</span>
                    <Badge variant="info" class="shrink-0">
                      Templates
                    </Badge>
                    <span class="text-sm text-muted-foreground">
                      {rosters.length} template{rosters.length === 1 ? '' : 's'}
                    </span>
                  </div>
                </Table.Cell>
              </Table.Row>
              {#if !sectionCollapsed}
                {#each rosters as roster (roster.snowflakeID)}
                  {@render rosterTableRow(roster)}
                {/each}
              {/if}
            {/each}
          </Table.Body>
        </table>
      </div>
    {/if}
  </PageBody></Page>

{#snippet rosterTableRow(roster: any)}
  {@const status = getStatus(roster)}
  <Table.Row
    class="cursor-pointer hover:bg-muted/50 {STATUS_ROW_CLASS[status.text] ?? ''}"
    onclick={() => viewRoster(roster.snowflakeID)}
  >
    <Table.Cell>
      <div class="flex flex-col gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-semibold {rosterHasBannedWords(roster) || rosterHasWhitelistViolations(roster) ? 'text-destructive' : ''}">{roster.name}</span>
          <Badge variant={status.variant}>{status.text}</Badge>
          {#if rosterHasBannedWords(roster)}
            <Badge variant="danger" class="flex items-center gap-1">
              <span class="font-bold">!</span>
              Banned Word
            </Badge>
          {/if}
          {#if rosterHasWhitelistViolations(roster)}
            <Badge variant="danger" class="flex items-center gap-1">
              <span class="font-bold">!</span>
              Not in whitelist
            </Badge>
          {/if}
          {#if isUserSignedUp(roster)}
            <Badge variant="success">✓ Signed Up</Badge>
          {/if}
          {#if roster.template && roster.recurrence?.enabled}
            <Badge variant="outline" class="flex items-center gap-2">
              <RefreshCw class="h-3 w-3" />
              Recurring
            </Badge>
          {/if}
        </div>
        {#if roster.description}
          <span class="text-sm text-muted-foreground">{truncateMarkdown(roster.description, 100)}</span>
        {/if}
      </div>
    </Table.Cell>
    <Table.Cell class="tabular-nums">{formatDate(roster.startTime)}</Table.Cell>
    <Table.Cell>
      <div class="flex items-center gap-2">
        <Avatar class="h-8 w-8">
          {#if getOrganizerAvatar(roster)}
            <AvatarImage src={getOrganizerAvatar(roster)} alt={getOrganizerName(roster)} />
          {/if}
          <AvatarFallback>{getOrganizerInitials(roster)}</AvatarFallback>
        </Avatar>
        <span class="text-sm">{getOrganizerName(roster)}</span>
      </div>
    </Table.Cell>
    <Table.Cell>
      {#if roster.tags && roster.tags.length > 0}
        <div class="flex flex-wrap gap-1">
          {#each roster.tags as tag}
            <Badge variant="outline" class="text-xs bg-primary/10 text-primary border-primary/30">{tag}</Badge>
          {/each}
        </div>
      {:else}
        <span class="text-muted-foreground italic">—</span>
      {/if}
    </Table.Cell>
    <Table.Cell class="tabular-nums">
      {@const counts = getConfirmedAndTentativeCounts(roster)}
      {#if counts.tentative > 0}
        <span title="Confirmed (tentative)">{counts.confirmed} ({counts.tentative})</span>
      {:else}
        {counts.confirmed}
      {/if}
    </Table.Cell>
    <Table.Cell onclick={(e) => e.stopPropagation()} data-guide="roster-actions">
      <div class="flex gap-2">
        {#if roster.template && data.canCreateRoster}
          <Button variant="outline" size="sm" onclick={() => goto(`${basePath}/new/edit?template=${roster.snowflakeID}`)}>
            Create
          </Button>
        {/if}
        {#if canEditRoster(roster)}
          <Button variant="outline" size="sm" onclick={() => goto(`${basePath}/${roster.snowflakeID}/edit`)}>
            Edit
          </Button>
          <Button variant="destructive" size="sm" onclick={() => handleDelete(roster)}>
            {roster.draft || roster.template ? 'Delete' : 'Archive'}
          </Button>
        {/if}
      </div>
    </Table.Cell>
  </Table.Row>
{/snippet}

<style>
  :global(.organizer-template-group-header) {
    border-left: 4px solid hsl(var(--info));
    background-color: hsl(var(--info) / 0.06);
  }
</style>

