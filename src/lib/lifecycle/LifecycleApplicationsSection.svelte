<script lang="ts">
  import { onMount } from 'svelte';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent, CardHeader, CardTitle } from '$lib/components/ui/card';
  import DiscordEntityPicker, { type DiscordEntityOption } from '$lib/components/ui/DiscordEntityPicker.svelte';
  import { Switch } from '$lib/components/ui/switch';
  import { ticketCategoriesStore } from '$lib/stores/ticketCategoriesStore';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Separator } from '$lib/components/ui/separator';
  import {
    AlertCircle,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    ChevronUp,
    Loader2,
    Plus,
    Save,
    Trash2
  } from 'lucide-svelte';
  import { normalizeStageSchema, stageSelectOptions } from '$lib/lifecycle/stageCatalog';

  type AppFlowRow = {
    categoryId: string;
    targetStageId: string;
    applicationPanelEnabled: boolean;
    autoCloseOnApprove: boolean;
    autoCloseOnReject: boolean;
    autoCreateWhenEligible: boolean;
    managerRoleId: string;
  };

  let {
    serverId,
    payload = null as any,
    stageDefinitionIds = [] as string[],
    onReload,
    applicationsDirty = $bindable(false),
    applicationsDraft = $bindable(null as null | Record<string, unknown>)
  }: {
    serverId: string;
    payload: any | null;
    /** Stage ids for the approve-target dropdown (includes unsaved graph edits from parent). */
    stageDefinitionIds: string[];
    onReload: () => Promise<void>;
    /** Propagates unsaved local edits to parent (e.g. setup ↔ advanced guard). */
    applicationsDirty?: boolean;
    /** Unsaved applications config draft snapshot for lifecycle preview. */
    applicationsDraft?: null | Record<string, unknown>;
  } = $props();

  let saving = $state(false);
  let toggling = $state(false);
  type AppsSaveStatus = 'saving' | 'saved' | 'no-changes' | 'not-saved' | null;
  let applicationsSaveStatus = $state<AppsSaveStatus>(null);
  let sectionError = $state<string | null>(null);
  let availableRoles = $state<Array<{ id: string; name: string; color?: string | number | null }>>([]);
  let ticketCategories = $state<any[]>([]);
  let applicationFlows = $state<AppFlowRow[]>([]);
  let applicationAutoCreateOnJoinCategoryId = $state<string | null>(null);
  let showAddFlowDialog = $state(false);
  let addFlowCategoryId = $state('');
  let addFlowTargetStageId = $state('probation');
  let showQuickCreateDialog = $state(false);
  let quickCatName = $state('');
  let quickDiscordCategoryId = $state('');
  let quickManagerRoleId = $state('');
  let quickCreating = $state(false);
  let quickError = $state<string | null>(null);
  let discordCategories = $state<Array<{ id: string; name: string }>>([]);
  let appsForm = $state({ enabled: false });
  /** Collapsed by default; click header to expand track details. */
  let trackExpanded = $state<Record<string, boolean>>({});
  /** Whole applications card: start collapsed when feature is off and setup is clean. */
  let sectionExpanded = $state(true);
  let sectionSeeded = $state(false);

  const lifecycleConfig = $derived(payload?.config ?? {});
  const stageSchema = $derived(normalizeStageSchema(payload?.stageSchema));
  const stageDropdownOptions = $derived(
    stageSelectOptions(stageSchema, stageDefinitionIds.filter((id) => String(id ?? '').trim()))
  );
  const applicationsReturnPath = $derived(`/u/${serverId}/lifecycle/core`);
  const discordCategoryOptions = $derived<DiscordEntityOption[]>(
    discordCategories.map((c) => ({ id: c.id, label: c.name, kind: 'category' }))
  );
  const applicationTicketSetup = $derived(payload?.applicationTicketSetup ?? { enabled: false, needsAttention: false, issues: [] });
  const trackApplicationTargetByCategoryId = $derived(lifecycleConfig?.trackApplicationTargetByCategoryId ?? {});
  const applicationFlowPolicyByCategoryId = $derived(
    (lifecycleConfig?.applicationFlowPolicyByCategoryId ?? {}) as Record<string, Record<string, unknown>>
  );

  function buildFlowRowFromServer(
    cid: string,
    trackByCat: Record<string, string>,
    defStage: string,
    polByCat: Record<string, Record<string, unknown>>,
    gPanel: boolean,
    gCloseA: boolean,
    gCloseR: boolean,
    setupTracks: Array<Record<string, unknown>>,
    cats: any[]
  ): AppFlowRow {
    const pol = polByCat[cid] ?? {};
    const tr = setupTracks.find((t) => String(t?.categoryId ?? '') === cid);
    const cat = cats.find((x) => String(x?.snowflakeID ?? x?.id ?? '') === cid);
    return {
      categoryId: cid,
      targetStageId: String(trackByCat[cid] ?? defStage),
      applicationPanelEnabled: typeof pol.applicationPanelEnabled === 'boolean' ? pol.applicationPanelEnabled : gPanel,
      autoCloseOnApprove: typeof pol.autoCloseOnApprove === 'boolean' ? pol.autoCloseOnApprove : gCloseA,
      autoCloseOnReject: typeof pol.autoCloseOnReject === 'boolean' ? pol.autoCloseOnReject : gCloseR,
      autoCreateWhenEligible: Boolean(pol.autoCreateWhenEligible),
      managerRoleId: String(tr?.managerRoleId ?? cat?.managerRoleId ?? '')
    };
  }

  function mergedFlowCategoryIds(catIds: string[], trackMap: Record<string, unknown>): string[] {
    const seen = new Set<string>();
    const ordered: string[] = [];
    for (const raw of catIds) {
      const id = String(raw ?? '').trim();
      if (id && !seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
    for (const k of Object.keys(trackMap ?? {})) {
      const id = String(k ?? '').trim();
      if (id && !seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
    return ordered;
  }

  const serverApplicationFlows = $derived(
    (() => {
      const catIds = Array.isArray(lifecycleConfig?.applicationCategoryIds)
        ? (lifecycleConfig.applicationCategoryIds as string[]).map(String)
        : [];
      const trackMap = (lifecycleConfig?.trackApplicationTargetByCategoryId ?? {}) as Record<string, string>;
      const ids = mergedFlowCategoryIds(catIds, trackMap);
      const def = String(lifecycleConfig?.approvedStageDefault ?? 'probation');
      const pol = applicationFlowPolicyByCategoryId;
      const gPanel = Boolean(lifecycleConfig?.applicationPanelEnabled ?? true);
      const gCloseA = Boolean(lifecycleConfig?.autoCloseOnApprove ?? true);
      const gCloseR = Boolean(lifecycleConfig?.autoCloseOnReject ?? true);
      const setupTracks = Array.isArray(applicationTicketSetup?.tracks) ? applicationTicketSetup.tracks : [];
      return ids.map((cid) =>
        buildFlowRowFromServer(cid, trackMap, def, pol, gPanel, gCloseA, gCloseR, setupTracks, ticketCategories)
      );
    })()
  );

  const serverJoinCategoryId = $derived(
    lifecycleConfig?.applicationAutoCreateOnJoinCategoryId != null && String(lifecycleConfig.applicationAutoCreateOnJoinCategoryId).trim()
      ? String(lifecycleConfig.applicationAutoCreateOnJoinCategoryId).trim()
      : null
  );

  const reviewerRoleOptions = $derived<DiscordEntityOption[]>(
    availableRoles.map((role) => ({
      id: role.id,
      label: role.name,
      color: role.color ?? null,
      kind: 'role'
    }))
  );
  const usedCategoryIds = $derived(new Set(applicationFlows.map((t) => t.categoryId).filter(Boolean)));
  const availableForNewFlow = $derived(
    ticketCategories.filter((c) => {
      const id = String(c?.snowflakeID ?? c?.id ?? '');
      return id && !usedCategoryIds.has(id);
    })
  );
  const unregisteredCategories = $derived(availableForNewFlow);
  const isDirty = $derived(
    JSON.stringify(applicationFlows) !== JSON.stringify(serverApplicationFlows) ||
      applicationAutoCreateOnJoinCategoryId !== serverJoinCategoryId
  );

  function syncApplicationsFromPayload(nextPayload: any) {
    if (!nextPayload) return;
    const nextConfig = nextPayload?.config ?? {};
    const nextSetup = nextPayload?.applicationTicketSetup ?? {};
    const trackByCat = (nextConfig?.trackApplicationTargetByCategoryId ?? {}) as Record<string, string>;
    const catIds: string[] = Array.isArray(nextConfig?.applicationCategoryIds) ? nextConfig.applicationCategoryIds.map(String) : [];
    const defStage = String(nextConfig?.approvedStageDefault ?? 'probation');
    const polByCat = (nextConfig?.applicationFlowPolicyByCategoryId ?? {}) as Record<string, Record<string, unknown>>;
    const gPanel = Boolean(nextConfig?.applicationPanelEnabled ?? true);
    const gCloseA = Boolean(nextConfig?.autoCloseOnApprove ?? true);
    const gCloseR = Boolean(nextConfig?.autoCloseOnReject ?? true);
    const setupTracks = Array.isArray(nextSetup?.tracks) ? nextSetup.tracks : [];
    appsForm = { enabled: Boolean(nextPayload?.applicationTicketsEnabled) };
    const flowIds = mergedFlowCategoryIds(catIds, trackByCat);
    applicationFlows = flowIds.map((cid) =>
      buildFlowRowFromServer(cid, trackByCat, defStage, polByCat, gPanel, gCloseA, gCloseR, setupTracks, ticketCategories)
    );
    const j = nextConfig?.applicationAutoCreateOnJoinCategoryId;
    applicationAutoCreateOnJoinCategoryId = j != null && String(j).trim() ? String(j).trim() : null;
  }

  $effect(() => {
    if (!payload) return;
    ticketCategories;
    syncApplicationsFromPayload(payload);
  });

  $effect(() => {
    applicationsDirty = isDirty;
  });

  $effect(() => {
    const flows = applicationFlows.filter((f) => f.categoryId);
    const applicationCategoryIds = flows.map((f) => f.categoryId);
    const trackApplicationTargetByCategoryId: Record<string, string> = Object.fromEntries(
      flows.map((f) => [f.categoryId, f.targetStageId || 'probation'])
    );
    const applicationFlowPolicyByCategoryId: Record<string, Record<string, boolean>> = {};
    for (const f of flows) {
      applicationFlowPolicyByCategoryId[f.categoryId] = {
        applicationPanelEnabled: f.applicationPanelEnabled,
        autoCloseOnApprove: f.autoCloseOnApprove,
        autoCloseOnReject: f.autoCloseOnReject,
        autoCreateWhenEligible: f.autoCreateWhenEligible
      };
    }
    const joinCat =
      applicationAutoCreateOnJoinCategoryId != null && String(applicationAutoCreateOnJoinCategoryId).trim() !== ''
        ? String(applicationAutoCreateOnJoinCategoryId).trim()
        : null;
    applicationsDraft = {
      applicationTicketsEnabled: appsForm.enabled,
      applicationCategoryIds,
      trackApplicationTargetByCategoryId,
      applicationFlowPolicyByCategoryId,
      applicationAutoCreateOnJoinCategoryId: joinCat
    };
  });

  $effect(() => {
    if (!payload || sectionSeeded) return;
    sectionSeeded = true;
    sectionExpanded =
      Boolean(payload.applicationTicketsEnabled) || Boolean(payload.applicationTicketSetup?.needsAttention);
  });

  $effect(() => {
    if (appsForm.enabled) {
      sectionExpanded = true;
    }
  });

  $effect(() => {
    if (!appsForm.enabled || !payload) return;
    if (applicationsSaveStatus === null) {
      applicationsSaveStatus = 'no-changes';
    }
  });

  $effect(() => {
    if (saving || applicationsSaveStatus === 'saving') return;
    if (!appsForm.enabled) return;
    if (isDirty && applicationsSaveStatus !== 'not-saved') {
      applicationsSaveStatus = 'not-saved';
    }
  });

  async function loadRoleOptions() {
    if (!serverId) return;
    try {
      const response = await fetch('/api/guild-full', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId })
      });
      if (!response.ok) {
        return;
      }
      const body = await response.json();
      const data = body?.data ?? body;
      const roles = Array.isArray(data?.roles) ? data.roles : [];
      const rawCategories: any[] = Array.isArray(data?.categoryChannels)
        ? data.categoryChannels
        : Array.isArray(data?.channels)
          ? data.channels.filter((c: any) => (c.type ?? c.channel_type) === 4)
          : [];
      availableRoles = roles
        .map((role: any) => ({
          id: String(role.id ?? role.object_id ?? ''),
          name: String(role.name ?? role.object_name ?? ''),
          color: role.color ?? role.object_color ?? role.colorRaw ?? null
        }))
        .filter((role: any) => role.id && role.name);
      discordCategories = rawCategories
        .map((c: any) => ({
          id: String(c.id ?? c.object_id ?? ''),
          name: String(c.name ?? c.object_name ?? '')
        }))
        .filter((c) => c.id && c.name);
    } catch {
      availableRoles = [];
      discordCategories = [];
    }
  }

  function openQuickCreateDialog() {
    quickError = null;
    quickCatName = '';
    quickDiscordCategoryId = '';
    quickManagerRoleId = '';
    showQuickCreateDialog = true;
    void loadRoleOptions();
  }

  async function quickCreateCategory() {
    if (!serverId) return;
    quickError = null;
    if (!quickCatName.trim()) {
      quickError = 'Name is required.';
      return;
    }
    if (!quickDiscordCategoryId) {
      quickError = 'Choose the Discord category where ticket channels will be created.';
      return;
    }
    quickCreating = true;
    try {
      const created = await ticketCategoriesStore.createCategory(serverId, {
        name: quickCatName.trim(),
        discordCategoryId: quickDiscordCategoryId,
        managerRoleId: quickManagerRoleId || null
      });
      const newId = String(created?.snowflakeID ?? created?.id ?? '');
      await ticketCategoriesStore.loadCategories(serverId);
      showQuickCreateDialog = false;
      addFlowCategoryId = newId || '';
      addFlowTargetStageId = 'probation';
      showAddFlowDialog = true;
      await onReload();
    } catch (e) {
      quickError = e instanceof Error ? e.message : 'Failed to create category';
    } finally {
      quickCreating = false;
    }
  }

  async function postConfig(update: Record<string, unknown>) {
    const response = await fetch('/api/lifecycle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: `/guilds/${serverId}/lifecycle/config`,
        ...update
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result?.error?.message || result?.message || result?.error || 'Failed to save lifecycle applications');
    }
  }

  async function toggleApplications(enabled: boolean) {
    if (!serverId) return;
    appsForm.enabled = enabled;
    toggling = true;
    sectionError = null;
    try {
      await postConfig({ applicationTicketsEnabled: enabled });
      await onReload();
    } catch (err) {
      appsForm.enabled = !enabled;
      sectionError = err instanceof Error ? err.message : 'Failed to update applications';
    } finally {
      toggling = false;
    }
  }

  async function saveApplications() {
    if (!serverId) return;
    saving = true;
    applicationsSaveStatus = 'saving';
    sectionError = null;
    try {
      const flows = applicationFlows.filter((f) => f.categoryId);
      if (flows.length === 0) {
        sectionError = 'Add at least one application ticket category.';
        applicationsSaveStatus = 'not-saved';
        saving = false;
        return;
      }
      const applicationCategoryIds = flows.map((f) => f.categoryId);
      const trackApplicationTargetByCategoryId: Record<string, string> = Object.fromEntries(
        flows.map((f) => [f.categoryId, f.targetStageId])
      );
      const approvedStageDefault = flows[0].targetStageId;
      const applicationFlowPolicyByCategoryId: Record<string, Record<string, boolean>> = {};
      const applicationCategoryManagerRoleIds: Record<string, string | null> = {};
      for (const f of flows) {
        applicationFlowPolicyByCategoryId[f.categoryId] = {
          applicationPanelEnabled: f.applicationPanelEnabled,
          autoCloseOnApprove: f.autoCloseOnApprove,
          autoCloseOnReject: f.autoCloseOnReject,
          autoCreateWhenEligible: f.autoCreateWhenEligible
        };
        applicationCategoryManagerRoleIds[f.categoryId] = f.managerRoleId?.trim() ? f.managerRoleId.trim() : null;
      }
      const joinCat =
        applicationAutoCreateOnJoinCategoryId != null && String(applicationAutoCreateOnJoinCategoryId).trim() !== ''
          ? String(applicationAutoCreateOnJoinCategoryId).trim()
          : null;
      await postConfig({
        approvedStageDefault,
        applicationCategoryIds,
        trackApplicationTargetByCategoryId,
        applicationFlowPolicyByCategoryId,
        applicationAutoCreateOnJoinCategoryId: joinCat,
        applicationCategoryManagerRoleIds
      });
      await onReload();
      applicationsSaveStatus = 'saved';
    } catch (err) {
      sectionError = err instanceof Error ? err.message : 'Failed to save lifecycle applications';
      applicationsSaveStatus = 'not-saved';
    } finally {
      saving = false;
    }
  }

  function addApplicationFlow() {
    if (!addFlowCategoryId) return;
    const cat = ticketCategories.find((x) => String(x?.snowflakeID ?? x?.id ?? '') === addFlowCategoryId);
    applicationFlows = [
      ...applicationFlows,
      {
        categoryId: addFlowCategoryId,
        targetStageId: addFlowTargetStageId,
        applicationPanelEnabled: true,
        autoCloseOnApprove: true,
        autoCloseOnReject: true,
        autoCreateWhenEligible: false,
        managerRoleId: String(cat?.managerRoleId ?? '')
      }
    ];
    addFlowCategoryId = '';
    addFlowTargetStageId = 'probation';
    showAddFlowDialog = false;
  }

  function removeApplicationFlow(categoryId: string) {
    applicationFlows = applicationFlows.filter((t) => t.categoryId !== categoryId);
    if (applicationAutoCreateOnJoinCategoryId === categoryId) {
      applicationAutoCreateOnJoinCategoryId = null;
    }
  }

  function moveFlow(index: number, delta: number) {
    const j = index + delta;
    if (j < 0 || j >= applicationFlows.length) return;
    const next = [...applicationFlows];
    const t = next[index];
    next[index] = next[j];
    next[j] = t;
    applicationFlows = next;
  }

  function addFlowForCategoryId(categoryId: string, targetStageId = 'probation') {
    const id = String(categoryId).trim();
    if (!id || applicationFlows.some((f) => f.categoryId === id)) return;
    const cat = ticketCategories.find((x) => String(x?.snowflakeID ?? x?.id ?? '') === id);
    applicationFlows = [
      ...applicationFlows,
      {
        categoryId: id,
        targetStageId,
        applicationPanelEnabled: true,
        autoCloseOnApprove: true,
        autoCloseOnReject: true,
        autoCreateWhenEligible: false,
        managerRoleId: String(cat?.managerRoleId ?? '')
      }
    ];
  }

  function categoryName(catId: string): string {
    const c = ticketCategories.find((x) => String(x?.snowflakeID ?? x?.id ?? '') === catId);
    return c?.name ?? catId;
  }

  function categorySlug(catId: string): string {
    const c = ticketCategories.find((x) => String(x?.snowflakeID ?? x?.id ?? '') === catId);
    const s = c?.slug;
    return typeof s === 'string' && s.trim() ? s : '';
  }

  function categoryById(catId: string): any | null {
    const id = String(catId ?? '').trim();
    return ticketCategories.find((x) => String(x?.snowflakeID ?? x?.id ?? '') === id) ?? null;
  }

  function categoryEditHref(flow: AppFlowRow): string {
    const q = new URLSearchParams();
    q.set('returnTo', applicationsReturnPath);
    q.set('lifecyclePanel', flow.applicationPanelEnabled ? '1' : '0');
    return `/u/${serverId}/tickets/categories/${flow.categoryId}/edit?${q.toString()}`;
  }

  function targetStageLabel(flow: AppFlowRow): string {
    const o = stageDropdownOptions.find((x) => x.value === flow.targetStageId);
    return o?.label ?? flow.targetStageId;
  }

  function openMessageLooksConfigured(cat: any): boolean {
    const c = cat?.openMessageTemplate?.content ?? cat?.openMessage ?? '';
    return typeof c === 'string' && c.trim().length > 0;
  }

  /** Ticket category + lifecycle row → what’s set vs still missing for staff. */
  function missingToSentence(label: string): string {
    switch (label) {
      case 'Discord parent category':
        return 'This track needs a Discord parent category before tickets can be created.';
      case 'Reviewer role':
        return 'Set a reviewer role so staff can manage application tickets for this track.';
      case 'Open message':
        return 'Configure an open message so applicants know how to start.';
      case 'Panel not posted to Discord':
        return 'Post the application panel to Discord from the ticket category, or turn the panel off.';
      case 'Reload categories (data not loaded)':
        return 'Ticket categories are still loading—refresh or try again in a moment.';
      default:
        return `Finish setup: ${label}.`;
    }
  }

  function trackSetupSummary(flow: AppFlowRow): { configured: string[]; missing: string[] } {
    const cat = categoryById(flow.categoryId);
    const configured: string[] = [];
    const missing: string[] = [];
    if (!cat) {
      missing.push('Reload categories (data not loaded)');
      return { configured, missing };
    }
    const dc = String(cat.discordCategoryId ?? '').trim();
    if (dc) configured.push('Discord parent');
    else missing.push('Discord parent category');
    const mgr = String(flow.managerRoleId?.trim() || cat.managerRoleId || '').trim();
    if (mgr) configured.push('Reviewer role');
    else missing.push('Reviewer role');
    configured.push(`Approve → ${targetStageLabel(flow)}`);
    configured.push(flow.applicationPanelEnabled ? 'Panel button on' : 'Panel button off');
    configured.push(flow.autoCloseOnApprove ? 'Close on approve' : 'Stay open on approve');
    configured.push(flow.autoCloseOnReject ? 'Close on reject' : 'Stay open on reject');
    configured.push(flow.autoCreateWhenEligible ? 'Auto-create when eligible' : 'No auto-create');
    if (openMessageLooksConfigured(cat)) configured.push('Open message');
    else missing.push('Open message');
    if (flow.applicationPanelEnabled) {
      const posted = String(cat.creationMessageId ?? '').trim();
      if (posted) configured.push('Panel posted');
      else missing.push('Panel not posted to Discord');
    }
    return { configured, missing };
  }

  function toggleTrackExpanded(categoryId: string) {
    const id = String(categoryId);
    trackExpanded = { ...trackExpanded, [id]: !trackExpanded[id] };
  }

  function expandAllTracks() {
    const next: Record<string, boolean> = {};
    for (const f of applicationFlows) next[f.categoryId] = true;
    trackExpanded = next;
  }

  function collapseAllTracks() {
    trackExpanded = {};
  }

  onMount(() => {
    const unsub = ticketCategoriesStore.subscribe((state) => {
      ticketCategories = state.categories ?? [];
    });
    return unsub;
  });

  $effect(() => {
    if (serverId) {
      void ticketCategoriesStore.loadCategories(serverId);
    }
  });
