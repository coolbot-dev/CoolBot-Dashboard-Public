<script lang="ts">
  import { browser } from '$app/environment';
  import { Page, PageToolbar, PageBody, PageState, Callout } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
  import DiscordEntityPicker, { type DiscordEntityOption } from '$lib/components/ui/DiscordEntityPicker.svelte';
  import RoleMultiSelect from '$lib/components/ui/RoleMultiSelect.svelte';
  import { Switch } from '$lib/components/ui/switch';
  import * as Dialog from '$lib/components/ui/dialog';
  import LifecycleStageGraphEditor from '$lib/lifecycle/LifecycleStageGraphEditor.svelte';
  import LifecycleApplicationsSection from '$lib/lifecycle/LifecycleApplicationsSection.svelte';
  import LifecycleConfigSetup from '$lib/lifecycle/LifecycleConfigSetup.svelte';
  import { getLifecycleReadiness } from '$lib/lifecycle/lifecycleReadiness';
  import { defaultStageGraphRows, normalizeStageSchema } from '$lib/lifecycle/stageCatalog';
  import type { PageData } from './$types';
  import { AlertCircle, AlertTriangle, CheckCircle2, ClipboardList, Loader2, Save } from 'lucide-svelte';

  let { data }: { data: PageData } = $props();

  let payload = $state<any | null>(null);
  let loading = $state(true);
  let saving = $state(false);
  type SectionSaveStatus = 'saving' | 'saved' | 'no-changes' | 'not-saved' | null;
  let coreSaveStatus = $state<SectionSaveStatus>(null);
  let stageSaveStatus = $state<SectionSaveStatus>(null);
  let stageGraphBaseline = $state<string | null>(null);
  let error = $state<string | null>(null);
  let availableRoles = $state<Array<{ id: string; name: string; color?: string | number | null }>>([]);
  let availableChannels = $state<Array<{ id: string; name: string; type?: string }>>([]);
  let form = $state({
    enabled: true,
    cutoff: '14',
    inactiveRoleId: '',
    logChannelId: '',
    showHierarchyErrors: false,
    ignoredRoleIds: [] as string[],
    autoroleEnabled: false,
    autoJoinRoleId: '',
    activityRoleDryRun: false,
    activityMonitorLegacyRoleStrip: true,
    /** When using lifecycle inactivity (not legacy strip), also mass-replace Discord roles to inactive-only (default on). */
    activityMonitorDiscordIsolateOnCutoff: true,
    lifecycleManagedRoleIds: [] as string[]
  });
  type StageDef = {
    automationRules?: Array<{
      id?: string | null;
      kind?: 'promote_after_days' | 'demote_on_gate_failure' | string | null;
      targetStageId?: string | null;
      afterDays?: number | null;
      enabled?: boolean | null;
    }>;
    id: string;
    label: string;
    allowedNextStageIds: string[];
    activityMonitorInactiveSource?: boolean | null;
    activityMonitorInactiveCutoffDays?: number | null;
    autoTransitionAfterDays?: number | null;
    autoTransitionTargetStageId?: string | null;
    autoDemoteAfterDays?: number | null;
    autoDemoteTargetStageId?: string | null;
    positionX?: number | null;
    positionY?: number | null;
    disabled?: boolean;
  };
  type StageRule = {
    minAccountAgeDays?: number | null;
    minDaysInGuild?: number | null;
    minEngagementScore?: number | null;
    minRosterAttendances?: number | null;
    requireMainOrg?: boolean;
    requireApplicationTicketApproved?: boolean;
    requireStaffApprovalTicketCategoryId?: string | null;
  };
  type RoleAction = { addRoleIds: string[]; removeRoleIds: string[] };
  let stageDefinitions = $state<StageDef[]>([]);
  let stageRoleRules = $state<Record<string, StageRule>>({});
  let roleActions = $state<Record<string, RoleAction>>({});
  let stageRenames = $state<{ from: string; to: string }[]>([]);
  let savingStages = $state(false);
  let stageManagedRoleIds = $state<Record<string, string[]>>({});
  let applicationsDirty = $state(false);
  let applicationsDraft = $state<Record<string, unknown> | null>(null);
  let setupChecklistOpen = $state(false);
  let legacyConfirmOpen = $state(false);
  let learnPoolOpen = $state(false);
  let automationPreviewOpen = $state(false);
  let automationPreviewLoading = $state(false);
  let automationPreviewError = $state<string | null>(null);
  let automationPreviewData = $state<Record<string, unknown> | null>(null);
  let automationPreviewSource = $state<'saved' | 'draft'>('saved');
  /** Initial stage for new server joins (mirrors CoolBot `memberJoinStageId`; default `new`). */
  let memberJoinStageId = $state<string>('new');

  const DISABLABLE_STOCK_STAGE_IDS = ['new', 'pending_review', 'rejected'] as const;

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  /** Mirrors CoolBot `LifecycleController.toCoreConfig` (feature flags + AM/autorole options). */
  const coreConfig = $derived(payload?.coreConfig ?? {});
  const lifecycleConfig = $derived(payload?.config ?? {});
  const analyticsEnabled = $derived(Boolean(coreConfig?.analyticsEnabled));
  const rostersEnabled = $derived(Boolean(coreConfig?.rostersEnabled));
  const compareEnabled = $derived(Boolean(coreConfig?.compareEnabled));
  const showRequireMainOrg = $derived(compareEnabled);
  const ticketsEnabled = $derived(Boolean(payload?.ticketsEnabled ?? coreConfig?.ticketsEnabled));
  const applicationTicketsEnabled = $derived(Boolean(payload?.applicationTicketsEnabled));
  const ticketCategoryOptions = $derived(
    Array.isArray(payload?.ticketCategories)
      ? (payload.ticketCategories as { id?: string; name?: string; slug?: string }[])
          .map((c) => ({
            id: String(c?.id ?? ''),
            label: String(c?.name ?? c?.slug ?? c?.id ?? '')
          }))
          .filter((c) => c.id)
      : []
  );
  /** Ticket category id → target stage for lifecycle application flows (drives staff-approval dropdown on the stage graph). */
  const applicationFlowTargetsByCategoryId = $derived(
    (() => {
      const catIds = Array.isArray(lifecycleConfig?.applicationCategoryIds)
        ? (lifecycleConfig.applicationCategoryIds as unknown[]).map((x) => String(x ?? '').trim()).filter(Boolean)
        : [];
      const track = (lifecycleConfig?.trackApplicationTargetByCategoryId ?? {}) as Record<string, string>;
      const def = String(lifecycleConfig?.approvedStageDefault ?? 'probation').trim().toLowerCase() || 'probation';
      const out: Record<string, string> = {};
      for (const cid of catIds) {
        const tid = String(track[cid] ?? def).trim().toLowerCase();
        if (cid && tid) out[cid] = tid;
      }
      return out;
    })()
  );
  const stageSchema = $derived(normalizeStageSchema(payload?.stageSchema));
  const stageDefinitionIdsForApplications = $derived(stageDefinitions.map((d) => d.id).filter(Boolean));
  /** When true, Activity Monitor cutoff uses lifecycle stage transition (not classic legacy-only strip). */
  const activityMonitorLifecycleOnly = $derived(!form.activityMonitorLegacyRoleStrip);

  const joinStageSelectOptions = $derived.by(() => {
    const blocked = new Set(['inactive', 'rejected', 'alumni']);
    return stageDefinitions
      .filter((d) => d.id && !d.disabled && !blocked.has(d.id))
      .map((d) => ({ value: d.id, label: d.label?.trim() ? d.label : d.id }));
  });

  function stageGraphFingerprint(): string {
    return JSON.stringify({
      defs: stageDefinitions,
      rules: stageRoleRules,
      actions: roleActions,
      managed: stageManagedRoleIds,
      renames: stageRenames,
      memberJoinStageId
    });
  }

  function setStockStageDisabled(stageId: string, enabledInGraph: boolean) {
    const disabled = !enabledInGraph;
    let next = stageDefinitions.map((d) => (d.id === stageId ? { ...d, disabled } : d));
    if (disabled) {
      const eligible = next.filter(
        (d) => d.id && !d.disabled && !['inactive', 'rejected', 'alumni'].includes(d.id)
      );
      const ok = new Set(eligible.map((d) => d.id));
      if (!ok.has(memberJoinStageId)) {
        memberJoinStageId = eligible[0]?.id ?? 'probation';
      }
    }
    stageDefinitions = next;
  }

  $effect(() => {
    const ok = joinStageSelectOptions.some((o) => o.value === memberJoinStageId);
    if (!ok && joinStageSelectOptions.length > 0) {
      memberJoinStageId = joinStageSelectOptions[0].value;
    }
  });

  const stagesDirty = $derived(stageGraphBaseline !== null && stageGraphFingerprint() !== stageGraphBaseline);
  const stageCounts = $derived.by(() => {
    const members = Array.isArray(payload?.members) ? payload.members : [];
    const counts: Record<string, number> = {};
    for (const m of members) {
      const stage = String(m?.stage ?? '').trim().toLowerCase() || 'new';
      counts[stage] = (counts[stage] ?? 0) + 1;
    }
    return counts;
  });
  const roleOptions = $derived<DiscordEntityOption[]>(
    availableRoles.map((role) => ({
      id: role.id,
      label: role.name,
      color: role.color ?? null,
      kind: 'role'
    }))
  );
  const roleMultiSelectOptions = $derived(
    availableRoles.map((role) => ({
      object_id: role.id,
      object_name: role.name,
      object_color: role.color ?? null
    }))
  );
  const channelOptions = $derived<DiscordEntityOption[]>(
    availableChannels.map((channel) => ({
      id: channel.id,
      label: channel.name,
      subtitle: `#${channel.name}`,
      kind: 'channel'
    }))
  );
  const isDirty = $derived(
    form.enabled !== Boolean(coreConfig?.enabled ?? true) ||
    form.cutoff !== String(coreConfig?.cutoff ?? '14') ||
    form.inactiveRoleId !== String(coreConfig?.inactiveRoleId ?? '') ||
    form.logChannelId !== String(coreConfig?.logChannelId ?? '') ||
    form.showHierarchyErrors !== Boolean(coreConfig?.showHierarchyErrors ?? false) ||
    JSON.stringify([...form.ignoredRoleIds].sort()) !== JSON.stringify([...(coreConfig?.ignoredRoleIds ?? [])].sort()) ||
    form.autoroleEnabled !== Boolean(coreConfig?.autoroleEnabled ?? false) ||
    form.autoJoinRoleId !== String(coreConfig?.autoJoinRoleId ?? '') ||
    form.activityRoleDryRun !== Boolean(coreConfig?.activityRoleDryRun ?? false) ||
    form.activityMonitorLegacyRoleStrip !== Boolean(coreConfig?.activityMonitorLegacyRoleStrip ?? true) ||
    form.activityMonitorDiscordIsolateOnCutoff !== Boolean(coreConfig?.activityMonitorDiscordIsolateOnCutoff ?? true) ||
    JSON.stringify([...form.lifecycleManagedRoleIds].sort()) !==
      JSON.stringify([...(lifecycleConfig?.lifecycleManagedRoleIds ?? [])].map(String).sort())
  );

  const readiness = $derived(getLifecycleReadiness(payload));

  function legacyAckKey(): string {
    return `lifecycle-legacy-ack:${serverId}`;
  }

  function goAdvanced(anchor?: string) {
    setupChecklistOpen = false;
    if (browser && anchor) {
      queueMicrotask(() => {
        document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  function openSetupChecklist() {
    setupChecklistOpen = true;
  }

  function pickRecommendedStrip() {
    form = { ...form, activityMonitorLegacyRoleStrip: false, activityMonitorDiscordIsolateOnCutoff: true };
  }

  function pickLegacyStrip() {
    if (form.activityMonitorLegacyRoleStrip) return;
    if (browser && serverId && localStorage.getItem(legacyAckKey()) === '1') {
      form = { ...form, activityMonitorLegacyRoleStrip: true };
      return;
    }
    legacyConfirmOpen = true;
  }

  function confirmLegacyStrip() {
    if (browser && serverId) {
      localStorage.setItem(legacyAckKey(), '1');
    }
    form = { ...form, activityMonitorLegacyRoleStrip: true };
    legacyConfirmOpen = false;
  }

  function syncForm(nextPayload: any) {
    const nextCore = nextPayload?.coreConfig ?? {};
    const nextConfig = nextPayload?.config ?? {};
    form = {
      enabled: Boolean(nextCore?.enabled ?? true),
      cutoff: String(nextCore?.cutoff ?? '14'),
      inactiveRoleId: String(nextCore?.inactiveRoleId ?? ''),
      logChannelId: String(nextCore?.logChannelId ?? ''),
      showHierarchyErrors: Boolean(nextCore?.showHierarchyErrors ?? false),
      ignoredRoleIds: Array.isArray(nextCore?.ignoredRoleIds) ? nextCore.ignoredRoleIds.map(String) : [],
      autoroleEnabled: Boolean(nextCore?.autoroleEnabled ?? false),
      autoJoinRoleId: String(nextCore?.autoJoinRoleId ?? ''),
      activityRoleDryRun: Boolean(nextCore?.activityRoleDryRun ?? false),
      activityMonitorLegacyRoleStrip: Boolean(nextCore?.activityMonitorLegacyRoleStrip ?? true),
      activityMonitorDiscordIsolateOnCutoff: Boolean(nextCore?.activityMonitorDiscordIsolateOnCutoff ?? true),
      lifecycleManagedRoleIds: Array.isArray(nextConfig?.lifecycleManagedRoleIds)
        ? nextConfig.lifecycleManagedRoleIds.map(String)
        : []
    };
    stageDefinitions = Array.isArray(nextConfig?.stageDefinitions) && nextConfig.stageDefinitions.length > 0
      ? nextConfig.stageDefinitions.map((d: any) => ({
          id: String(d?.id ?? '').trim().toLowerCase() || 'stage',
          label: String(d?.label ?? d?.id ?? ''),
          automationRules: Array.isArray(d?.automationRules)
            ? d.automationRules
                .map((r: any) => ({
                  id: r?.id != null ? String(r.id) : null,
                  kind: r?.kind != null ? String(r.kind) : null,
                  targetStageId: r?.targetStageId != null ? String(r.targetStageId) : null,
                  afterDays: r?.afterDays != null ? Number(r.afterDays) : null,
                  enabled: typeof r?.enabled === 'boolean' ? r.enabled : true
                }))
                .filter((r: any) => r.kind && r.targetStageId)
            : [],
          allowedNextStageIds: Array.isArray(d?.allowedNextStageIds) ? d.allowedNextStageIds.map((s: string) => String(s).trim().toLowerCase()).filter(Boolean) : [],
          activityMonitorInactiveSource:
            d?.activityMonitorInactiveSource === true
              ? true
              : d?.activityMonitorInactiveSource === false
                ? false
                : null,
          activityMonitorInactiveCutoffDays:
            d?.activityMonitorInactiveCutoffDays != null && Number(d.activityMonitorInactiveCutoffDays) >= 1
              ? Math.min(9999, Math.floor(Number(d.activityMonitorInactiveCutoffDays)))
              : null,
          autoTransitionAfterDays: d?.autoTransitionAfterDays != null ? Number(d.autoTransitionAfterDays) : null,
          autoTransitionTargetStageId: d?.autoTransitionTargetStageId != null ? String(d.autoTransitionTargetStageId) : null,
          autoDemoteAfterDays: d?.autoDemoteAfterDays != null ? Number(d.autoDemoteAfterDays) : null,
          autoDemoteTargetStageId: d?.autoDemoteTargetStageId != null ? String(d.autoDemoteTargetStageId) : null,
          positionX: d?.positionX != null ? Number(d.positionX) : null,
          positionY: d?.positionY != null ? Number(d.positionY) : null,
          disabled: d?.disabled === true
        }))
      : defaultStageGraphRows().map((d) => ({
          ...d,
          automationRules: [] as StageDef['automationRules'],
          disabled: false
        }));
    {
      const raw = nextConfig?.memberJoinStageId;
      memberJoinStageId =
        typeof raw === 'string' && raw.trim() !== ''
          ? String(raw).trim().toLowerCase()
          : 'new';
    }
    stageRoleRules = nextConfig?.stageRoleRules && typeof nextConfig.stageRoleRules === 'object'
      ? Object.fromEntries(
          Object.entries(nextConfig.stageRoleRules).map(([k, v]: [string, any]) => [
            k.trim().toLowerCase(),
            {
              minAccountAgeDays: v?.minAccountAgeDays != null ? Number(v.minAccountAgeDays) : null,
              minDaysInGuild: v?.minDaysInGuild != null ? Number(v.minDaysInGuild) : null,
              minEngagementScore: v?.minEngagementScore != null ? Number(v.minEngagementScore) : null,
              minRosterAttendances: v?.minRosterAttendances != null ? Number(v.minRosterAttendances) : null,
              requireMainOrg: Boolean(v?.requireMainOrg),
              requireApplicationTicketApproved: Boolean(v?.requireApplicationTicketApproved),
              requireStaffApprovalTicketCategoryId:
                v?.requireStaffApprovalTicketCategoryId != null && String(v.requireStaffApprovalTicketCategoryId).trim() !== ''
                  ? String(v.requireStaffApprovalTicketCategoryId).trim()
                  : null
            }
          ])
        )
      : {};
    roleActions = nextConfig?.roleActions && typeof nextConfig.roleActions === 'object'
      ? Object.fromEntries(
          Object.entries(nextConfig.roleActions).map(([k, v]: [string, any]) => [
            k.trim().toLowerCase(),
            {
              addRoleIds: Array.isArray((v as any)?.addRoleIds) ? (v as any).addRoleIds.map(String) : [],
              removeRoleIds: Array.isArray((v as any)?.removeRoleIds) ? (v as any).removeRoleIds.map(String) : []
            }
          ])
        )
      : {};
    stageManagedRoleIds =
      nextConfig?.stageManagedRoleIds && typeof nextConfig.stageManagedRoleIds === 'object'
        ? Object.fromEntries(
            Object.entries(nextConfig.stageManagedRoleIds as Record<string, unknown>).map(([k, v]) => [
              k.trim().toLowerCase(),
              Array.isArray(v) ? v.map(String) : []
            ])
          )
        : {};
    stageRenames = [];
    stageGraphBaseline = stageGraphFingerprint();
    stageSaveStatus = 'no-changes';
    coreSaveStatus = 'no-changes';
  }

  async function loadLifecycle(opts?: { silent?: boolean }) {
    if (!serverId) return;
    const silent = opts?.silent === true;
    if (!silent) loading = true;
    error = null;
    try {
      const response = await fetch(`/api/lifecycle?path=${encodeURIComponent(`/guilds/${serverId}/lifecycle`)}`);
      const nextPayload = await response.json();
      if (!response.ok) {
        throw new Error(nextPayload?.error?.message || nextPayload?.message || nextPayload?.error || 'Failed to load lifecycle');
      }
      payload = nextPayload;
      syncForm(nextPayload);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to load lifecycle';
      toast.error(error ?? 'Something went wrong');
    } finally {
      if (!silent) loading = false;
    }
  }

  function describeAutomationStageOutcome(outcome: string): string {
    switch (outcome) {
      case 'would_apply':
        return 'Would apply';
      case 'gates':
        return 'Entry gates';
      case 'graph_disallowed':
        return 'No graph edge';
      case 'invalid_target':
        return 'Bad target';
      default:
        return outcome;
    }
  }

  function formatPreviewGateList(keys: unknown[] | undefined): string {
    if (!Array.isArray(keys) || keys.length === 0) return '';
    return keys.map((g) => describeGateKey(String(g))).join(', ');
  }

  /** Backend sends { key, detail }[] with staff-facing copy (thresholds vs actuals). */
  function previewFailedGateDetails(row: Record<string, unknown>, field = 'failedGateDetails'): { key: string; detail: string }[] {
    const raw = row[field];
    if (!Array.isArray(raw)) return [];
    const out: { key: string; detail: string }[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const detail = typeof o.detail === 'string' ? o.detail.trim() : '';
      if (!detail) continue;
      out.push({ key: typeof o.key === 'string' ? o.key : '—', detail });
    }
    return out;
  }

  function describeAutomationSkipReason(reason: string): string {
    switch (reason) {
      case 'disabled':
        return 'Rule disabled';
      case 'from_stage_mismatch':
        return 'Member not in source stage';
      case 'invalid_target':
        return 'Invalid target stage';
      case 'graph_disallowed':
        return 'No graph edge';
      case 'before_threshold':
        return 'Before promote threshold';
      case 'current_stage_gates_still_pass':
        return 'Current stage gates still pass';
      case 'invalid_rule':
        return 'Invalid rule config';
      default:
        return reason;
    }
  }

  function describeGateKey(gate: string): string {
    switch (gate) {
      case 'min_account_age_days':
        return 'Min account age';
      case 'min_days_in_guild':
        return 'Min days in guild';
      case 'min_engagement_score':
        return 'Min engagement score';
      case 'min_roster_attendances':
        return 'Min roster attendances';
      case 'require_main_org':
        return 'Require main org';
      case 'require_application_ticket_approved':
        return 'Approved lifecycle application ticket';
      case 'require_staff_approval_ticket':
        return 'Staff approval ticket';
      case 'global_min_engagement_score_for_promotion':
        return 'Global min engagement (promotion)';
      case 'global_min_roster_attendances_for_promotion':
        return 'Global min roster attendances (promotion)';
      default:
        return gate;
    }
  }

  function formatPreviewGeneratedAt(iso: unknown): string {
    if (typeof iso !== 'string' || !iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
  }

  function lifecycleMemberHref(userId: string): string {
    if (!serverId) return '#';
    return `/u/${serverId}/lifecycle?member=${encodeURIComponent(userId)}`;
  }

  function previewAvatarSrc(avatarUrl: unknown, userId: string): string {
    if (typeof avatarUrl === 'string' && avatarUrl.startsWith('http')) return avatarUrl;
    try {
      const i = Number((BigInt(userId) >> 22n) % 6n);
      return `https://cdn.discordapp.com/embed/avatars/${i}.png`;
    } catch {
      return 'https://cdn.discordapp.com/embed/avatars/0.png';
    }
  }

  function formatPreviewInactivityMode(mode: unknown): string {
    if (mode === 'legacy_role_strip') return 'Legacy strip';
    if (mode === 'lifecycle_only') return 'Lifecycle only';
    return String(mode ?? '—');
  }

  function formatPreviewLastActive(iso: unknown): string {
    if (typeof iso !== 'string' || !iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
  }

  async function runAutomationPreview() {
    if (!serverId) return;
    automationPreviewOpen = true;
    automationPreviewLoading = true;
    automationPreviewError = null;
    automationPreviewData = null;
    automationPreviewSource = 'saved';
    let timeout: ReturnType<typeof setTimeout> | null = null;
    try {
      const controller = new AbortController();
      timeout = setTimeout(() => controller.abort(), 30000);
      const overrides: Record<string, unknown> = {
        enabled: form.enabled,
        cutoff: Number(form.cutoff) || 14,
        inactiveRoleId: form.inactiveRoleId || null,
        ignoredRoleIds: form.ignoredRoleIds,
        activityRoleDryRun: form.activityRoleDryRun,
        activityMonitorLegacyRoleStrip: form.activityMonitorLegacyRoleStrip,
        activityMonitorDiscordIsolateOnCutoff: form.activityMonitorDiscordIsolateOnCutoff,
        lifecycleManagedRoleIds: form.lifecycleManagedRoleIds,
        memberJoinStageId: memberJoinStageId === 'new' ? null : memberJoinStageId,
        stageDefinitions: stageDefinitions.filter((d) => d.id).map((d) => ({
          id: d.id,
          label: d.label,
          automationRules: Array.isArray(d.automationRules)
            ? d.automationRules.map((r) => ({
                id: r?.id ?? null,
                kind: r?.kind ?? null,
                targetStageId: r?.targetStageId ?? null,
                afterDays: r?.afterDays ?? null,
                enabled: r?.enabled ?? true
              }))
            : [],
          allowedNextStageIds: d.allowedNextStageIds,
          activityMonitorInactiveSource: d.activityMonitorInactiveSource ?? null,
          activityMonitorInactiveCutoffDays: d.activityMonitorInactiveCutoffDays ?? null,
          autoTransitionAfterDays: d.autoTransitionAfterDays ?? null,
          autoTransitionTargetStageId: d.autoTransitionTargetStageId ?? null,
          autoDemoteAfterDays: d.autoDemoteAfterDays ?? null,
          autoDemoteTargetStageId: d.autoDemoteTargetStageId ?? null,
          positionX: d.positionX ?? null,
          positionY: d.positionY ?? null,
          disabled: d.disabled === true
        })),
        stageRoleRules: Object.fromEntries(
          stageDefinitions
            .filter((d) => d.id)
            .map((d) => [d.id, stageRoleRules[d.id] ?? {}])
        ),
        roleActions: Object.fromEntries(
          stageDefinitions
            .filter((d) => d.id)
            .map((d) => [d.id, roleActions[d.id] ?? { addRoleIds: [], removeRoleIds: [] }])
        ),
        stageManagedRoleIds: Object.fromEntries(
          stageDefinitions.filter((d) => d.id).map((d) => [d.id, stageManagedRoleIds[d.id] ?? []])
        )
      };
      if (applicationsDraft) {
        Object.assign(overrides, applicationsDraft);
      }
      const hasUnsavedDraft = isDirty || stagesDirty || applicationsDirty;
      const response = await fetch('/api/lifecycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          path: `/guilds/${serverId}/lifecycle/automation-preview`,
          previewOnly: hasUnsavedDraft,
          overrides: hasUnsavedDraft ? overrides : undefined
        })
      });
      if (timeout) clearTimeout(timeout);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error?.message || result?.message || result?.error || 'Preview failed');
      }
      automationPreviewData = (result?.data ?? result) as Record<string, unknown>;
      automationPreviewSource =
        String((result?.data ?? result)?.source ?? '').toLowerCase() === 'draft' ? 'draft' : 'saved';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        automationPreviewError = 'Preview timed out after 30s. Try again or narrow the rules while debugging.';
      } else {
        automationPreviewError = e instanceof Error ? e.message : 'Preview failed';
      }
    } finally {
      if (timeout) clearTimeout(timeout);
      automationPreviewLoading = false;
    }
  }

  async function loadGuildOptions() {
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
      const roles = Array.isArray(body?.data?.roles) ? body.data.roles : [];
      const channels = Array.isArray(body?.data?.channels) ? body.data.channels : [];
      availableRoles = roles
        .map((role: any) => ({
          id: String(role.id ?? role.object_id ?? ''),
          name: String(role.name ?? role.object_name ?? ''),
          color: role.color ?? role.object_color ?? role.colorRaw ?? null
        }))
        .filter((role: any) => role.id && role.name);
      availableChannels = channels
        .map((channel: any) => ({
          id: String(channel.id ?? channel.object_id ?? ''),
          name: String(channel.name ?? channel.object_name ?? ''),
          type: String(channel.type ?? '')
        }))
        .filter((channel: any) => channel.id && channel.name);
    } catch {
      availableRoles = [];
      availableChannels = [];
    }
  }

  async function saveCoreConfig() {
    if (!serverId) return;
    saving = true;
    coreSaveStatus = 'saving';
    error = null;
    try {
      const response = await fetch('/api/lifecycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: `/guilds/${serverId}/lifecycle/config`,
          enabled: form.enabled,
          cutoff: Number(form.cutoff) || 14,
          inactiveRoleId: form.inactiveRoleId || null,
          logChannelId: form.logChannelId || null,
          showHierarchyErrors: form.showHierarchyErrors,
          ignoredRoleIds: form.ignoredRoleIds,
          autoroleEnabled: form.autoroleEnabled,
          autoJoinRoleId: form.autoJoinRoleId || null,
          activityRoleDryRun: form.activityRoleDryRun,
          activityMonitorLegacyRoleStrip: form.activityMonitorLegacyRoleStrip,
          activityMonitorDiscordIsolateOnCutoff: form.activityMonitorDiscordIsolateOnCutoff,
          lifecycleManagedRoleIds: form.lifecycleManagedRoleIds
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error?.message || result?.message || result?.error || 'Failed to save lifecycle core settings');
      }
      await loadLifecycle({ silent: true });
      coreSaveStatus = 'saved';
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to save lifecycle core settings';
      toast.error(error ?? 'Something went wrong');
      coreSaveStatus = 'not-saved';
    } finally {
      saving = false;
    }
  }

  async function saveStages() {
    if (!serverId) return;
    savingStages = true;
    stageSaveStatus = 'saving';
    error = null;
    try {
      const response = await fetch('/api/lifecycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: `/guilds/${serverId}/lifecycle/config`,
          stageRenames: stageRenames.length ? stageRenames : undefined,
          memberJoinStageId: memberJoinStageId === 'new' ? null : memberJoinStageId,
          stageDefinitions: stageDefinitions.filter((d) => d.id).map((d) => ({
            id: d.id,
            label: d.label,
            automationRules: Array.isArray(d.automationRules)
              ? d.automationRules.map((r) => ({
                  id: r?.id ?? null,
                  kind: r?.kind ?? null,
                  targetStageId: r?.targetStageId ?? null,
                  afterDays: r?.afterDays ?? null,
                  enabled: r?.enabled ?? true
                }))
              : [],
            allowedNextStageIds: d.allowedNextStageIds,
            activityMonitorInactiveSource: d.activityMonitorInactiveSource ?? null,
            activityMonitorInactiveCutoffDays: d.activityMonitorInactiveCutoffDays ?? null,
            autoTransitionAfterDays: d.autoTransitionAfterDays ?? null,
            autoTransitionTargetStageId: d.autoTransitionTargetStageId ?? null,
            autoDemoteAfterDays: d.autoDemoteAfterDays ?? null,
            autoDemoteTargetStageId: d.autoDemoteTargetStageId ?? null,
            positionX: d.positionX ?? null,
            positionY: d.positionY ?? null,
            disabled: d.disabled === true
          })),
          stageRoleRules: Object.fromEntries(
            stageDefinitions
              .filter((d) => d.id)
              .map((d) => [d.id, stageRoleRules[d.id] ?? {}])
          ),
          roleActions: Object.fromEntries(
            stageDefinitions
              .filter((d) => d.id)
              .map((d) => [d.id, roleActions[d.id] ?? { addRoleIds: [], removeRoleIds: [] }])
          ),
          stageManagedRoleIds: Object.fromEntries(
            stageDefinitions.filter((d) => d.id).map((d) => [d.id, stageManagedRoleIds[d.id] ?? []])
          )
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error?.message || result?.message || result?.error || 'Failed to save stage graph');
      }
      stageRenames = [];
      await loadLifecycle({ silent: true });
      stageSaveStatus = 'saved';
    } catch (err) {
      error = err instanceof Error ? err.message : 'Failed to save stage graph';
      toast.error(error ?? 'Something went wrong');
      stageSaveStatus = 'not-saved';
    } finally {
      savingStages = false;
    }
  }

  $effect(() => {
    if (loading && payload == null) {
      loadLifecycle();
      loadGuildOptions();
    }
  });

  $effect(() => {
    if (savingStages || stageSaveStatus === 'saving') return;
    if (stageGraphBaseline === null) return;
    if (stagesDirty && stageSaveStatus !== 'not-saved') {
      stageSaveStatus = 'not-saved';
    }
  });

  $effect(() => {
    if (saving || coreSaveStatus === 'saving') return;
    if (payload == null) return;
    if (isDirty && coreSaveStatus !== 'not-saved') {
      coreSaveStatus = 'not-saved';
    }
  });

