<script lang="ts">
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { Button } from '$lib/components/ui/button';
  import DiscordEntityPicker from '$lib/components/ui/DiscordEntityPicker.svelte';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Switch } from '$lib/components/ui/switch';
  import { ScrollArea } from '$lib/components/ui/scroll-area';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { ChevronUp, ChevronDown, ChevronRight, ChevronLeft, X, Plus, ArrowRight, Layers, Users } from 'lucide-svelte';
  import FieldTooltip from '$lib/components/FieldTooltip.svelte';
  import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '$lib/components/ui/tooltip';
  import { rosterFieldHelp } from '$lib/data/rosterFieldHelp';
  import {
    canAddRoleToVcGroup,
    canAddSubRoleToRole,
    collectAllSubRoleIds,
    countSubRoles,
    countTopLevelRolesInVcGroup,
    countTotalTopLevelRoles,
    formatRoleCount,
    ROSTER_MAX_JOIN_SELECT_OPTIONS,
    ROSTER_MAX_ROLES_PER_VC_GROUP,
    ROSTER_MAX_SUB_ROLES_PER_ROLE
  } from '$lib/utils/rosterRoleLimits';
  import { ROSTER_TOUR_EDITOR_STARTED } from '$lib/roster/rosterTourEngine';
  import { colorFromId, colorFromIdWithAlpha } from '$lib/utils/collabColors';
  import { cn } from '$lib/utils.js';
  import type { RosterRole } from '$lib/types';

  interface VCGroup {
    id: string;
    name: string;
    order: number;
    pttEnabled?: boolean;
    roles: Record<string, RosterRole>;
  }

  interface Props {
    vcGroups: VCGroup[];
    disabled?: boolean;
    invalidFields?: Record<string, any>;
    invalidVCGroupOrders?: Record<number, boolean>;
    serverRoles?: Array<any>;
    voiceChannels?: Array<any>;
    roleSelectorsExpanded?: Record<string, boolean>;
    roleSearchTerms?: Record<string, string>;
    onAddVCGroup: () => void;
    onUpdateVCGroup: (vgIdx: number, updates: Partial<VCGroup>) => void;
    onMoveVCGroup?: (vgIdx: number, direction: 'up' | 'down') => void;
    onDeleteVCGroup: (vgIdx: number) => void;
    onAddRole: (vgIdx: number) => void;
    onUpdateRole: (vgIdx: number, roleId: string, updates: Partial<RosterRole>) => void;
    onMoveRole?: (vgIdx: number, roleId: string, direction: 'up' | 'down') => void;
    /** Move a role (and sub-roles) to another VC group by index. */
    onMoveRoleToVcGroup?: (fromVgIdx: number, roleId: string, toVgIdx: number) => void;
    onDeleteRole: (vgIdx: number, roleId: string) => void;
    onAddSubRole: (vgIdx: number, roleId: string) => void;
    onUpdateSubRole: (vgIdx: number, roleId: string, subRoleId: string, updates: Partial<RosterRole>) => void;
    onMoveSubRole?: (vgIdx: number, roleId: string, subRoleId: string, direction: 'up' | 'down') => void;
    onDeleteSubRole: (vgIdx: number, roleId: string, subRoleId: string) => void;
    onToggleRoleSelector?: (key: string) => void;
    onUpdateRoleSearch?: (key: string, term: string) => void;
    onToggleRequiredRole?: (key: string, roleId: string, checked: boolean) => void;
    /** When non-empty, role name and VC group name inputs become dropdowns (select from these). */
    whitelistedRoleNames?: string[];
    whitelistedVcGroupNames?: string[];
    /** Collab: highlight this VC group/role with the other user's color */
    remoteHighlight?: { userId: string; vcGroupIndex: number; roleId?: string } | null;
    /** Collab: report when user selects a VC group */
    onFocusVCGroup?: (vgIdx: number) => void;
    /** Collab: report when user selects a role */
    onFocusRole?: (vgIdx: number, roleId: string) => void;
  }

  let {
    vcGroups,
    disabled = false,
    invalidFields = {},
    invalidVCGroupOrders = {},
    serverRoles = [],
    voiceChannels = [],
    roleSelectorsExpanded = {},
    roleSearchTerms = {},
    onAddVCGroup,
    onUpdateVCGroup,
    onMoveVCGroup = () => {},
    onDeleteVCGroup,
    onAddRole,
    onUpdateRole,
    onMoveRole = () => {},
    onMoveRoleToVcGroup = () => {},
    onDeleteRole,
    onAddSubRole,
    onUpdateSubRole,
    onMoveSubRole = () => {},
    onDeleteSubRole,
    onToggleRoleSelector = () => {},
    onUpdateRoleSearch = () => {},
    onToggleRequiredRole = () => {},
    whitelistedRoleNames = [],
    whitelistedVcGroupNames = [],
    remoteHighlight = null,
    onFocusVCGroup = () => {},
    onFocusRole = () => {}
  }: Props = $props();

  let selectedVCGroup = $state<number | null>(vcGroups.length > 0 ? 0 : null);
  let selectedRole = $state<string | null>(null);
  let expandedRoles = $state<Record<string, boolean>>({});

  const allSubRoleIds = $derived(collectAllSubRoleIds(vcGroups));
  const totalTopLevelRoles = $derived(countTotalTopLevelRoles(vcGroups));

  let narrowVc = $state(false);
  let mobileStackDetail = $state(false);

  function mobileVcBack() {
    if (selectedRole) {
      selectedRole = null;
      return;
    }
    mobileStackDetail = false;
  }

  function selectVCGroup(vgIdx: number) {
    selectedVCGroup = vgIdx;
    selectedRole = null;
    if (narrowVc) mobileStackDetail = true;
    console.debug('[Collab VC] Sidebar selectVCGroup', vgIdx);
    onFocusVCGroup(vgIdx);
  }

  function selectRole(vgIdx: number, roleId: string) {
    selectedVCGroup = vgIdx;
    selectedRole = roleId;
    if (narrowVc) mobileStackDetail = true;
    console.debug('[Collab VC] Sidebar selectRole', vgIdx, roleId);
    onFocusRole(vgIdx, roleId);
  }

  function toggleRole(vgIdx: number, roleId: string) {
    const key = `${vgIdx}-${roleId}`;
    expandedRoles[key] = !expandedRoles[key];
    expandedRoles = { ...expandedRoles };
  }

  $effect(() => {
    const h = remoteHighlight;
    if (h) {
      console.debug('[Collab VC] Sidebar remoteHighlight', { userId: h.userId, vcGroupIndex: h.vcGroupIndex, roleId: h.roleId });
    }
  });

  onMount(() => {
    let mq: MediaQueryList | null = null;
    let syncMq: (() => void) | null = null;
    if (browser) {
      mq = window.matchMedia('(max-width: 767px)');
      syncMq = () => {
        narrowVc = mq!.matches;
      };
      syncMq();
      mq.addEventListener('change', syncMq);
    }

    const prepareForTour = () => {
      if (vcGroups.length === 0) return;
      if (selectedVCGroup === null) selectedVCGroup = 0;
      if (selectedRole) return;
      const roles = vcGroups[selectedVCGroup]?.roles;
      if (!roles) return;
      const ids = Object.keys(roles);
      const pick = ids.find((id) => id !== 'none') ?? ids[0];
      if (!pick) return;
      selectRole(selectedVCGroup, pick);
    };
    window.addEventListener(ROSTER_TOUR_EDITOR_STARTED, prepareForTour);
    return () => {
      window.removeEventListener(ROSTER_TOUR_EDITOR_STARTED, prepareForTour);
      if (mq && syncMq) {
        mq.removeEventListener('change', syncMq);
      }
    };
  });