</script>

{#if sectionError}
  <div class="mb-4 rounded-lg border border-destructive/40 p-4 text-sm text-destructive">{sectionError}</div>
{/if}

<Card>
  <CardHeader>
    <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex flex-wrap items-center gap-2">
        <CardTitle>Application tickets</CardTitle>
        {#if appsForm.enabled}
          {#if applicationTicketSetup?.needsAttention}
            <Badge variant="secondary" class="border-amber-500/50 text-amber-950 dark:text-amber-100">Needs attention</Badge>
          {:else if applicationFlows.length > 0}
            <Badge variant="outline" class="border-emerald-500/40 text-emerald-800 dark:text-emerald-200">Ready</Badge>
          {/if}
        {/if}
      </div>
      <div class="flex flex-wrap items-center gap-3 lg:ml-auto">
        {#if appsForm.enabled && applicationsSaveStatus !== null}
          <div class="flex items-center gap-2 text-sm text-muted-foreground">
            {#if saving || applicationsSaveStatus === 'saving'}
              <Loader2 class="h-4 w-4 animate-spin" />
              <span>Saving...</span>
            {:else if applicationsSaveStatus === 'saved'}
              <CheckCircle2 class="h-4 w-4 text-green-500" />
              <span>Saved</span>
            {:else if applicationsSaveStatus === 'no-changes'}
              <CheckCircle2 class="h-4 w-4 text-green-500" />
              <span>No changes made</span>
            {:else if applicationsSaveStatus === 'not-saved'}
              <AlertCircle class="h-4 w-4 text-yellow-500" />
              <span>Unsaved changes</span>
            {/if}
          </div>
        {/if}
        <div class="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
          <span class="text-muted-foreground">Applications</span>
          <Switch bind:checked={appsForm.enabled} disabled={toggling} onCheckedChange={(checked) => toggleApplications(!!checked)} />
        </div>
        <Button type="button" variant="outline" onclick={() => (sectionExpanded = !sectionExpanded)}>
          {sectionExpanded ? 'Collapse' : 'Expand'}
        </Button>
        {#if appsForm.enabled}
          <Button onclick={saveApplications} disabled={!isDirty || saving} class="min-w-[120px]">
            <Save class="mr-2 h-4 w-4" />
            Save
          </Button>
        {/if}
      </div>
    </div>
  </CardHeader>
  {#if sectionExpanded}
  <CardContent class="space-y-8">
    {#if appsForm.enabled && applicationTicketSetup?.needsAttention}
      <div class="rounded-md border border-dashed border-amber-500/50 bg-amber-500/5 p-4">
        <p class="text-sm font-medium text-amber-950 dark:text-amber-100">Finish setup</p>
        <ul class="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {#each applicationTicketSetup.issues ?? [] as issue}
            <li>{issue}</li>
          {/each}
        </ul>
        {#if Array.isArray(applicationTicketSetup.tracks) && applicationTicketSetup.tracks.length > 0}
          <div class="mt-3 flex flex-wrap gap-2">
            {#each applicationTicketSetup.tracks as tr (String(tr?.categoryId ?? ''))}
              {#if tr?.categoryId}
                <a
                  class="inline-flex items-center justify-center rounded-md border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
                  href={`/u/${serverId}/tickets/categories/${tr.categoryId}/edit?returnTo=${encodeURIComponent(applicationsReturnPath)}&lifecyclePanel=1`}
                >
                  Edit {tr.categoryName ?? tr.categoryId}
                </a>
              {/if}
            {/each}
          </div>
        {:else if applicationTicketSetup.categoryId}
          <div class="mt-3">
            <a
              class="inline-flex items-center justify-center rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-muted"
              href={`/u/${serverId}/tickets/categories/${applicationTicketSetup.categoryId}/edit?returnTo=${encodeURIComponent(applicationsReturnPath)}&lifecyclePanel=1`}
            >
              Open ticket category
            </a>
          </div>
        {/if}
      </div>
    {/if}

    {#if appsForm.enabled}
      <section class="space-y-4" aria-labelledby="flows-heading-core">
        <div class="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div class="space-y-1" id="flows-heading-core">
            <h3 class="text-base font-semibold tracking-tight">Tracks</h3>
            <p class="text-xs text-muted-foreground">
              Order matters when two tracks share the same approve stage (first wins for staff-approval routing).
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" size="sm" onclick={expandAllTracks}>Expand all</Button>
            <Button type="button" variant="ghost" size="sm" onclick={collapseAllTracks}>Collapse all</Button>
            <Button type="button" variant="default" size="sm" onclick={openQuickCreateDialog}>New ticket category</Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onclick={() => (showAddFlowDialog = true)}
              disabled={availableForNewFlow.length === 0}
            >
              <Plus class="h-4 w-4 mr-1" />
              Add existing
            </Button>
            <Button
              variant="outline"
              size="sm"
              href={`/u/${serverId}/tickets/categories/new/edit?returnTo=${encodeURIComponent(applicationsReturnPath)}&lifecyclePanel=1`}
            >
              Blank category (editor)
            </Button>
          </div>
        </div>

        {#if applicationFlows.length > 0}
          <div class="flex flex-col gap-3">
            {#each applicationFlows as flow, i (flow.categoryId)}
              {@const summary = trackSetupSummary(flow)}
              {@const expanded = trackExpanded[flow.categoryId] === true}
              <div class="rounded-lg border bg-card shadow-sm">
                <div class="flex items-start gap-2 rounded-t-lg p-3">
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-start gap-2 text-left transition-colors hover:opacity-90"
                    aria-expanded={expanded}
                    aria-label={expanded ? 'Collapse track' : 'Expand track'}
                    onclick={() => toggleTrackExpanded(flow.categoryId)}
                  >
                    <span class="mt-0.5 shrink-0 text-muted-foreground">
                      {#if expanded}
                        <ChevronDown class="h-5 w-5" />
                      {:else}
                        <ChevronRight class="h-5 w-5" />
                      {/if}
                    </span>
                    <div class="min-w-0 flex-1 space-y-2">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="font-medium leading-tight">{categoryName(flow.categoryId)}</span>
                        {#if summary.missing.length > 0}
                          <Badge variant="secondary" class="text-amber-950 dark:text-amber-100">
                            {summary.missing.length} to fix
                          </Badge>
                        {:else}
                          <Badge variant="outline" class="border-emerald-500/40 text-emerald-800 dark:text-emerald-200">Ready</Badge>
                        {/if}
                      </div>
                      {#if categorySlug(flow.categoryId)}
                        <div class="font-mono text-xs text-muted-foreground">{categorySlug(flow.categoryId)}</div>
                      {/if}
                      <p class="text-xs text-muted-foreground">
                        <span class="font-medium text-foreground">Approve →</span>
                        {targetStageLabel(flow)} ·
                        <span class="font-medium text-foreground">Panel</span>
                        {flow.applicationPanelEnabled ? 'on' : 'off'}
                      </p>
                      <p class="text-xs leading-relaxed text-muted-foreground">
                        <span class="font-medium text-foreground">Configured:</span>
                        {summary.configured.join(' · ')}
                      </p>
                      {#if summary.missing.length > 0}
                        <ul class="space-y-1 text-xs text-amber-950 dark:text-amber-100">
                          {#each summary.missing as m (m)}
                            <li class="rounded-md border border-amber-500/30 bg-amber-500/5 px-2 py-1.5">{missingToSentence(m)}</li>
                          {/each}
                        </ul>
                      {:else}
                        <p class="text-xs text-muted-foreground">No blocking gaps for this policy.</p>
                      {/if}
                    </div>
                  </button>
                  <Button variant="outline" size="sm" class="mt-0.5 h-8 shrink-0 px-2" href={categoryEditHref(flow)}>Editor</Button>
                </div>
                {#if expanded}
                  <div class="space-y-4 border-t p-4">
                    <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div class="flex gap-3">
                        <div class="flex flex-col gap-0.5 pt-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            class="h-7 w-7"
                            disabled={i === 0}
                            onclick={() => moveFlow(i, -1)}
                            aria-label="Move track up"
                          >
                            <ChevronUp class="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            class="h-7 w-7"
                            disabled={i === applicationFlows.length - 1}
                            onclick={() => moveFlow(i, 1)}
                            aria-label="Move track down"
                          >
                            <ChevronDown class="h-4 w-4" />
                          </Button>
                        </div>
                        <div class="min-w-0 space-y-1 text-sm text-muted-foreground">
                          <p>Reorder for staff-approval routing when targets collide.</p>
                        </div>
                      </div>
                      <div class="flex w-full max-w-md flex-col gap-2 sm:flex-row sm:items-center">
                        <label class="text-xs font-medium text-muted-foreground sm:sr-only" for={`stage-${flow.categoryId}`}
                          >Stage when approved</label
                        >
                        <select
                          id={`stage-${flow.categoryId}`}
                          class="h-9 w-full rounded-md border bg-background px-2 text-sm"
                          value={flow.targetStageId}
                          onchange={(e) => {
                            const v = (e.target as HTMLSelectElement).value;
                            applicationFlows = applicationFlows.map((t) =>
                              t.categoryId === flow.categoryId ? { ...t, targetStageId: v } : t
                            );
                          }}
                        >
                          {#each stageDropdownOptions as opt}
                            <option value={opt.value}>{opt.label}</option>
                          {/each}
                        </select>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          class="h-8 w-8"
                          onclick={() => removeApplicationFlow(flow.categoryId)}
                          aria-label="Remove track"
                        >
                          <Trash2 class="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      <div class="flex items-start justify-between gap-3 rounded-md border bg-muted/30 px-3 py-2">
                        <div class="min-w-0 space-y-0.5 pr-2">
                          <p class="text-sm font-medium">Panel button</p>
                          <p class="text-xs text-muted-foreground">Off = no panel in category editor (and no “panel not posted” warning).</p>
                        </div>
                        <Switch
                          checked={flow.applicationPanelEnabled}
                          disabled={saving}
                          onCheckedChange={(c) => {
                            applicationFlows = applicationFlows.map((t) =>
                              t.categoryId === flow.categoryId ? { ...t, applicationPanelEnabled: !!c } : t
                            );
                          }}
                        />
                      </div>
                      <div class="flex items-start justify-between gap-3 rounded-md border bg-muted/30 px-3 py-2">
                        <div class="min-w-0 space-y-0.5 pr-2">
                          <p class="text-sm font-medium">Close on approve</p>
                        </div>
                        <Switch
                          checked={flow.autoCloseOnApprove}
                          disabled={saving}
                          onCheckedChange={(c) => {
                            applicationFlows = applicationFlows.map((t) =>
                              t.categoryId === flow.categoryId ? { ...t, autoCloseOnApprove: !!c } : t
                            );
                          }}
                        />
                      </div>
                      <div class="flex items-start justify-between gap-3 rounded-md border bg-muted/30 px-3 py-2">
                        <div class="min-w-0 space-y-0.5 pr-2">
                          <p class="text-sm font-medium">Close on reject</p>
                        </div>
                        <Switch
                          checked={flow.autoCloseOnReject}
                          disabled={saving}
                          onCheckedChange={(c) => {
                            applicationFlows = applicationFlows.map((t) =>
                              t.categoryId === flow.categoryId ? { ...t, autoCloseOnReject: !!c } : t
                            );
                          }}
                        />
                      </div>
                      <div class="flex items-start justify-between gap-3 rounded-md border bg-muted/30 px-3 py-2 sm:col-span-2 xl:col-span-3">
                        <div class="min-w-0 space-y-0.5 pr-2">
                          <p class="text-sm font-medium">Auto-create when eligible</p>
                          <p class="text-xs text-muted-foreground">Periodic check (~30m); no open ticket in this category.</p>
                        </div>
                        <Switch
                          checked={flow.autoCreateWhenEligible}
                          disabled={saving}
                          onCheckedChange={(c) => {
                            applicationFlows = applicationFlows.map((t) =>
                              t.categoryId === flow.categoryId ? { ...t, autoCreateWhenEligible: !!c } : t
                            );
                          }}
                        />
                      </div>
                      <div class="space-y-2 sm:col-span-2 xl:col-span-3">
                        <p class="text-sm font-medium">Reviewer role</p>
                        <p class="text-xs text-muted-foreground">Saved on the ticket category.</p>
                        <DiscordEntityPicker
                          kind="role"
                          options={reviewerRoleOptions}
                          value={flow.managerRoleId}
                          placeholder="Default from ticket settings"
                          emptyLabel="No roles available"
                          searchPlaceholder="Search roles…"
                          onchange={(v) => {
                            applicationFlows = applicationFlows.map((t) =>
                              t.categoryId === flow.categoryId ? { ...t, managerRoleId: v ?? '' } : t
                            );
                          }}
                        />
                      </div>
                    </div>
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        {:else}
          <div class="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            No tracks yet—add a category to save.
          </div>
        {/if}

        {#if unregisteredCategories.length > 0}
          <div class="rounded-md border bg-muted/20 p-4">
            <p class="text-sm font-medium">Not in lifecycle yet</p>
            <p class="mt-1 text-xs text-muted-foreground">Ticket categories not listed as tracks.</p>
            <ul class="mt-3 flex flex-col gap-2">
              {#each unregisteredCategories as cat (String(cat?.snowflakeID ?? cat?.id ?? ''))}
                <li class="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-3 py-2">
                  <div>
                    <span class="text-sm font-medium">{cat?.name ?? 'Unnamed'}</span>
                    {#if cat?.slug}
                      <span class="ml-2 font-mono text-xs text-muted-foreground">{cat.slug}</span>
                    {/if}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onclick={() => addFlowForCategoryId(String(cat?.snowflakeID ?? cat?.id ?? ''))}
                  >
                    Add as flow
                  </Button>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </section>

      <Separator />

      <Dialog.Root bind:open={showAddFlowDialog}>
        <Dialog.Content>
          <Dialog.Header>
            <Dialog.Title>Add existing category</Dialog.Title>
            <Dialog.Description>Category not already a track; pick approve stage.</Dialog.Description>
          </Dialog.Header>
          <div class="grid gap-4 py-4">
            <div class="space-y-2">
              <label for="add-flow-category-core" class="text-sm font-medium">Ticket category</label>
              <select
                id="add-flow-category-core"
                class="h-10 w-full rounded-md border bg-background px-3 text-sm"
                bind:value={addFlowCategoryId}
              >
                <option value="">Select category...</option>
                {#each availableForNewFlow as cat}
                  <option value={String(cat?.snowflakeID ?? cat?.id ?? '')}>{cat?.name ?? cat?.id ?? 'Unnamed'}</option>
                {/each}
              </select>
            </div>
            <div class="space-y-2">
              <label for="add-flow-stage-core" class="text-sm font-medium">Stage on approve</label>
              <select
                id="add-flow-stage-core"
                class="h-10 w-full rounded-md border bg-background px-3 text-sm"
                bind:value={addFlowTargetStageId}
              >
                {#each stageDropdownOptions as opt}
                  <option value={opt.value}>{opt.label}</option>
                {/each}
              </select>
            </div>
          </div>
          <Dialog.Footer>
            <Button variant="outline" onclick={() => (showAddFlowDialog = false)}>Cancel</Button>
            <Button onclick={addApplicationFlow} disabled={!addFlowCategoryId}>Add</Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Root>

      <Dialog.Root bind:open={showQuickCreateDialog}>
        <Dialog.Content class="max-w-md">
          <Dialog.Header>
            <Dialog.Title>Quick create ticket category</Dialog.Title>
            <Dialog.Description>Minimal category—open editor for messages and panels.</Dialog.Description>
          </Dialog.Header>
          <div class="grid gap-3 py-2">
            <div class="space-y-2">
              <label for="qc-name-core" class="text-sm font-medium">Name</label>
              <input
                id="qc-name-core"
                class="h-9 w-full rounded-md border bg-background px-3 text-sm"
                bind:value={quickCatName}
                placeholder="e.g. Staff application"
              />
            </div>
            <div class="space-y-2">
              <p class="text-sm font-medium">Discord category</p>
              <DiscordEntityPicker
                kind="category"
                options={discordCategoryOptions}
                bind:value={quickDiscordCategoryId}
                placeholder="Where ticket channels go"
                emptyLabel="No categories — check bot permissions"
                searchPlaceholder="Search categories…"
              />
            </div>
            <div class="space-y-2">
              <p class="text-sm font-medium">Reviewer role (optional)</p>
              <DiscordEntityPicker
                kind="role"
                options={reviewerRoleOptions}
                bind:value={quickManagerRoleId}
                placeholder="Defaults to ticket settings"
                emptyLabel="No roles available"
                searchPlaceholder="Search roles…"
              />
            </div>
            {#if quickError}
              <p class="text-sm text-destructive">{quickError}</p>
            {/if}
          </div>
          <Dialog.Footer>
            <Button variant="outline" onclick={() => (showQuickCreateDialog = false)}>Cancel</Button>
            <Button onclick={quickCreateCategory} disabled={quickCreating}>{quickCreating ? 'Creating…' : 'Create'}</Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Root>

      <section class="space-y-3" aria-labelledby="join-heading-core">
        <h3 class="text-base font-semibold tracking-tight" id="join-heading-core">Auto-create on server join</h3>
        <p class="text-xs text-muted-foreground">At most one track. Category must be set up (parent, reviewer, etc.).</p>
        <div class="flex flex-col gap-2 rounded-lg border p-4">
          <label class="flex cursor-pointer items-start gap-3 text-sm">
            <input
              type="radio"
              class="mt-1"
              name="join-track-core"
              checked={applicationAutoCreateOnJoinCategoryId === null}
              onchange={() => {
                applicationAutoCreateOnJoinCategoryId = null;
              }}
            />
            <span>
              <span class="font-medium">None</span>
            </span>
          </label>
          {#each applicationFlows as flow (flow.categoryId)}
            <label class="flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="radio"
                class="mt-1"
                name="join-track-core"
                checked={applicationAutoCreateOnJoinCategoryId === String(flow.categoryId ?? '').trim()}
                onchange={() => {
                  const id = String(flow.categoryId ?? '').trim();
                  applicationAutoCreateOnJoinCategoryId = id || null;
                }}
              />
              <span>
                <span class="font-medium">{categoryName(flow.categoryId)}</span>
              </span>
            </label>
          {/each}
        </div>
      </section>

    {/if}
  </CardContent>
  {/if}
</Card>