</script>

<Page>
  <PageToolbar>
    <Button type="button" variant="ghost" size="sm" onclick={() => goAdvanced('lifecycle-basic')}>Activity &amp; roles</Button>
    <Button type="button" variant="ghost" size="sm" onclick={() => goAdvanced('lifecycle-stages')}>Stages</Button>
    <Button type="button" variant="ghost" size="sm" onclick={() => goAdvanced('lifecycle-applications')}>Applications</Button>
  </PageToolbar>

{#if loading}
  <PageBody width="narrow">
    <PageState variant="loading" skeleton="form" />
  </PageBody>
{:else}
  <PageBody width="wide">
    <div class="space-y-10">
        <div id="lifecycle-basic" class="scroll-mt-4">
          <section class="space-y-6">
            <header class="border-b border-border pb-4">
              <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <h2 class="font-serif text-lg font-semibold">Activity & roles</h2>
                {#if coreSaveStatus !== null}
                  <div class="flex flex-wrap items-center gap-3 lg:ml-auto">
                    <div class="flex items-center gap-2 text-sm text-muted-foreground">
                      {#if saving || coreSaveStatus === 'saving'}
                        <Loader2 class="h-4 w-4 animate-spin" />
                        <span>Saving...</span>
                      {:else if coreSaveStatus === 'saved'}
                        <CheckCircle2 class="h-4 w-4 text-success" />
                        <span>Saved</span>
                      {:else if coreSaveStatus === 'no-changes'}
                        <CheckCircle2 class="h-4 w-4 text-success" />
                        <span>No changes made</span>
                      {:else if coreSaveStatus === 'not-saved'}
                        <AlertCircle class="h-4 w-4 text-warning" />
                        <span>Unsaved changes</span>
                      {/if}
                    </div>
                    <Button type="button" variant="outline" onclick={openSetupChecklist}>Setup checklist</Button>
                    <Button type="button" variant="outline" onclick={runAutomationPreview} disabled={!serverId}>
                      <ClipboardList class="mr-2 h-4 w-4" />
                      Automation preview
                    </Button>
                    <Button onclick={saveCoreConfig} disabled={!isDirty || saving} class="min-w-[120px]">
                      <Save class="mr-2 h-4 w-4" />
                      Save
                    </Button>
                  </div>
                {/if}
              </div>
            </header>
            <div class="space-y-6">
                {#if readiness.warnings.length > 0 || readiness.status === 'needs_attention'}
                  <div class="space-y-3">
                    {#if readiness.warnings.length > 0}
                      <Callout variant="warning">
                        {#each readiness.warnings as w}
                          <p class="text-muted-foreground">{w}</p>
                        {/each}
                      </Callout>
                    {/if}
                    {#if readiness.status === 'needs_attention' && readiness.requiredMissing.length > 0}
                      <div class="flex flex-wrap items-start gap-2 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm">
                        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                        <div class="min-w-0 flex-1 space-y-1">
                          <p class="font-medium text-danger">Before Lifecycle is ready</p>
                          <ul class="list-disc space-y-0.5 pl-4 text-muted-foreground">
                            {#each readiness.requiredMissing as m}
                              <li>{m.title}</li>
                            {/each}
                          </ul>
                        </div>
                      </div>
                    {/if}
                    {#if readiness.optionalGaps.length > 0}
                      <div class="rounded-lg border border-muted-foreground/20 bg-muted/30 p-3 text-sm">
                        <p class="font-medium text-foreground">Optional next steps</p>
                        <ul class="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                          {#each readiness.optionalGaps as g}
                            <li>{g.title}</li>
                          {/each}
                        </ul>
                      </div>
                    {/if}
                  </div>
                {/if}

                <div class="flex items-start justify-between gap-4 rounded-md border p-4">
                  <div class="space-y-1">
                    <div class="text-sm font-medium">Enable lifecycle</div>
                    <p class="text-xs text-muted-foreground">Turns automated stages and activity handling on for this server.</p>
                  </div>
                  <Switch bind:checked={form.enabled} disabled={saving} />
                </div>

                {#if activityMonitorLifecycleOnly}
                  <div
                    class="rounded-md border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground"
                    role="note"
                  >
                    <span class="font-medium text-foreground">Inactivity</span> still runs: members are marked inactive, then
                    lifecycle moves them to the inactive stage and applies roles from <span class="font-medium text-foreground"
                      >Stages</span>. Configure per-stage Activity Monitor options there.
                  </div>
                {/if}

                <div class="grid gap-4 lg:grid-cols-2">
                  <div class="space-y-2">
                    <p class="text-sm font-medium">Inactive after (days)</p>
                    <p class="text-xs text-muted-foreground">How long without qualifying activity before someone can be inactive.</p>
                    <input
                      class="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      bind:value={form.cutoff}
                      type="number"
                      min="1"
                      max="9999"
                    />
                  </div>

                  <div class="space-y-2">
                    <p class="text-sm font-medium">Inactive role</p>
                    <p class="text-xs text-muted-foreground">Discord role used for the inactive stage.</p>
                    <DiscordEntityPicker
                      kind="role"
                      options={roleOptions}
                      bind:value={form.inactiveRoleId}
                      placeholder="Choose role"
                      emptyLabel="No roles available"
                      searchPlaceholder="Search roles..."
                    />
                  </div>

                  <div class="space-y-2">
                    <p class="text-sm font-medium">Log channel</p>
                    <p class="text-xs text-muted-foreground">Lifecycle posts important events here.</p>
                    <DiscordEntityPicker
                      kind="channel"
                      options={channelOptions}
                      bind:value={form.logChannelId}
                      placeholder="Choose channel"
                      emptyLabel="No channels available"
                      searchPlaceholder="Search channels..."
                    />
                  </div>

                  <div class="space-y-2">
                    <p class="text-sm font-medium">Ignored roles</p>
                    <p class="text-xs text-muted-foreground">Activity checks can skip these roles when configured.</p>
                    <RoleMultiSelect
                      options={roleMultiSelectOptions}
                      bind:selectedValues={form.ignoredRoleIds}
                      placeholder="Select ignored roles..."
                      itemLabel="roles"
                      searchPlaceholder="Search roles..."
                      hideSelectedBadges={false}
                    />
                  </div>
                </div>

                <div class="space-y-2">
                  <p class="text-sm font-medium">Managed stage roles (pool)</p>
                  <p class="text-xs text-muted-foreground">
                    Only these roles can be granted per stage. Each stage’s Discord roles tab picks from this list.
                  </p>
                  <RoleMultiSelect
                    options={roleMultiSelectOptions}
                    bind:selectedValues={form.lifecycleManagedRoleIds}
                    placeholder="Pool of roles lifecycle may assign per stage…"
                    itemLabel="roles"
                    searchPlaceholder="Search roles..."
                    hideSelectedBadges={false}
                  />
                  <button
                    type="button"
                    class="text-xs font-medium text-primary underline-offset-4 hover:underline"
                    onclick={() => (learnPoolOpen = !learnPoolOpen)}
                  >
                    {learnPoolOpen ? 'Hide details' : 'Learn more'}
                  </button>
                  {#if learnPoolOpen}
                    <p class="text-xs text-muted-foreground rounded-md border bg-muted/30 p-3">
                      {#if activityMonitorLifecycleOnly}
                        Lifecycle applies these roles per stage (including inactive). The Activity Monitor inactive role stays
                        available for the inactive stage when it’s in the pool.
                      {:else}
                        Inactive is configured from the sidebar (off the graph). The inactive role is kept automatically when it’s
                        in the pool.
                      {/if}
                    </p>
                  {/if}
                </div>

                <div class="rounded-lg border p-4 space-y-3">
                  <div>
                    <h3 class="text-sm font-semibold">How inactive members’ Discord roles should be handled</h3>
                    <p class="text-xs text-muted-foreground mt-1">
                      Current policy:
                      {#if form.activityMonitorLegacyRoleStrip}
                        Legacy strip (no lifecycle inactivity from the scheduled job)
                      {:else if form.activityMonitorDiscordIsolateOnCutoff}
                        Lifecycle inactivity + Discord inactive-only (same isolation as classic strip)
                      {:else}
                        Lifecycle inactivity only (Discord visibility follows stage / pool rules — not mass-replaced)
                      {/if}
                    </p>
                  </div>
                  <div class="grid gap-3 md:grid-cols-2">
                    <button
                      type="button"
                      class="rounded-lg border p-4 text-left transition-colors hover:bg-muted/50 {form.activityMonitorLegacyRoleStrip
                        ? ''
                        : 'ring-2 ring-primary'}"
                      onclick={pickRecommendedStrip}
                    >
                      <div class="text-sm font-medium">Recommended</div>
                      <p class="mt-2 text-xs text-muted-foreground">
                        Lifecycle moves members to inactive, then by default replaces Discord roles with only the inactive role (so
                        channel permissions and hoisted sidebar match classic strip). Use the toggle below to opt out and rely only
                        on managed-pool / per-stage role rules.
                      </p>
                    </button>
                    <button
                      type="button"
                      class="rounded-lg border border-warning/40 bg-warning/5 p-4 text-left transition-colors hover:bg-warning/10 {form.activityMonitorLegacyRoleStrip
                        ? 'ring-2 ring-warning/60'
                        : ''}"
                      onclick={pickLegacyStrip}
                    >
                      <div class="flex items-center gap-2 text-sm font-medium text-foreground">
                        <AlertTriangle class="h-4 w-4 shrink-0" />
                        Legacy
                      </div>
                      <p class="mt-2 text-xs text-muted-foreground">
                        Classic Activity Monitor only: strip to the inactive role and restore stored roles on resume—without
                        lifecycle inactivity transitions or restore signals from this path. Use only if an older workflow depends on
                        this.
                      </p>
                    </button>
                  </div>
                  {#if !form.activityMonitorLegacyRoleStrip}
                    <div class="flex items-start justify-between gap-4 rounded-md border bg-muted/20 p-3">
                      <div class="space-y-1 pr-2">
                        <div class="text-sm font-medium">Discord inactive-only after cutoff</div>
                        <p class="text-xs text-muted-foreground">
                          After the lifecycle inactive transition, also set Discord roles to only the configured inactive role
                          (+ @everyone). Disable only if your stage role pool fully controls visibility without this step.
                        </p>
                      </div>
                      <Switch bind:checked={form.activityMonitorDiscordIsolateOnCutoff} disabled={saving} />
                    </div>
                  {/if}
                </div>

              <div id="lifecycle-advanced" class="scroll-mt-4 space-y-6 border-t border-border pt-6">
                <h3 class="text-sm font-semibold">Advanced</h3>

                <div class="flex items-start justify-between gap-4 rounded-md border p-3">
                  <div class="space-y-1 pr-2">
                    <div class="text-sm font-medium">Show hierarchy errors</div>
                    <p class="text-xs text-muted-foreground">Surfaces Discord role hierarchy issues (often when legacy strip runs).</p>
                  </div>
                  <Switch bind:checked={form.showHierarchyErrors} disabled={saving} />
                </div>

                <div class="rounded-md border p-4">
                  <div class="flex items-start justify-between gap-4">
                    <div class="space-y-1">
                      <div class="text-sm font-medium">Auto-role on join</div>
                      <p class="text-xs text-muted-foreground">Assign a role immediately when someone joins the server.</p>
                    </div>
                    <Switch bind:checked={form.autoroleEnabled} disabled={saving} />
                  </div>

                  <div class="mt-4 space-y-2">
                    <p class="text-sm font-medium">Join role</p>
                    <DiscordEntityPicker
                      kind="role"
                      options={roleOptions}
                      bind:value={form.autoJoinRoleId}
                      placeholder="Choose role"
                      emptyLabel="No roles available"
                      searchPlaceholder="Search roles..."
                    />
                  </div>
                </div>

                <div class="rounded-md border p-4 space-y-4">
                  <div class="flex items-start justify-between gap-4">
                    <div class="space-y-1">
                      <div class="text-sm font-medium">Dry-run inactivity role changes</div>
                      <p class="text-xs text-muted-foreground">
                        Preview messages to the log channel only—no activity DB updates, lifecycle transitions, or Discord role
                        changes.
                      </p>
                    </div>
                    <Switch bind:checked={form.activityRoleDryRun} disabled={saving} />
                  </div>
                </div>

              </div>
            </div>
          </section>
        </div>

        <div id="lifecycle-stages" class="scroll-mt-4">
            <section class="space-y-6">
              <header class="border-b border-border pb-4">
                <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div class="space-y-1">
                    <h2 class="font-serif text-lg font-semibold">Stages</h2>
                    <p class="text-xs text-muted-foreground">
                      Engagement and roster thresholds apply per stage (select a stage to edit gates).
                    </p>
                  </div>
                  {#if stageSaveStatus !== null}
                    <div class="flex flex-wrap items-center gap-3 lg:ml-auto">
                      <div class="flex items-center gap-2 text-sm text-muted-foreground">
                        {#if savingStages || stageSaveStatus === 'saving'}
                          <Loader2 class="h-4 w-4 animate-spin" />
                          <span>Saving...</span>
                        {:else if stageSaveStatus === 'saved'}
                          <CheckCircle2 class="h-4 w-4 text-success" />
                          <span>Saved</span>
                        {:else if stageSaveStatus === 'no-changes'}
                          <CheckCircle2 class="h-4 w-4 text-success" />
                          <span>No changes made</span>
                        {:else if stageSaveStatus === 'not-saved'}
                          <AlertCircle class="h-4 w-4 text-warning" />
                          <span>Unsaved changes</span>
                        {/if}
                      </div>
                      <Button onclick={saveStages} disabled={!stagesDirty || savingStages} class="min-w-[120px]">
                        <Save class="mr-2 h-4 w-4" />
                        Save
                      </Button>
                    </div>
                  {/if}
                </div>
              </header>
              <div class="space-y-4">
                <div class="space-y-4 rounded-md border border-dashed bg-muted/25 p-4">
                  <div>
                    <div class="text-sm font-medium">Onboarding stages</div>
                    <p class="mt-1 text-xs text-muted-foreground">
                      Disable stages you do not use—they stay out of the graph and cannot be selected as transition targets.
                      Members already in a disabled stage can still move to other stages.
                    </p>
                  </div>
                  <div class="grid gap-3 sm:grid-cols-3">
                    {#each DISABLABLE_STOCK_STAGE_IDS as sid (sid)}
                      {@const def = stageDefinitions.find((d) => d.id === sid)}
                      <label class="flex items-center gap-2 text-sm">
                        <Switch
                          checked={def ? !def.disabled : true}
                          disabled={!def}
                          onCheckedChange={(on) => {
                            if (def) setStockStageDisabled(sid, on);
                          }}
                        />
                        <span>{def?.label ?? sid}</span>
                      </label>
                    {/each}
                  </div>
                  <div class="space-y-2">
                    <label for="member-join-stage" class="text-sm font-medium">Starting stage for new members</label>
                    <p class="text-xs text-muted-foreground">
                      Used when someone joins the server and lifecycle creates their record.
                    </p>
                    {#if joinStageSelectOptions.length === 0}
                      <p class="text-xs text-danger">Enable at least one non-terminal stage to choose a starting stage.</p>
                    {:else}
                      <select
                        id="member-join-stage"
                        class="h-9 w-full max-w-md rounded-md border border-input bg-background px-2 text-sm"
                        bind:value={memberJoinStageId}
                      >
                        {#each joinStageSelectOptions as opt (opt.value)}
                          <option value={opt.value}>{opt.label}</option>
                        {/each}
                      </select>
                    {/if}
                  </div>
                </div>
                <LifecycleStageGraphEditor
                  bind:stageDefinitions
                  bind:stageRoleRules
                  bind:roleActions
                  bind:stageRenames
                  bind:stageManagedRoleIds
                  analyticsEnabled={analyticsEnabled}
                  rostersEnabled={rostersEnabled}
                  showRequireMainOrg={showRequireMainOrg}
                  stageIds={stageDefinitions.map((d) => d.id)}
                  stageCounts={stageCounts}
                  roleMultiSelectOptions={roleMultiSelectOptions}
                  stageSchema={stageSchema}
                  lifecycleManagedRoleIds={form.lifecycleManagedRoleIds}
                  ticketsEnabled={ticketsEnabled}
                  applicationTicketsEnabled={applicationTicketsEnabled}
                  ticketCategoryOptions={ticketCategoryOptions}
                  applicationFlowTargetsByCategoryId={applicationFlowTargetsByCategoryId}
                  lifecycleApplicationTicketCategoryIds={Array.isArray(lifecycleConfig?.applicationCategoryIds)
                    ? lifecycleConfig.applicationCategoryIds.map(String)
                    : []}
                  onSave={saveStages}
                  showInlineSaveButton={false}
                />
              </div>
            </section>
        </div>

        <div id="lifecycle-applications" class="scroll-mt-4">
          {#key serverId}
            <LifecycleApplicationsSection
              {serverId}
              payload={payload}
              stageDefinitionIds={stageDefinitionIdsForApplications}
              bind:applicationsDirty
              bind:applicationsDraft
              onReload={async () => loadLifecycle({ silent: true })}
            />
          {/key}
        </div>
      </div>

    <Dialog.Root bind:open={setupChecklistOpen}>
      <Dialog.Content class="max-h-[min(90vh,720px)] max-w-lg overflow-y-auto sm:max-w-xl">
        <Dialog.Header class="space-y-2 text-left">
          <Dialog.Title>Setup checklist</Dialog.Title>
          <Dialog.Description class="sr-only">
            Guided steps; use Configure in the list to scroll to each section on this page.
          </Dialog.Description>
        </Dialog.Header>
        <div class="mt-4">
          <LifecycleConfigSetup
            compactHeader={true}
            hideReadinessBanners={true}
            readiness={readiness}
            onConfigure={(a) => {
              goAdvanced(a);
            }}
            onOpenAdvanced={() => {
              setupChecklistOpen = false;
            }}
          />
        </div>
      </Dialog.Content>
    </Dialog.Root>

    <Dialog.Root bind:open={automationPreviewOpen}>
      <Dialog.Content class="max-h-[min(90vh,900px)] w-[min(96vw,80rem)] max-w-none overflow-y-auto sm:max-w-none">
        <Dialog.Header class="space-y-2 text-left">
          <Dialog.Title>Automation preview</Dialog.Title>
          <Dialog.Description class="sr-only">
            Read-only simulation of scheduled lifecycle automation.
          </Dialog.Description>
        </Dialog.Header>
        <div class="mt-4 space-y-6 text-sm">
          {#if automationPreviewLoading}
            <div class="flex items-center gap-2 text-muted-foreground">
              <Loader2 class="h-4 w-4 animate-spin" />
              Building preview…
            </div>
          {:else if automationPreviewError}
            <p class="text-danger">{automationPreviewError}</p>
          {:else if automationPreviewData}
            {@const previewAsOf = formatPreviewGeneratedAt(automationPreviewData.generatedAt)}
            <p class="text-xs text-muted-foreground">
              {[
                previewAsOf ? previewAsOf : '',
                automationPreviewSource === 'draft' ? 'Draft' : 'Saved',
                automationPreviewData.activityMonitorEnabled === false ? 'Activity monitor off' : ''
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {#if automationPreviewData.activityRoleDryRun}
              <p class="text-xs text-muted-foreground">Discord dry-run: log only.</p>
            {/if}
            {#if Array.isArray(automationPreviewData.issues) && automationPreviewData.issues.length > 0}
              <Callout variant="warning">
                {#each automationPreviewData.issues as issue}
                  <p class="text-xs">{String(issue)}</p>
                {/each}
              </Callout>
            {/if}

            <section class="space-y-2">
              <h3 class="text-sm font-semibold">Inactivity</h3>
              {#if automationPreviewData.inactivity && typeof automationPreviewData.inactivity === 'object'}
                {@const inc = automationPreviewData.inactivity as { items?: unknown[]; totalCount?: number; truncated?: boolean }}
                <p class="text-xs text-muted-foreground">
                  {inc.totalCount ?? 0}{inc.truncated ? ' (truncated)' : ''}
                </p>
                {#if Array.isArray(inc.items) && inc.items.length > 0}
                  <div class="max-h-64 overflow-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead class="w-[min(14rem,40%)]">Member</TableHead>
                          <TableHead>Cutoff</TableHead>
                          <TableHead>Mode</TableHead>
                          <TableHead>Last active</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {#each inc.items as row}
                          {#if row && typeof row === 'object'}
                            {@const r = row as Record<string, unknown>}
                            {@const uid = String(r.userId ?? '')}
                            <TableRow>
                              <TableCell class="py-2">
                                <a
                                  href={lifecycleMemberHref(uid)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  class="flex items-center gap-2 text-foreground underline-offset-4 hover:underline"
                                >
                                  <img
                                    src={previewAvatarSrc(r.avatarUrl, uid)}
                                    alt=""
                                    class="h-8 w-8 shrink-0 rounded-full bg-muted"
                                    width="32"
                                    height="32"
                                  />
                                  <span class="min-w-0 truncate font-medium">{String(r.displayName ?? uid)}</span>
                                </a>
                              </TableCell>
                              <TableCell class="py-2">{String(r.cutoffDays ?? '—')}d</TableCell>
                              <TableCell class="py-2 text-muted-foreground">{formatPreviewInactivityMode(r.mode)}</TableCell>
                              <TableCell class="py-2 text-muted-foreground">{formatPreviewLastActive(r.lastActiveAt)}</TableCell>
                            </TableRow>
                          {/if}
                        {/each}
                      </TableBody>
                    </Table>
                  </div>
                {:else}
                  <p class="text-xs text-muted-foreground">No members match inactivity rules right now.</p>
                {/if}
              {/if}
            </section>

            <section class="space-y-2">
              <h3 class="text-sm font-semibold">Stage automation</h3>
              {#if automationPreviewData.activityMonitorLegacyRoleStrip === true}
                <p class="text-xs text-muted-foreground">
                  Legacy role-strip mode is on. Stage automation and gate evaluations are disabled.
                </p>
              {:else if automationPreviewData.autoStageChanges && typeof automationPreviewData.autoStageChanges === 'object'}
                {@const st = automationPreviewData.autoStageChanges as { items?: unknown[]; totalCount?: number; truncated?: boolean }}
                <p class="text-xs text-muted-foreground">
                  {st.totalCount ?? 0}{st.truncated ? ' (truncated)' : ''}
                </p>
                {#if Array.isArray(st.items) && st.items.length > 0}
                  <div class="max-h-64 overflow-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead class="w-[min(14rem,40%)]">Member</TableHead>
                          <TableHead>Transition</TableHead>
                          <TableHead>Rule</TableHead>
                          <TableHead>Reason</TableHead>
                          <TableHead>Outcome</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {#each st.items as row}
                          {#if row && typeof row === 'object'}
                            {@const r = row as Record<string, unknown>}
                            {@const uid = String(r.userId ?? '')}
                            <TableRow>
                              <TableCell class="py-2">
                                <a
                                  href={lifecycleMemberHref(uid)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  class="flex items-center gap-2 text-foreground underline-offset-4 hover:underline"
                                >
                                  <img
                                    src={previewAvatarSrc(r.avatarUrl, uid)}
                                    alt=""
                                    class="h-8 w-8 shrink-0 rounded-full bg-muted"
                                    width="32"
                                    height="32"
                                  />
                                  <span class="min-w-0 truncate font-medium">{String(r.displayName ?? uid)}</span>
                                </a>
                              </TableCell>
                              <TableCell class="py-2 font-mono text-xs">
                                {String(r.fromStageId ?? '—')} → {String(r.targetStageId ?? '—')}
                              </TableCell>
                              <TableCell class="py-2 text-xs">
                                <span class="font-medium">{String(r.ruleKind ?? '—')}</span>
                                {#if r.ruleId}
                                  <p class="mt-0.5 font-mono text-[11px] text-muted-foreground">{String(r.ruleId)}</p>
                                {/if}
                              </TableCell>
                              <TableCell class="py-2 text-xs text-muted-foreground">
                                {typeof r.reason === 'string' && r.reason.trim() !== '' ? r.reason : '—'}
                              </TableCell>
                              <TableCell class="py-2">
                                {@const gateDetails = previewFailedGateDetails(r, 'failedGateDetails')}
                                {@const triggerDetails = previewFailedGateDetails(r, 'demoteTriggerGateDetails')}
                                {@const oc = String(r.outcome ?? '')}
                                {@const isDemote = String(r.ruleKind ?? '') === 'demote_on_gate_failure'}
                                {#if triggerDetails.length > 0 && oc === 'gates' && isDemote}
                                  <p class="text-xs font-medium text-foreground">
                                    Why demotion applies — lost retention on <span class="font-mono font-normal text-muted-foreground"
                                      >{typeof r.demoteTriggerRuleStageId === 'string' && r.demoteTriggerRuleStageId.trim() !== ''
                                        ? r.demoteTriggerRuleStageId
                                        : String(r.fromStageId ?? 'current')}</span
                                    >:
                                  </p>
                                  <ul class="mt-1.5 list-disc space-y-1 pl-4 text-sm leading-snug text-foreground">
                                    {#each triggerDetails as g}
                                      <li>
                                        {g.detail}
                                        <span class="ml-1 font-mono text-[10px] text-muted-foreground">({g.key})</span>
                                      </li>
                                    {/each}
                                  </ul>
                                {/if}
                                {#if gateDetails.length > 0}
                                  <p
                                    class="text-xs font-medium text-foreground {triggerDetails.length > 0 && oc === 'gates' && isDemote
                                      ? 'mt-3'
                                      : ''}"
                                  >
                                    {#if oc === 'would_apply'}
                                      Current stage role rule
                                    {:else if oc === 'gates' && isDemote}
                                      Why move is blocked — target entry rule
                                    {:else if oc === 'gates'}
                                      Target stage role rule
                                    {:else}
                                      Gate check
                                    {/if}
                                    {#if typeof r.failedGatesRuleStageId === 'string' && r.failedGatesRuleStageId.trim() !== ''}
                                      <span class="ml-1 font-mono font-normal text-muted-foreground"
                                        >({r.failedGatesRuleStageId})</span
                                      >
                                    {/if}
                                  </p>
                                  <ul class="mt-1.5 list-disc space-y-1 pl-4 text-sm leading-snug text-foreground">
                                    {#each gateDetails as g}
                                      <li>
                                        {g.detail}
                                        <span class="ml-1 font-mono text-[10px] text-muted-foreground">({g.key})</span>
                                      </li>
                                    {/each}
                                  </ul>
                                {:else if Array.isArray(r.failedGates) && r.failedGates.length > 0}
                                  {@const gl = r.failedGates as unknown[]}
                                  {@const gateStr = formatPreviewGateList(gl)}
                                  <p class="text-sm font-medium text-foreground">
                                    {#if oc === 'would_apply'}
                                      Current stage (not met): {gateStr}
                                    {:else if oc === 'gates'}
                                      Target entry (not met): {gateStr}
                                    {:else}
                                      Failed: {gateStr}
                                    {/if}
                                  </p>
                                {/if}
                                <p class="text-xs text-muted-foreground">
                                  {describeAutomationStageOutcome(String(r.outcome ?? ''))}
                                  {#if r.productionSkipsUnmappedTarget === true}
                                    <span class="text-warning"> · prod skip</span>
                                  {/if}
                                </p>
                                {#if typeof r.outcomeDetail === 'string' && r.outcomeDetail && (String(r.outcome ?? '') !== 'gates' || (gateDetails.length === 0 && triggerDetails.length === 0 && (!Array.isArray(r.failedGates) || (r.failedGates as unknown[]).length === 0)))}
                                  <p class="mt-1 text-xs leading-snug text-muted-foreground">{r.outcomeDetail}</p>
                                {/if}
                              </TableCell>
                            </TableRow>
                          {/if}
                        {/each}
                      </TableBody>
                    </Table>
                  </div>
                {:else}
                  <p class="text-xs text-muted-foreground">No automatic transitions queued.</p>
                {/if}
              {/if}
            </section>

            <section class="space-y-2">
              <h3 class="text-sm font-semibold">Skips (debug)</h3>
              {#if automationPreviewData.activityMonitorLegacyRoleStrip === true}
                <p class="text-xs text-muted-foreground">Disabled in legacy role-strip mode.</p>
              {:else if automationPreviewData.autoStageSkips && typeof automationPreviewData.autoStageSkips === 'object'}
                {@const sk = automationPreviewData.autoStageSkips as { items?: unknown[]; totalCount?: number; truncated?: boolean }}
                <p class="text-xs text-muted-foreground">
                  {sk.totalCount ?? 0}{sk.truncated ? ' (truncated)' : ''}
                </p>
                {#if automationPreviewData.autoStageSkipReasonCounts && typeof automationPreviewData.autoStageSkipReasonCounts === 'object'}
                  <div class="text-xs text-muted-foreground">
                    {#each Object.entries(automationPreviewData.autoStageSkipReasonCounts as Record<string, number>) as [reason, count]}
                      <span class="mr-3">{describeAutomationSkipReason(String(reason))}: {Number(count)}</span>
                    {/each}
                  </div>
                {/if}
                {#if Array.isArray(sk.items) && sk.items.length > 0}
                  <div class="max-h-64 overflow-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead class="w-[min(14rem,40%)]">Member</TableHead>
                          <TableHead>From</TableHead>
                          <TableHead>Rule</TableHead>
                          <TableHead>Reason</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {#each sk.items as row}
                          {#if row && typeof row === 'object'}
                            {@const r = row as Record<string, unknown>}
                            {@const uid = String(r.userId ?? '')}
                            <TableRow>
                              <TableCell class="py-2">
                                <a
                                  href={lifecycleMemberHref(uid)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  class="flex items-center gap-2 text-foreground underline-offset-4 hover:underline"
                                >
                                  <img
                                    src={previewAvatarSrc(r.avatarUrl, uid)}
                                    alt=""
                                    class="h-8 w-8 shrink-0 rounded-full bg-muted"
                                    width="32"
                                    height="32"
                                  />
                                  <span class="min-w-0 truncate font-medium">{String(r.displayName ?? uid)}</span>
                                </a>
                              </TableCell>
                              <TableCell class="py-2 font-mono text-xs">{String(r.fromStageId ?? '—')}</TableCell>
                              <TableCell class="py-2 text-xs">{String(r.ruleKind ?? 'rule')}</TableCell>
                              <TableCell class="py-2 text-muted-foreground">
                                {#if Array.isArray(r.failedGates) && r.failedGates.length > 0}
                                  <p class="text-sm font-medium text-foreground">
                                    Failed: {formatPreviewGateList(r.failedGates as unknown[])}
                                  </p>
                                {/if}
                                <span class="text-xs">{describeAutomationSkipReason(String(r.reason ?? ''))}</span>
                                {#if typeof r.outcomeDetail === 'string' && r.outcomeDetail && (!Array.isArray(r.failedGates) || (r.failedGates as unknown[]).length === 0)}
                                  <p class="mt-1 text-xs leading-snug">{r.outcomeDetail}</p>
                                {/if}
                              </TableCell>
                            </TableRow>
                          {/if}
                        {/each}
                      </TableBody>
                    </Table>
                  </div>
                {:else}
                  <p class="text-xs text-muted-foreground">No skip diagnostics for this pass.</p>
                {/if}
              {/if}
            </section>

            <section class="space-y-2">
              <h3 class="text-sm font-semibold">Application tickets</h3>
              {#if automationPreviewData.autoApplicationTickets && typeof automationPreviewData.autoApplicationTickets === 'object'}
                {@const tk = automationPreviewData.autoApplicationTickets as { items?: unknown[]; totalCount?: number; truncated?: boolean }}
                <p class="text-xs text-muted-foreground">
                  {tk.totalCount ?? 0}{tk.truncated ? ' (truncated)' : ''}
                </p>
                {#if Array.isArray(tk.items) && tk.items.length > 0}
                  <div class="max-h-64 overflow-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead class="w-[min(14rem,40%)]">Member</TableHead>
                          <TableHead>Category</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {#each tk.items as row}
                          {#if row && typeof row === 'object'}
                            {@const r = row as Record<string, unknown>}
                            {@const uid = String(r.userId ?? '')}
                            <TableRow>
                              <TableCell class="py-2">
                                <a
                                  href={lifecycleMemberHref(uid)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  class="flex items-center gap-2 text-foreground underline-offset-4 hover:underline"
                                >
                                  <img
                                    src={previewAvatarSrc(r.avatarUrl, uid)}
                                    alt=""
                                    class="h-8 w-8 shrink-0 rounded-full bg-muted"
                                    width="32"
                                    height="32"
                                  />
                                  <span class="min-w-0 truncate font-medium">{String(r.displayName ?? uid)}</span>
                                </a>
                              </TableCell>
                              <TableCell class="py-2">{String(r.categoryName ?? r.categoryId ?? '—')}</TableCell>
                            </TableRow>
                          {/if}
                        {/each}
                      </TableBody>
                    </Table>
                  </div>
                {:else}
                  <p class="text-xs text-muted-foreground">No eligible auto-creates right now.</p>
                {/if}
              {/if}
            </section>
          {/if}
        </div>
        <Dialog.Footer class="mt-4">
          <Button type="button" variant="outline" onclick={() => (automationPreviewOpen = false)}>Close</Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>

    <Dialog.Root bind:open={legacyConfirmOpen}>
      <Dialog.Content class="max-w-md">
        <Dialog.Header>
          <Dialog.Title>Enable legacy role strip?</Dialog.Title>
          <Dialog.Description class="text-sm text-muted-foreground">
            Legacy mode matches pre-lifecycle Activity Monitor: no inactive/restore lifecycle transitions—only Discord role
            strip to the inactive role (and full restore from the saved snapshot on activity resume). Confirm only if your
            server still depends on this.
          </Dialog.Description>
        </Dialog.Header>
        <Dialog.Footer class="gap-2 sm:justify-end">
          <Button type="button" variant="outline" onclick={() => (legacyConfirmOpen = false)}>Cancel</Button>
          <Button type="button" variant="destructive" onclick={confirmLegacyStrip}>Enable legacy mode</Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>

  </PageBody>
{/if}
</Page>