</script>

<div class="sidebar-editor">
  <div class="sidebar-panel" data-roster-tour="vcSidebarHelp">
    <div class="sidebar-header">
      <div class="sidebar-header-main">
        <div class="flex items-center gap-2">
          <h3 class="sidebar-title">VC Groups</h3>
          <FieldTooltip content={rosterFieldHelp.rolesIntro} />
        </div>
        <span class="role-limit-counter">{formatRoleCount(totalTopLevelRoles, ROSTER_MAX_JOIN_SELECT_OPTIONS)}</span>
      </div>
      <Button type="button" variant="ghost" size="icon" onclick={onAddVCGroup} disabled={disabled}>
        <Plus class="h-4 w-4" />
      </Button>
    </div>
    {#if totalTopLevelRoles >= ROSTER_MAX_JOIN_SELECT_OPTIONS}
      <p class="role-limit-warning">Discord limits select menus to 25 options.</p>
    {/if}
    <ScrollArea class="sidebar-scroll">
      <div class="sidebar-content">
        {#if vcGroups.length === 0}
          <div class="sidebar-empty">
            <Layers class="h-8 w-8 text-muted-foreground mb-2" />
            <p class="text-sm text-muted-foreground text-center">No VC groups yet</p>
          </div>
        {/if}

        {#each vcGroups as vcGroup, vgIdx}
          {@const isFirstVCGroup = vgIdx === 0}
          {@const isLastVCGroup = vgIdx === vcGroups.length - 1}
          {@const groupHighlight = remoteHighlight && Number(remoteHighlight.vcGroupIndex) === vgIdx}
          {@const topLevelInGroup = countTopLevelRolesInVcGroup(vcGroup, allSubRoleIds)}
          <div
            class="sidebar-group"
            class:collab-group-highlighted={groupHighlight}
            style={groupHighlight && remoteHighlight ? `--collab-highlight-color: ${colorFromId(remoteHighlight.userId)}; --collab-highlight-bg: ${colorFromIdWithAlpha(remoteHighlight.userId, 0.18)};` : ''}
          >
            <button
              type="button"
              class="sidebar-group-header {selectedVCGroup === vgIdx ? 'active' : ''}"
              onclick={() => selectVCGroup(vgIdx)}
            >
              <div class="vc-group-move-buttons">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  class="h-5 w-5"
                  onclick={(e) => { e.stopPropagation(); onMoveVCGroup(vgIdx, 'up'); }}
                  disabled={disabled || isFirstVCGroup}
                >
                  <ChevronUp class="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  class="h-5 w-5"
                  onclick={(e) => { e.stopPropagation(); onMoveVCGroup(vgIdx, 'down'); }}
                  disabled={disabled || isLastVCGroup}
                >
                  <ChevronDown class="h-3 w-3" />
                </Button>
              </div>
              <div class="group-header-content">
                <span class="group-name-text">{vcGroup.name || 'VC Group'}</span>
                <span class="group-role-count">{formatRoleCount(topLevelInGroup, ROSTER_MAX_ROLES_PER_VC_GROUP)}</span>
              </div>
            </button>

            <div class="sidebar-roles">
              {#each Object.entries(vcGroup.roles) as [roleId, role]}
                {@const roleKey = `${vgIdx}-${roleId}`}
                {@const hasSubRoles = role?.subRoles && Object.keys(role.subRoles).length > 0}
                {@const hasUnlimitedSubRole = hasSubRoles && role?.subRoles ? (() => {
                  try {
                    const subRoles = role.subRoles;
                    if (!subRoles) return false;
                    return Object.values(subRoles).some((sr: any) => sr?.maxMembers <= 0);
                  } catch {
                    return false;
                  }
                })() : false}
                {@const roleIsUnlimited = role.maxMembers <= 0}
                {@const overflowDisabled = disabled || hasUnlimitedSubRole || roleIsUnlimited}
                {@const isSelected = selectedVCGroup === vgIdx && selectedRole === roleId}

                {@const roleEntries = Object.entries(vcGroup.roles)}
                {@const roleIndex = roleEntries.findIndex(([id]) => id === roleId)}
                {@const isFirstRole = roleIndex === 0}
                {@const isLastRole = roleIndex === roleEntries.length - 1}
                {@const roleHighlight = remoteHighlight && Number(remoteHighlight.vcGroupIndex) === vgIdx && remoteHighlight.roleId === roleId}
                <div
                  class="sidebar-role-container"
                  class:collab-role-highlighted={roleHighlight}
                  style={roleHighlight && remoteHighlight ? `--collab-highlight-color: ${colorFromId(remoteHighlight.userId)}; --collab-highlight-bg: ${colorFromIdWithAlpha(remoteHighlight.userId, 0.2)};` : ''}
                >
                  <div class="sidebar-role-wrapper">
                    <div class="role-move-buttons">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        class="h-5 w-5"
                        onclick={(e) => { e.stopPropagation(); onMoveRole(vgIdx, roleId, 'up'); }}
                        disabled={disabled || isFirstRole}
                      >
                        <ChevronUp class="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        class="h-5 w-5"
                        onclick={(e) => { e.stopPropagation(); onMoveRole(vgIdx, roleId, 'down'); }}
                        disabled={disabled || isLastRole}
                      >
                        <ChevronDown class="h-3 w-3" />
                      </Button>
                    </div>
                    <button
                      type="button"
                      class="sidebar-role {isSelected ? 'active' : ''}"
                      onclick={() => selectRole(vgIdx, roleId)}
                    >
                      <div class="role-sidebar-content">
                        <span class="role-name">{role.roleName || 'Unnamed Role'}</span>
                        <div class="role-meta-row">
                          <span class="role-meta">
                            <span class="role-meta-label">Max:</span>
                            <span class="role-meta-value">{role.maxMembers <= 0 ? '∞' : role.maxMembers}</span>
                          </span>
                          {#if role.allowOverflow && !overflowDisabled}
                            <span class="overflow-badge" title="Overflow enabled: {role.maxOverflowRoles || 0} additional role{(role.maxOverflowRoles || 0) !== 1 ? 's' : ''}">
                              +{role.maxOverflowRoles || 0}
                            </span>
                          {/if}
                        </div>
                      </div>
                      {#if hasSubRoles}
                        <span
                          role="button"
                          tabindex="0"
                          class="expand-toggle"
                          onclick={(e) => { e.stopPropagation(); toggleRole(vgIdx, roleId); }}
                          onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleRole(vgIdx, roleId); } }}
                          aria-label={expandedRoles[roleKey] ? 'Collapse sub-roles' : 'Expand sub-roles'}
                        >
                          {#if expandedRoles[roleKey]}
                            <ChevronDown class="h-3 w-3" />
                          {:else}
                            <ChevronRight class="h-3 w-3" />
                          {/if}
                        </span>
                      {/if}
                    </button>
                  </div>

                  {#if hasSubRoles && expandedRoles[roleKey] && role?.subRoles}
                    <div class="sidebar-sub-roles">
                      {#each Object.entries(role.subRoles) as [subRoleId, subRole]}
                        <div class="sidebar-sub-role">
                          <span class="sub-role-name">{subRole.roleName || 'Unnamed Sub-Role'}</span>
                          <span class="sub-role-meta">{subRole.maxMembers <= 0 ? '∞' : subRole.maxMembers}</span>
                        </div>
                      {/each}
                    </div>
                  {/if}
                </div>
              {/each}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="sidebar-add-role w-full"
                onclick={() => { selectVCGroup(vgIdx); onAddRole(vgIdx); }}
                disabled={disabled || !canAddRoleToVcGroup(vcGroups, vgIdx)}
              >
                <Plus class="h-3 w-3 mr-1" />
                Add Role
              </Button>
            </div>
          </div>
        {/each}
      </div>
    </ScrollArea>
  </div>

  <div class="main-panel">
    {#if selectedVCGroup === null}
      <div class="empty-main">
        <Users class="h-16 w-16 text-muted-foreground mb-4" />
        <h3 class="text-lg font-semibold mb-2">Select a VC Group</h3>
        <p class="text-muted-foreground">Choose a VC group from the sidebar to view and edit roles</p>
      </div>
    {:else}
      {@const vcGroup = vcGroups[selectedVCGroup]}
      {@const roleId = selectedRole}
      {@const role = roleId ? vcGroup?.roles[roleId] : null}

      <div class="main-content">
        <div class="main-header">
          <div class="vc-group-editor" data-roster-tour="vcGroup">
            <Label class="flex items-center gap-2">
              VC Group Name
              <FieldTooltip content={rosterFieldHelp.vcGroup} />
            </Label>
            <div class="header-row">
              {#if whitelistedVcGroupNames.length > 0}
                <select
                  value={vcGroup.name}
                  disabled={disabled}
                  onchange={(e) => onUpdateVCGroup(selectedVCGroup, { name: (e.target as HTMLSelectElement).value })}
                  class="roster-select flex-1 h-10 rounded-md border px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 {invalidFields[`vcgroup-${selectedVCGroup}`]?.whitelistVcGroup ? 'border-destructive bg-destructive/10 ring-2 ring-destructive focus-visible:ring-destructive' : 'border-input focus-visible:ring-ring'}"
                >
                  <option value="">Select VC group...</option>
                  {#each whitelistedVcGroupNames as name}
                    <option value={name}>{name}</option>
                  {/each}
                </select>
              {:else}
                <Input
                  type="text"
                  value={vcGroup.name}
                  oninput={(e) => onUpdateVCGroup(selectedVCGroup, { name: (e.target as HTMLInputElement).value })}
                  placeholder="VC Group name"
                  disabled={disabled}
                  class="flex-1 {invalidFields[`vcgroup-${selectedVCGroup}`]?.whitelistVcGroup ? 'border-destructive bg-destructive/10' : ''}"
                />
              {/if}
              <div class="header-actions">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onclick={() => onMoveVCGroup(selectedVCGroup, 'up')}
                  disabled={disabled || selectedVCGroup === 0}
                >
                  <ChevronUp class="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onclick={() => onMoveVCGroup(selectedVCGroup, 'down')}
                  disabled={disabled || selectedVCGroup === vcGroups.length - 1}
                >
                  <ChevronDown class="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  class="text-destructive"
                  onclick={() => { onDeleteVCGroup(selectedVCGroup); selectedVCGroup = null; }}
                  disabled={disabled}
                >
                  <X class="h-4 w-4" />
                </Button>
              </div>
            </div>
            {#if invalidFields[`vcgroup-${selectedVCGroup}`]?.whitelistVcGroup}
              <p class="text-xs text-destructive mt-1">VC group name must be on allowed list.</p>
            {/if}
            <div
              class="mt-3 flex items-center justify-between rounded-md border border-border px-3 py-2"
              data-roster-tour="vcGroupPtt"
            >
              <div>
                <Label for={`vcgroup-ptt-${selectedVCGroup}`} class="flex items-center gap-2">
                  PTT enabled
                  <FieldTooltip content={rosterFieldHelp.vcGroupPtt} />
                </Label>
                <p class="text-xs text-muted-foreground">Require push-to-talk in this VC group when using group config.</p>
              </div>
              <Switch
                id={`vcgroup-ptt-${selectedVCGroup}`}
                checked={Boolean(vcGroup.pttEnabled)}
                disabled={disabled}
                onCheckedChange={(checked) => onUpdateVCGroup(selectedVCGroup!, { pttEnabled: Boolean(checked) })}
              />
            </div>
          </div>
        </div>

        <ScrollArea class="main-scroll">
          <div class="main-body">
            {#if !roleId}
              {@const topLevelInSelectedGroup = countTopLevelRolesInVcGroup(vcGroup, allSubRoleIds)}
              <!-- Role List View -->
              <div class="roles-list-view">
                <h3 class="section-title">
                  Roles in {vcGroup.name}
                  <span class="role-limit-counter">{formatRoleCount(topLevelInSelectedGroup, ROSTER_MAX_ROLES_PER_VC_GROUP)}</span>
                </h3>
                <div class="roles-grid">
                  {#each Object.entries(vcGroup.roles) as [rId, r], roleIndex}
                    {@const rKey = `${selectedVCGroup}-${rId}`}
                    {@const hasSubRoles = r?.subRoles && Object.keys(r.subRoles || {}).length > 0}
                    {@const cannotDelete = r?.memberIDs && r.memberIDs.length > 0}
                    {@const roleEntries = Object.entries(vcGroup.roles)}
                    {@const isFirstRole = roleIndex === 0}
                    {@const isLastRole = roleIndex === roleEntries.length - 1}

                    <div class="role-card-mini">
                      <div class="role-card-header-mini">
                        <button
                          type="button"
                          class="role-card-title border-0 bg-transparent p-0 cursor-pointer text-left font-inherit"
                          onclick={() => selectRole(selectedVCGroup, rId)}
                        >{r.roleName || 'Unnamed Role'}</button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          class="h-6 w-6 text-destructive"
                          onclick={(e) => { e.stopPropagation(); onDeleteRole(selectedVCGroup, rId); }}
                          disabled={disabled || cannotDelete}
                        >
                          <X class="h-3 w-3" />
                        </Button>
                      </div>
                      <div class="role-card-body-mini">
                        <div class="role-stat">
                          <span class="stat-label">Max:</span>
                          <span class="stat-value">{r.maxMembers <= 0 ? '∞' : r.maxMembers}</span>
                        </div>
                        {#if hasSubRoles}
                          <div class="role-stat">
                            <span class="stat-label">Sub-Roles:</span>
                            <span class="stat-value">{Object.keys(r.subRoles || {}).length}</span>
                          </div>
                        {/if}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        class="w-full mt-2"
                        onclick={() => selectRole(selectedVCGroup, rId)}
                      >
                        Edit
                      </Button>
                    </div>
                  {/each}

                  <button
                    type="button"
                    class="add-role-card-mini"
                    onclick={() => onAddRole(selectedVCGroup)}
                    disabled={disabled || !canAddRoleToVcGroup(vcGroups, selectedVCGroup)}
                  >
                    <Plus class="h-6 w-6 mb-2" />
                    <span>Add Role</span>
                  </button>
                </div>
              </div>
            {:else if role}
              <!-- Role Detail View -->
              {@const roleKey = `${selectedVCGroup}-${roleId}`}
              {@const hasSubRoles = role?.subRoles && Object.keys(role.subRoles || {}).length > 0}
              {@const hasUnlimitedSubRole = hasSubRoles && role?.subRoles ? (() => {
                try {
                  const subRoles = role.subRoles;
                  if (!subRoles) return false;
                  return Object.values(subRoles).some((sr: any) => sr?.maxMembers <= 0);
                } catch {
                  return false;
                }
              })() : false}
              {@const roleIsUnlimited = role.maxMembers <= 0}
              {@const overflowDisabled = disabled || hasUnlimitedSubRole || roleIsUnlimited}
              {@const cannotDeleteRole = role?.memberIDs && role.memberIDs.length > 0}
              {@const cannotAddSubRoleAtLimit = !canAddSubRoleToRole(role)}
              {@const cannotAddSubRole = cannotDeleteRole}

              <div class="role-detail-view" data-roster-tour="vcRoleEditorIntro">
                <div class="detail-header">
                  <h2 class="detail-title">{role.roleName || 'Unnamed Role'}</h2>
                </div>
                <div class="detail-sections">
                  {#if vcGroups.length > 1}
                    <div class="detail-section" data-roster-tour="moveRoleVcGroup">
                      <Label class="flex items-center gap-2">
                        VC group
                        <FieldTooltip content={rosterFieldHelp.moveRoleVcGroup} />
                      </Label>
                      <select
                        value={selectedVCGroup}
                        disabled={disabled}
                        onchange={(e) => {
                          const el = e.target as HTMLSelectElement;
                          const toIdx = Number.parseInt(el.value, 10);
                          if (Number.isNaN(toIdx) || toIdx === selectedVCGroup || !roleId) return;
                          onMoveRoleToVcGroup(selectedVCGroup, roleId, toIdx);
                          selectedVCGroup = toIdx;
                          selectedRole = roleId;
                        }}
                        class="roster-select flex h-10 w-full max-w-md rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {#each vcGroups as vg, i}
                          <option value={i}>{vg.name?.trim() ? vg.name : `VC Group ${i + 1}`}</option>
                        {/each}
                      </select>
                    </div>
                  {/if}
                  <div class="detail-section" data-roster-tour="roleName">
                    <Label class="flex items-center gap-2">
                      Role Name
                      <FieldTooltip content={rosterFieldHelp.roleName} />
                    </Label>
                    {#if whitelistedRoleNames.length > 0}
                      <div class="space-y-1">
                        <select
                          value={role.roleName}
                          disabled={disabled}
                          onchange={(e) => onUpdateRole(selectedVCGroup, roleId, { roleName: (e.target as HTMLSelectElement).value })}
                          class="roster-select flex h-10 w-full rounded-md border px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 {invalidFields[roleKey]?.roleName || invalidFields[roleKey]?.bannedWord || invalidFields[roleKey]?.whitelistRole ? 'border-destructive bg-destructive/10 ring-2 ring-destructive focus-visible:ring-destructive' : 'border-input focus-visible:ring-ring'}"
                        >
                          <option value="">Select role...</option>
                          {#each whitelistedRoleNames as name}
                            <option value={name}>{name}</option>
                          {/each}
                        </select>
                        {#if invalidFields[roleKey]?.whitelistRole}
                          <p class="text-xs text-destructive">Role name must be on allowed list.</p>
                        {/if}
                      </div>
                    {:else}
                      <div class="space-y-1">
                        <Input
                          type="text"
                          value={role.roleName}
                          oninput={(e) => onUpdateRole(selectedVCGroup, roleId, { roleName: (e.target as HTMLInputElement).value })}
                          placeholder="Role name"
                          class={invalidFields[roleKey]?.roleName || invalidFields[roleKey]?.bannedWord || invalidFields[roleKey]?.whitelistRole ? 'border-destructive bg-destructive/10' : ''}
                          disabled={disabled}
                        />
                        {#if invalidFields[roleKey]?.whitelistRole}
                          <p class="text-xs text-destructive">Role name must be on allowed list.</p>
                        {/if}
                      </div>
                    {/if}
                    {#if invalidFields[roleKey]?.bannedWord}
                      <p class="text-xs text-destructive mt-1">Contains banned word: "{invalidFields[roleKey].bannedWord}"</p>
                    {/if}
                  </div>

                  <div class="detail-section" data-roster-tour="maxMembers">
                    <Label class="flex items-center gap-2">
                      Max Members
                      <FieldTooltip content={rosterFieldHelp.maxMembers} />
                    </Label>
                    <Input
                      type="number"
                      min="-1"
                      value={role.maxMembers}
                      oninput={(e) => onUpdateRole(selectedVCGroup, roleId, { maxMembers: parseInt((e.target as HTMLInputElement).value) || 0 })}
                      class={invalidFields[roleKey]?.maxMembers || invalidFields[roleKey]?.subRoleCapacity ? 'border-destructive' : ''}
                      disabled={disabled || hasSubRoles}
                      placeholder="Max"
                      title={hasSubRoles ? 'Auto-calculated from sub-roles' : ''}
                    />
                  </div>


                  {#if hasSubRoles && role?.subRoles}
                    {@const subRoleCapacitySum = hasUnlimitedSubRole ? 0 : (() => {
                      try {
                        const subRoles = role.subRoles;
                        if (!subRoles) return 0;
                        return Object.values(subRoles).reduce((sum: number, sr: any) => sum + (sr?.maxMembers || 0), 0);
                      } catch {
                        return 0;
                      }
                    })()}
                    <div class="detail-section" data-roster-tour="subRoles">
                      <Label class="flex w-full items-center justify-between gap-2">
                        <span class="flex items-center gap-2">
                          Sub-Roles
                          <FieldTooltip content={rosterFieldHelp.subRoles} />
                        </span>
                        <span class="role-limit-counter">{formatRoleCount(countSubRoles(role), ROSTER_MAX_SUB_ROLES_PER_ROLE)}</span>
                      </Label>
                      <p class="text-xs text-muted-foreground mb-2">
                        Total capacity: {hasUnlimitedSubRole ? '∞ (unlimited)' : subRoleCapacitySum} (auto-calculated from sub-roles)
                      </p>
                      <div class="sub-roles-list">
                        {#each Object.entries(role.subRoles) as [subRoleId, subRole], subRoleIndex}
                          {@const subRoleKey = `${roleKey}-${subRoleId}`}
                          {@const subRoleInvalid = invalidFields[subRoleKey] || {}}
                          {@const subRoleHasMembers = subRole?.memberIDs && subRole.memberIDs.length > 0}
                          {@const subRoleEntries = Object.entries(role.subRoles)}
                          {@const isFirstSubRole = subRoleIndex === 0}
                          {@const isLastSubRole = subRoleIndex === subRoleEntries.length - 1}

                          <div class="sub-role-item-detail">
                            <div class="sub-role-move-buttons">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                class="h-8 w-8"
                                onclick={() => onMoveSubRole(selectedVCGroup, roleId, subRoleId, 'up')}
                                disabled={disabled || isFirstSubRole}
                              >
                                <ChevronUp class="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                class="h-8 w-8"
                                onclick={() => onMoveSubRole(selectedVCGroup, roleId, subRoleId, 'down')}
                                disabled={disabled || isLastSubRole}
                              >
                                <ChevronDown class="h-3 w-3" />
                              </Button>
                            </div>
                            {#if whitelistedRoleNames.length > 0}
                              <select
                                value={subRole.roleName}
                                disabled={disabled}
                                onchange={(e) => onUpdateSubRole(selectedVCGroup, roleId, subRoleId, { roleName: (e.target as HTMLSelectElement).value })}
                                class="roster-select flex h-10 flex-1 rounded-md border px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 {subRoleInvalid.roleName || subRoleInvalid.bannedWord || subRoleInvalid.whitelistRole ? 'border-destructive bg-destructive/10 ring-2 ring-destructive focus-visible:ring-destructive' : 'border-input focus-visible:ring-ring'}"
                              >
                                <option value="">Select role...</option>
                                {#each whitelistedRoleNames as name}
                                  <option value={name}>{name}</option>
                                {/each}
                              </select>
                            {:else}
                              <Input
                                type="text"
                                value={subRole.roleName}
                                oninput={(e) => onUpdateSubRole(selectedVCGroup, roleId, subRoleId, { roleName: (e.target as HTMLInputElement).value })}
                                placeholder="Sub-role name"
                                class={subRoleInvalid.roleName || subRoleInvalid.bannedWord || subRoleInvalid.whitelistRole ? 'border-destructive bg-destructive/10' : ''}
                                disabled={disabled}
                              />
                            {/if}
                            {#if subRoleInvalid.whitelistRole}
                              <p class="text-xs text-destructive mt-1">Role name must be on allowed list.</p>
                            {/if}
                            <Input
                              type="number"
                              value={subRole.maxMembers}
                              oninput={(e) => onUpdateSubRole(selectedVCGroup, roleId, subRoleId, { maxMembers: parseInt((e.target as HTMLInputElement).value) || 0 })}
                              class="w-24 {subRoleInvalid.maxMembers ? 'border-destructive' : ''}"
                              disabled={disabled}
                              placeholder="Max"
                            />
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    class="h-9 w-9 text-destructive"
                                    onclick={() => onDeleteSubRole(selectedVCGroup, roleId, subRoleId)}
                                    disabled={disabled || subRoleHasMembers}
                                  >
                                    <X class="h-4 w-4" />
                                  </Button>
                                </TooltipTrigger>
                                {#if subRoleHasMembers}
                                  <TooltipContent>
                                    <p>Cannot delete a sub-role that has members</p>
                                  </TooltipContent>
                                {/if}
                              </Tooltip>
                            </TooltipProvider>
                          </div>
                          
                          {#if serverRoles.length > 0}
                            <div class="mt-2 mb-4">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                class="w-full justify-between text-xs"
                                onclick={() => onToggleRoleSelector(subRoleKey)}
                                disabled={disabled}
                              >
                                <span>
                                  {subRole.requiredRoleIds?.length > 0
                                    ? `${subRole.requiredRoleIds.length} required role${subRole.requiredRoleIds.length !== 1 ? 's' : ''}`
                                    : 'No role requirements'}
                                </span>
                                <span>
                                  {#if roleSelectorsExpanded[subRoleKey]}
                                    <ChevronDown class="h-3 w-3 inline-block" />
                                  {:else}
                                    <ChevronRight class="h-3 w-3 inline-block" />
                                  {/if}
                                </span>
                              </Button>
                              {#if roleSelectorsExpanded[subRoleKey]}
                                <div class="role-selector mt-2">
                                  <Input
                                    type="text"
                                    placeholder="Search roles..."
                                    value={roleSearchTerms[subRoleKey] || ''}
                                    oninput={(e) => onUpdateRoleSearch(subRoleKey, (e.target as HTMLInputElement).value)}
                                    disabled={disabled}
                                    size="sm"
                                  />
                                  <ScrollArea class="h-[150px] mt-2">
                                    <div class="space-y-1">
                                      {#each serverRoles.filter((r) => {
                                        const searchTerm = (roleSearchTerms[subRoleKey] || '').toLowerCase();
                                        if (!searchTerm) return true;
                                        const roleName = (r.object_name || r.name || '').toLowerCase();
                                        return roleName.includes(searchTerm);
                                      }) as discordRole}
                                        {@const isSelected = subRole.requiredRoleIds?.includes(discordRole.object_id)}
                                        {@const roleColor = discordRole.colorRaw ? `#${discordRole.colorRaw.toString(16).padStart(6, '0')}` : '#99aab5'}
                                        <label class="flex items-center gap-2 p-1 rounded hover:bg-muted cursor-pointer text-sm {isSelected ? 'bg-primary/10' : ''}">
                                          <Checkbox
                                            checked={isSelected}
                                            disabled={disabled}
                                            onCheckedChange={(checked) => onToggleRequiredRole(subRoleKey, discordRole.object_id, checked)}
                                          />
                                          <span style="color: {roleColor}" class="text-sm">
                                            {discordRole.object_name || discordRole.name}
                                          </span>
                                        </label>
                                      {/each}
                                    </div>
                                  </ScrollArea>
                                </div>
                              {/if}
                            </div>
                          {/if}
                        {/each}
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                class="w-full mt-2"
                                onclick={() => onAddSubRole(selectedVCGroup, roleId)}
                                disabled={disabled || cannotAddSubRole || cannotAddSubRoleAtLimit}
                              >
                                <Plus class="h-4 w-4 mr-2" />
                                Add Sub-Role
                              </Button>
                            </TooltipTrigger>
                            {#if cannotAddSubRole}
                              <TooltipContent>
                                <p>Cannot add sub-roles to a role that has members. Remove all members first.</p>
                              </TooltipContent>
                            {/if}
                          </Tooltip>
                        </TooltipProvider>
                      </div>
                    </div>
                  {:else}
                    <!-- Add Sub-Role Button (when no sub-roles) -->
                    <div class="detail-section" data-roster-tour="subRoles">
                      <Label class="flex w-full items-center justify-between gap-2">
                        <span class="flex items-center gap-2">
                          Sub-Roles
                          <FieldTooltip content={rosterFieldHelp.subRoles} />
                        </span>
                        <span class="role-limit-counter">{formatRoleCount(countSubRoles(role), ROSTER_MAX_SUB_ROLES_PER_ROLE)}</span>
                      </Label>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              class="w-full mt-2"
                              onclick={() => onAddSubRole(selectedVCGroup, roleId)}
                              disabled={disabled || cannotAddSubRole || cannotAddSubRoleAtLimit}
                            >
                              <Plus class="h-4 w-4 mr-2" />
                              Add Sub-Role
                            </Button>
                          </TooltipTrigger>
                          {#if cannotAddSubRole}
                            <TooltipContent>
                              <p>Cannot add sub-roles to a role that has members. Remove all members first.</p>
                            </TooltipContent>
                          {/if}
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                  {/if}

                  <div class="detail-section" data-roster-tour="allowOverflow">
                    <!-- Overflow Configuration -->
                    <div class="mt-2 space-y-2 border rounded-md p-2 bg-muted/30">
                      <div class="flex items-center space-x-2">
                        <Switch
                          id="allowOverflow-{roleKey}"
                          checked={role.allowOverflow && !overflowDisabled}
                          disabled={overflowDisabled}
                          onCheckedChange={(checked) => {
                            // Prevent enabling overflow if role is unlimited or any sub-role is unlimited
                            if (checked && (hasUnlimitedSubRole || roleIsUnlimited)) {
                              // Force it back to false
                              const currentRole = vcGroups[selectedVCGroup]?.roles?.[roleId];
                              if (currentRole && currentRole.allowOverflow) {
                                onUpdateRole(selectedVCGroup, roleId, { allowOverflow: false });
                              }
                              return;
                            }
                            // Get current value from the actual role object
                            const currentRole = vcGroups[selectedVCGroup]?.roles?.[roleId];
                            if (!currentRole) return;
                            const currentValue = currentRole.allowOverflow || false;
                            // Only update if value actually changed (prevents loops from programmatic updates)
                            if (checked === currentValue) {
                              return;
                            }
                            // Update role
                            onUpdateRole(selectedVCGroup, roleId, {
                              allowOverflow: checked,
                              maxOverflowRoles: checked ? (currentRole.maxOverflowRoles || 0) : 0,
                              requiredFirstSubRoleId: checked ? currentRole.requiredFirstSubRoleId : null
                            });
                          }}
                        />
                        <Label for="allowOverflow-{roleKey}" class="cursor-pointer text-sm flex items-center gap-1">
                          Allow Overflow When Full
                          <FieldTooltip content={rosterFieldHelp.allowOverflow} />
                        </Label>
                      </div>
                      {#if roleIsUnlimited && role.allowOverflow}
                        <p class="text-xs text-destructive mt-1">
                          Overflow is disabled because this role has unlimited membership.
                        </p>
                      {:else if roleIsUnlimited}
                        <p class="text-xs text-muted-foreground mt-1">
                          Overflow cannot be enabled when the role has unlimited membership.
                        </p>
                      {:else if hasUnlimitedSubRole && role.allowOverflow}
                        <p class="text-xs text-destructive mt-1">
                          Overflow is disabled because one or more sub-roles have unlimited membership.
                        </p>
                      {:else if hasUnlimitedSubRole}
                        <p class="text-xs text-muted-foreground mt-1">
                          Overflow cannot be enabled when any sub-role has unlimited membership.
                        </p>
                      {/if}
                      
                      {#if role.allowOverflow && !overflowDisabled}
                        {@const maxTotalSlots = role.maxMembers > 0 ? role.maxMembers * (1 + (role.maxOverflowRoles || 0)) : 0}
                        <div class="space-y-1">
                          <Label for="maxOverflowRoles-{roleKey}" class="text-xs">Max Additional Overflow Roles</Label>
                          <Input
                            id="maxOverflowRoles-{roleKey}"
                            type="number"
                            value={role.maxOverflowRoles || 0}
                            oninput={(e) => onUpdateRole(selectedVCGroup, roleId, { maxOverflowRoles: parseInt((e.target as HTMLInputElement).value) || 0 })}
                            min="0"
                            disabled={disabled}
                            class="h-8"
                          />
                          {#if maxTotalSlots > 0}
                            <p class="text-xs text-muted-foreground font-semibold">
                              MAXIMUM total slots: {maxTotalSlots} (Base: {role.maxMembers} + {role.maxOverflowRoles || 0} overflow × {role.maxMembers} each)
                            </p>
                          {/if}
                        </div>
                      {/if}
                    </div>
                  </div>

                  {#if hasSubRoles && role.allowOverflow && role?.subRoles}
                    <div class="detail-section">
                      <Label for="requiredFirstSubRole-{roleKey}">Required First Sub-Role (Optional)</Label>
                      <DiscordEntityPicker
                        id="requiredFirstSubRole-{roleKey}"
                        kind="role"
                        options={Object.entries(role.subRoles).map(([subRoleId, subRole]) => ({ id: subRoleId, label: subRole?.roleName || subRoleId, kind: 'role' as const }))}
                        value={role.requiredFirstSubRoleId || ''}
                        onchange={(value) => onUpdateRole(selectedVCGroup, roleId, { requiredFirstSubRoleId: value || null })}
                        disabled={disabled}
                        class="mt-1"
                        placeholder="None (no requirement)"
                        emptyLabel="No sub-roles available"
                        searchPlaceholder="Search sub-roles..."
                      />
                      <p class="text-xs text-muted-foreground mt-1">Select which sub-role must have members before overflow can be created</p>
                    </div>
                  {/if}

                  {#if !hasSubRoles && serverRoles.length > 0}
                      <div class="detail-section" data-roster-tour="requiredRoles">
                        <div class="mb-2 flex items-center gap-2">
                          <span class="text-sm font-medium leading-none">Required Discord roles</span>
                          <FieldTooltip content={rosterFieldHelp.requiredRoles} />
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          class="w-full justify-between"
                          onclick={() => onToggleRoleSelector(roleKey)}
                          disabled={disabled}
                        >
                          <span>
                            {role.requiredRoleIds?.length > 0
                              ? `${role.requiredRoleIds.length} required role${role.requiredRoleIds.length !== 1 ? 's' : ''}`
                              : 'Required Discord Roles'}
                          </span>
                          <span>
                            {#if roleSelectorsExpanded[roleKey]}
                              <ChevronDown class="h-3 w-3 inline-block" />
                            {:else}
                              <ChevronRight class="h-3 w-3 inline-block" />
                            {/if}
                          </span>
                        </Button>
                        {#if roleSelectorsExpanded[roleKey]}
                          <div class="role-selector mt-2">
                            <Input
                              type="text"
                              placeholder="Search roles..."
                              value={roleSearchTerms[roleKey] || ''}
                              oninput={(e) => onUpdateRoleSearch(roleKey, (e.target as HTMLInputElement).value)}
                              disabled={disabled}
                              size="sm"
                            />
                            <ScrollArea class="h-[150px] mt-2">
                              <div class="space-y-1">
                                {#each serverRoles.filter((r) => {
                                  const searchTerm = (roleSearchTerms[roleKey] || '').toLowerCase();
                                  if (!searchTerm) return true;
                                  const roleName = (r.object_name || r.name || '').toLowerCase();
                                  return roleName.includes(searchTerm);
                                }) as discordRole}
                                  {@const isSelected = role.requiredRoleIds?.includes(discordRole.object_id)}
                                  {@const roleColor = discordRole.colorRaw ? `#${discordRole.colorRaw.toString(16).padStart(6, '0')}` : '#99aab5'}
                                  <label class="flex items-center gap-2 p-1 rounded hover:bg-muted cursor-pointer text-sm {isSelected ? 'bg-primary/10' : ''}">
                                    <Checkbox
                                      checked={isSelected}
                                      disabled={disabled}
                                      onCheckedChange={(checked) => onToggleRequiredRole(roleKey, discordRole.object_id, checked)}
                                    />
                                    <span style="color: {roleColor}" class="text-sm">
                                      {discordRole.object_name || discordRole.name}
                                    </span>
                                  </label>
                                {/each}
                              </div>
                            </ScrollArea>
                          </div>
                        {/if}
                      </div>
                    {/if}

                  <div class="detail-section danger-zone">
                    <Label class="text-destructive">Danger Zone</Label>
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger>
                          <Button
                            type="button"
                            variant="destructive"
                            class="w-full"
                            onclick={() => { onDeleteRole(selectedVCGroup, roleId); selectedRole = null; }}
                            disabled={disabled || cannotDeleteRole}
                          >
                            Delete Role
                          </Button>
                        </TooltipTrigger>
                        {#if cannotDeleteRole}
                          <TooltipContent>
                            <p>Cannot delete a role that has members</p>
                          </TooltipContent>
                        {/if}
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                </div>
              </div>
            {/if}
          </div>
        </ScrollArea>
      </div>
    {/if}
  </div>
</div>

<style>
  /* Force theme colors on native select (dark theme was showing white bg / black text) */
  .roster-select {
    appearance: none;
    background-color: hsl(var(--background)) !important;
    color: hsl(var(--foreground)) !important;
  }

  .sidebar-editor {
    display: flex;
    height: 650px;
    border: 1px solid hsl(var(--border));
    border-radius: calc(var(--radius));
    overflow: hidden;
    background: hsl(var(--background));
  }

  .sidebar-panel {
    width: 300px;
    border-right: 1px solid hsl(var(--border));
    display: flex;
    flex-direction: column;
    background: hsl(var(--muted) / 0.3);
  }

  .sidebar-header {
    padding: 1rem;
    border-bottom: 1px solid hsl(var(--border));
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: hsl(var(--card));
  }

  .sidebar-header-main {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .role-limit-counter {
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
    color: hsl(var(--muted-foreground));
    font-weight: 500;
  }

  .role-limit-warning {
    margin: 0;
    padding: 0.375rem 1rem 0.5rem;
    font-size: 0.75rem;
    color: hsl(var(--muted-foreground));
    border-bottom: 1px solid hsl(var(--border));
    background: hsl(var(--card));
  }

  .section-title .role-limit-counter {
    margin-left: 0.5rem;
    font-weight: 400;
  }

  .sidebar-title {
    font-size: 0.875rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: hsl(var(--muted-foreground));
  }

  :global(.sidebar-scroll) {
    flex: 1;
  }

  .sidebar-content {
    padding: 0.5rem;
  }

  .sidebar-empty {
    padding: 2rem 1rem;
    text-align: center;
  }

  .sidebar-group {
    margin-bottom: 1rem;
    border-radius: calc(var(--radius) - 2px);
  }

  .sidebar-group.collab-group-highlighted {
    border-left: 4px solid var(--collab-highlight-color, hsl(var(--primary)));
    background-color: var(--collab-highlight-bg, hsl(var(--primary) / 0.1));
    padding-left: 0.5rem;
    margin-left: -0.5rem;
  }

  .sidebar-group-header {
    width: 100%;
    padding: 0.75rem;
    background: hsl(var(--card));
    border: 1px solid hsl(var(--border));
    border-radius: calc(var(--radius) - 2px);
    cursor: pointer;
    transition: all 0.2s;
    text-align: left;
    color: hsl(var(--foreground));
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  .vc-group-move-buttons {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    opacity: 0;
    transition: opacity 0.2s;
    flex-shrink: 0;
  }

  .sidebar-group-header:hover .vc-group-move-buttons {
    opacity: 1;
  }

  .sidebar-group-header:hover {
    background: hsl(var(--accent));
  }

  .sidebar-group-header.active {
    background: hsl(var(--accent));
    color: hsl(var(--accent-foreground));
    border-color: hsl(var(--border));
  }

  .sidebar-group-header.active * {
    color: hsl(var(--accent-foreground)) !important;
  }

  :global(.sidebar-group-header.active input),
  :global(.sidebar-group-header.active input[type="text"]) {
    color: hsl(var(--accent-foreground)) !important;
    -webkit-text-fill-color: hsl(var(--accent-foreground)) !important;
  }

  .group-header-content {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex: 1;
    min-width: 0;
  }

  .group-name-text {
    font-size: 0.875rem;
    font-weight: 500;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 100%;
  }

  .group-role-count {
    font-size: 0.75rem;
    font-weight: 600;
    padding: 0.125rem 0.5rem;
    background: hsl(var(--muted));
    color: hsl(var(--muted-foreground));
    border-radius: calc(var(--radius) - 4px);
    min-width: 1.5rem;
    text-align: center;
    flex-shrink: 0;
  }

  .sidebar-group-header.active .group-role-count {
    background: hsl(var(--accent-foreground) / 0.2);
    color: hsl(var(--accent-foreground));
  }

  .sidebar-roles {
    margin-top: 0.5rem;
    padding-left: 0.5rem;
  }

  .sidebar-role-container {
    margin-bottom: 0.25rem;
  }

  .sidebar-role-container.collab-role-highlighted {
    border-left: 4px solid var(--collab-highlight-color, hsl(var(--primary)));
    background-color: var(--collab-highlight-bg, hsl(var(--primary) / 0.12));
    border-radius: calc(var(--radius) - 4px);
    padding-left: 0.5rem;
    margin-left: -0.25rem;
  }

  .sidebar-role-wrapper {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  .role-move-buttons {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    opacity: 0;
    transition: opacity 0.2s;
  }

  .sidebar-role-container:hover .role-move-buttons {
    opacity: 1;
  }

  .sidebar-role {
    width: 100%;
    padding: 0.5rem 0.75rem;
    background: hsl(var(--background));
    border: 1px solid hsl(var(--border));
    border-radius: calc(var(--radius) - 4px);
    cursor: pointer;
    transition: all 0.2s;
    display: flex;
    justify-content: space-between;
    align-items: center;
    text-align: left;
  }

  .sidebar-role:hover {
    background: hsl(var(--accent));
  }

  .sidebar-role.active {
    background: hsl(var(--accent));
    color: hsl(var(--accent-foreground));
    border-color: hsl(var(--border));
  }

  .role-sidebar-content {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    flex: 1;
  }

  .role-name {
    font-size: 0.875rem;
    font-weight: 500;
  }

  .role-meta-row {
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }

  .role-meta {
    font-size: 0.75rem;
    opacity: 0.7;
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  .role-meta-label {
    font-weight: 500;
  }

  .role-meta-value {
    font-weight: 600;
  }

  .overflow-badge {
    font-size: 0.625rem;
    font-weight: 600;
    padding: 0.125rem 0.375rem;
    background: hsl(var(--secondary) / 0.5);
    color: hsl(var(--secondary-foreground));
    border-radius: calc(var(--radius) - 4px);
    white-space: nowrap;
  }

  .sidebar-role.active .overflow-badge {
    background: hsl(var(--accent-foreground) / 0.2);
    color: hsl(var(--accent-foreground));
  }

  .expand-toggle {
    padding: 0.25rem;
    border: none;
    background: transparent;
    cursor: pointer;
    font-size: 0.75rem;
  }

  .sidebar-sub-roles {
    margin-top: 0.25rem;
    padding-left: 1rem;
    border-left: 2px solid hsl(var(--border));
    margin-left: calc(1.25rem + 0.25rem);
  }

  .sidebar-sub-role {
    padding: 0.375rem 0.5rem;
    font-size: 0.75rem;
    color: hsl(var(--muted-foreground));
    display: flex;
    justify-content: space-between;
  }

  .sub-role-name {
    flex: 1;
  }

  .sub-role-meta {
    opacity: 0.7;
  }

  :global(.sidebar-add-role) {
    width: 100%;
    margin-top: 0.5rem;
    justify-content: flex-start;
  }

  .main-panel {
    flex: 1;
    display: flex;
    flex-direction: column;
    background: hsl(var(--background));
  }

  .empty-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 2rem;
  }

  .main-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .main-header {
    padding: 1rem;
    border-bottom: 1px solid hsl(var(--border));
    background: hsl(var(--card));
  }

  .header-row {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }

  .header-actions {
    display: flex;
    gap: 0.25rem;
  }

  :global(.main-scroll) {
    flex: 1;
  }

  .main-body {
    padding: 1.5rem;
  }

  .section-title {
    font-size: 1.125rem;
    font-weight: 600;
    margin-bottom: 1rem;
  }

  .roles-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 1rem;
  }

  .role-card-mini {
    padding: 1rem;
    border: 1px solid hsl(var(--border));
    border-radius: calc(var(--radius) - 2px);
    background: hsl(var(--card));
  }

  .role-card-header-mini {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 0.5rem;
  }

  .role-card-title {
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
    flex: 1;
  }

  .role-card-title:hover {
    text-decoration: underline;
  }

  button.role-card-title {
    min-height: unset;
    line-height: inherit;
  }

  .role-card-body-mini {
    display: flex;
    gap: 1rem;
    margin-bottom: 0.5rem;
  }

  .role-stat {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
  }

  .stat-label {
    font-size: 0.75rem;
    color: hsl(var(--muted-foreground));
  }

  .stat-value {
    font-size: 0.875rem;
    font-weight: 600;
  }

  .add-role-card-mini {
    padding: 1rem;
    border: 2px dashed hsl(var(--border));
    border-radius: calc(var(--radius) - 2px);
    background: transparent;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 120px;
    transition: all 0.2s;
  }

  .add-role-card-mini:hover:not(:disabled) {
    border-color: hsl(var(--border));
    background: hsl(var(--accent) / 0.3);
  }

  .role-detail-view {
    max-width: 600px;
  }

  .detail-header {
    display: flex;
    align-items: center;
    gap: 1rem;
    margin-bottom: 1.5rem;
  }

  .detail-title {
    font-size: 1.5rem;
    font-weight: 600;
  }

  .detail-sections {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }

  .detail-section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .detail-section.danger-zone {
    padding-top: 1.5rem;
    border-top: 1px solid hsl(var(--border));
    margin-top: 0.5rem;
  }

  .sub-roles-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .sub-role-item-detail {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  .sub-role-move-buttons {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
  }

  :global(.sub-role-item-detail input:nth-child(2)) {
    flex: 1;
  }

  .role-selector {
    border: 1px solid hsl(var(--border));
    border-radius: calc(var(--radius) - 2px);
    padding: 0.5rem;
  }
</style>

