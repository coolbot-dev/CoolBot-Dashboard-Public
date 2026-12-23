<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { Input } from '$lib/components/ui/input';
  import { ScrollArea } from '$lib/components/ui/scroll-area';
  import { Separator } from '$lib/components/ui/separator';
  import {
    applyRolePermissionDraft,
    buildAccessFeatureGroups,
    getAccessRoleDescriptors,
    getRoleIdsFromDraft,
    getRolePermissionCountForRole,
    snapshotAccessRoleDraft,
    toggleRolePermission,
    type RolePermissionDraft
  } from '$lib/dashboard/accessRoleEditor';
  import { Search, Shield, SlidersHorizontal, Users } from 'lucide-svelte';

  interface RoleOption {
    object_id: string;
    object_name: string;
    object_color?: string | number | null;
    color?: string | number | null;
    colorRaw?: string | number | null;
    position?: number | null;
    object_position?: number | null;
  }

  interface Props {
    open?: boolean;
    config: any;
    metadata?: Record<string, any>;
    roles?: RoleOption[];
    loadingRoles?: boolean;
    disabled?: boolean;
    onApply?: (nextConfig: any) => void;
  }

  let {
    open = $bindable(false),
    config,
    metadata = {},
    roles = [],
    loadingRoles = false,
    disabled = false,
    onApply
  }: Props = $props();

  let roleSearch = $state('');
  let selectedRoleId = $state('');
  let draft = $state<RolePermissionDraft>({});
  let wasOpen = $state(false);

  function normalizeColor(value: string | number | null | undefined) {
    if (value == null || value === '' || value === 0 || value === '0') return null;
    if (typeof value === 'number') return `#${value.toString(16).padStart(6, '0')}`;
    const raw = String(value).trim();
    if (!raw) return null;
    if (raw.startsWith('#')) return raw;
    if (/^\d+$/.test(raw)) return `#${Number(raw).toString(16).padStart(6, '0')}`;
    return raw;
  }

  function getRolePosition(role: RoleOption): number {
    const value = role.object_position ?? role.position ?? 0;
    return typeof value === 'number' ? value : Number(value) || 0;
  }

  const descriptors = $derived(getAccessRoleDescriptors(config, metadata));

  const sortedRoles = $derived(
    [...roles].sort((left, right) => {
      const positionDelta = getRolePosition(right) - getRolePosition(left);
      if (positionDelta !== 0) {
        return positionDelta;
      }

      return left.object_name.localeCompare(right.object_name, undefined, { sensitivity: 'base' });
    })
  );

  const filteredRoles = $derived(
    roleSearch.trim()
      ? sortedRoles.filter((role) => role.object_name.toLowerCase().includes(roleSearch.trim().toLowerCase()))
      : sortedRoles
  );

  const selectedRole = $derived(sortedRoles.find((role) => role.object_id === selectedRoleId) ?? null);
  const selectedGroups = $derived(buildAccessFeatureGroups(descriptors, draft, selectedRoleId));
  const selectedPermissionCount = $derived(getRolePermissionCountForRole(draft, selectedRoleId));
  const configuredRoleIds = $derived(getRoleIdsFromDraft(draft));

  function chooseInitialRoleId(draftToUse: RolePermissionDraft = draft) {
    if (selectedRoleId && sortedRoles.some((role) => role.object_id === selectedRoleId)) {
      return selectedRoleId;
    }

    const firstConfiguredRole = getRoleIdsFromDraft(draftToUse).find((roleId) =>
      sortedRoles.some((role) => role.object_id === roleId)
    );
    if (firstConfiguredRole) {
      return firstConfiguredRole;
    }

    return sortedRoles[0]?.object_id ?? '';
  }

  function resetDraftFromConfig() {
    const nextDraft = snapshotAccessRoleDraft(config, metadata);
    draft = nextDraft;
    roleSearch = '';
    selectedRoleId = chooseInitialRoleId(nextDraft);
  }

  function handleTogglePermission(draftKey: string, checked: boolean) {
    if (!selectedRoleId) return;
    draft = toggleRolePermission(draft, draftKey, selectedRoleId, checked);
  }

  function handleCancel() {
    open = false;
  }

  function handleApply() {
    const nextConfig = applyRolePermissionDraft(config, draft);
    onApply?.(nextConfig);
    open = false;
  }

  $effect(() => {
    if (open && !wasOpen) {
      resetDraftFromConfig();
    }

    if (!open && wasOpen) {
      roleSearch = '';
    }

    wasOpen = open;
  });

  $effect(() => {
    if (!open) return;
    if (selectedRoleId && sortedRoles.some((role) => role.object_id === selectedRoleId)) return;
    selectedRoleId = chooseInitialRoleId();
  });
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="!max-w-6xl overflow-hidden p-0">
    <Dialog.Header class="border-b px-6 py-5">
      <Dialog.Title>Role Permissions</Dialog.Title>
      <Dialog.Description>
        Review enabled feature access by Discord role. Changes stay in unsaved page state until you save this server.
      </Dialog.Description>
    </Dialog.Header>

    {#if descriptors.length === 0}
      <div class="px-6 py-8">
        <Card class="border-dashed">
          <CardContent class="flex flex-col items-center gap-3 py-10 text-center">
            <div class="rounded-full border border-border bg-muted/30 p-3">
              <SlidersHorizontal class="h-5 w-5 text-muted-foreground" />
            </div>
            <div class="space-y-1">
              <div class="font-medium">No enabled access-role features</div>
              <p class="max-w-xl text-sm text-muted-foreground">
                This editor only shows enabled features with curated dashboard access roles like view, create, manage, edit, deposit, or withdraw.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    {:else}
      <div class="grid h-[min(82vh,760px)] min-h-[520px] grid-cols-1 overflow-hidden lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside class="flex min-h-0 flex-col border-b lg:border-b-0 lg:border-r">
          <div class="space-y-3 px-4 py-4">
            <div class="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted-foreground">
              <Users class="h-3.5 w-3.5" />
              Roles
            </div>
            <div class="relative">
              <Search class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input bind:value={roleSearch} class="pl-9" placeholder="Search roles..." />
            </div>
            <div class="rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
              {sortedRoles.length} roles available
              {#if configuredRoleIds.length > 0}
                <span class="ml-1">. {configuredRoleIds.length} currently used here.</span>
              {/if}
            </div>
          </div>

          <ScrollArea class="min-h-0 flex-1 px-2 pb-4">
            <div class="space-y-1">
              {#if loadingRoles && sortedRoles.length === 0}
                <div class="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                  Loading roles...
                </div>
              {:else if filteredRoles.length === 0}
                <div class="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                  No matching roles.
                </div>
              {:else}
                {#each filteredRoles as role (role.object_id)}
                  {@const permissionCount = getRolePermissionCountForRole(draft, role.object_id)}
                  {@const roleColor = normalizeColor(role.object_color ?? role.colorRaw ?? role.color)}
                  <button
                    type="button"
                    class={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${
                      selectedRoleId === role.object_id
                        ? 'border-primary bg-primary/5'
                        : 'border-transparent hover:border-border hover:bg-muted/30'
                    }`}
                    onclick={() => {
                      selectedRoleId = role.object_id;
                    }}
                  >
                    <div class="min-w-0 flex items-center gap-2">
                      <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-muted">
                        {#if roleColor}
                          <span class="h-3 w-3 rounded-full border border-black/10" style={`background-color: ${roleColor};`}></span>
                        {:else}
                          <Shield class="h-3.5 w-3.5 text-muted-foreground" />
                        {/if}
                      </span>
                      <span class="truncate text-sm font-medium">{role.object_name}</span>
                    </div>
                    <Badge variant={permissionCount > 0 ? 'secondary' : 'outline'}>{permissionCount}</Badge>
                  </button>
                {/each}
              {/if}
            </div>
          </ScrollArea>
        </aside>

        <section class="flex min-h-0 flex-col overflow-hidden">
          {#if selectedRole}
            {@const selectedRoleColor = normalizeColor(selectedRole.object_color ?? selectedRole.colorRaw ?? selectedRole.color)}
            <div class="border-b px-6 py-5">
              <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div class="space-y-2">
                  <div class="flex items-center gap-3">
                    <span class="flex h-10 w-10 items-center justify-center rounded-full border bg-muted">
                      {#if selectedRoleColor}
                        <span class="h-4 w-4 rounded-full border border-black/10" style={`background-color: ${selectedRoleColor};`}></span>
                      {:else}
                        <Shield class="h-4 w-4 text-muted-foreground" />
                      {/if}
                    </span>
                    <div>
                      <div class="text-xs uppercase tracking-[0.18em] text-muted-foreground">Selected role</div>
                      <div class="text-xl font-semibold">{selectedRole.object_name}</div>
                    </div>
                  </div>
                  <p class="max-w-2xl text-sm text-muted-foreground">
                    Toggle which enabled dashboard features this role can access. Apply updates the page form, and page Save persists them.
                  </p>
                </div>

                <div class="grid grid-cols-2 gap-3">
                  <div class="rounded-xl border border-border/70 bg-muted/20 px-4 py-3">
                    <div class="text-xs uppercase tracking-[0.18em] text-muted-foreground">Granted actions</div>
                    <div class="mt-1 text-2xl font-semibold">{selectedPermissionCount}</div>
                  </div>
                  <div class="rounded-xl border border-border/70 bg-muted/20 px-4 py-3">
                    <div class="text-xs uppercase tracking-[0.18em] text-muted-foreground">Features shown</div>
                    <div class="mt-1 text-2xl font-semibold">{selectedGroups.length}</div>
                  </div>
                </div>
              </div>
            </div>

            <ScrollArea class="min-h-0 flex-1">
              <div class="space-y-4 px-6 py-5">
                {#each selectedGroups as group (group.featureType)}
                  <Card>
                    <CardHeader class="pb-3">
                      <CardTitle class="text-base">{group.featureLabel}</CardTitle>
                      {#if group.featureDescription}
                        <CardDescription>{group.featureDescription}</CardDescription>
                      {/if}
                    </CardHeader>
                    <CardContent class="space-y-3">
                      {#each group.actions as action, actionIndex (action.key)}
                        {#if actionIndex > 0}
                          <Separator />
                        {/if}
                        <label class="flex cursor-pointer items-center justify-between gap-4 rounded-lg">
                          <div class="min-w-0">
                            <div class="font-medium">{action.actionLabel}</div>
                            <p class="text-sm text-muted-foreground">
                              Grant {selectedRole.object_name} access to {action.actionLabel.toLowerCase()} for {group.featureLabel}.
                            </p>
                          </div>
                          <Checkbox
                            aria-label={`${action.actionLabel} ${group.featureLabel} for ${selectedRole.object_name}`}
                            checked={action.checked}
                            disabled={disabled}
                            onCheckedChange={(checked) => handleTogglePermission(action.key, !!checked)}
                          />
                        </label>
                      {/each}
                    </CardContent>
                  </Card>
                {/each}
              </div>
            </ScrollArea>
          {:else}
            <div class="flex min-h-0 flex-1 items-center justify-center px-6 py-10">
              <Card class="w-full max-w-xl border-dashed">
                <CardContent class="flex flex-col items-center gap-3 py-10 text-center">
                  <div class="rounded-full border border-border bg-muted/30 p-3">
                    <Users class="h-5 w-5 text-muted-foreground" />
                  </div>
                  <div class="space-y-1">
                    <div class="font-medium">No role selected</div>
                    <p class="text-sm text-muted-foreground">
                      {loadingRoles ? 'Roles are still loading.' : 'Choose a role from the left to edit its dashboard feature access.'}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          {/if}
        </section>
      </div>
    {/if}

    <Dialog.Footer class="border-t px-6 py-4">
      <Button variant="outline" onclick={handleCancel}>Cancel</Button>
      <Button disabled={disabled || descriptors.length === 0} onclick={handleApply}>Apply</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
