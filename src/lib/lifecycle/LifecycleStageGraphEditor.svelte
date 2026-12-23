<script lang="ts">
  import { onMount } from 'svelte';
  import { SvelteFlow, Background, BackgroundVariant, Controls, MiniMap, addEdge, type Connection } from '@xyflow/svelte';
  import '@xyflow/svelte/dist/style.css';
  import type { Node, Edge } from '@xyflow/svelte';
  import type { ColorMode } from '@xyflow/svelte';
  import LifecycleStageNode from './LifecycleStageNode.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Switch } from '$lib/components/ui/switch';
  import { X, Plus, Trash2 } from 'lucide-svelte';
  import { theme } from '$lib/stores/theme';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Badge } from '$lib/components/ui/badge';
  import * as Tabs from '$lib/components/ui/tabs';
  import {
    FALLBACK_STAGE_SCHEMA,
    groupStagesForSidebar,
    isSystemStageId,
    schemaEntryFor,
    type StageSchemaEntry
  } from '$lib/lifecycle/stageCatalog';

  export type StageDef = {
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
    /** When set, whether Activity Monitor may demote from this stage to `inactive`. Null = legacy default (true only for probation & member). */
    activityMonitorInactiveSource?: boolean | null;
    /** Days without activity before AM may mark inactive; omit/null = use server-wide Activity Monitor cutoff. */
    activityMonitorInactiveCutoffDays?: number | null;
    autoTransitionAfterDays?: number | null;
    autoTransitionTargetStageId?: string | null;
    /** Legacy field kept for backward compatibility; auto-demote is gate-regression based. */
    autoDemoteAfterDays?: number | null;
    autoDemoteTargetStageId?: string | null;
    positionX?: number | null;
    positionY?: number | null;
    /** When true, stage is hidden from the graph; members can still transition out. */
    disabled?: boolean;
  };
  export type StageRule = {
    minAccountAgeDays?: number | null;
    minDaysInGuild?: number | null;
    minEngagementScore?: number | null;
    minRosterAttendances?: number | null;
    requireMainOrg?: boolean;
    requireApplicationTicketApproved?: boolean;
    requireStaffApprovalTicketCategoryId?: string | null;
  };
  export type RoleAction = { addRoleIds: string[]; removeRoleIds: string[] };

  /** Not shown on the canvas; configured from the stage list / Transitions tab only. */
  const INACTIVE_STAGE_ID = 'inactive';

  const nodeTypes = { lifecycleStage: LifecycleStageNode };

  let {
    stageDefinitions = $bindable([]),
    stageRoleRules = $bindable({}),
    roleActions = $bindable({}) as Record<string, RoleAction>,
    stageRenames = $bindable([]) as { from: string; to: string }[],
    analyticsEnabled = false,
    rostersEnabled = false,
    showRequireMainOrg = false,
    stageIds = [] as string[],
    stageCounts = {} as Record<string, number>,
    roleMultiSelectOptions = [] as Array<{ object_id: string; object_name: string; object_color?: string | number | null }>,
    stageSchema = FALLBACK_STAGE_SCHEMA as StageSchemaEntry[],
    lifecycleManagedRoleIds = [] as string[],
    stageManagedRoleIds = $bindable({}) as Record<string, string[]>,
    ticketsEnabled = false,
    applicationTicketsEnabled = false,
    ticketCategoryOptions = [] as Array<{ id: string; label: string }>,
    /** Application ticket category id → target stage id (lowercase). When empty, staff-gate dropdown hides all application categories (legacy). */
    applicationFlowTargetsByCategoryId = {} as Record<string, string>,
    /** @deprecated Use applicationFlowTargetsByCategoryId; kept for empty-map fallback. */
    lifecycleApplicationTicketCategoryIds = [] as string[],
    onSave,
    showInlineSaveButton = true
  }: {
    stageDefinitions: StageDef[];
    stageRoleRules: Record<string, StageRule>;
    roleActions?: Record<string, RoleAction>;
    stageRenames?: { from: string; to: string }[];
    analyticsEnabled?: boolean;
    rostersEnabled?: boolean;
    showRequireMainOrg?: boolean;
    stageIds?: string[];
    stageCounts?: Record<string, number>;
    roleMultiSelectOptions?: Array<{ object_id: string; object_name: string; object_color?: string | number | null }>;
    stageSchema?: StageSchemaEntry[];
    lifecycleManagedRoleIds?: string[];
    stageManagedRoleIds?: Record<string, string[]>;
    ticketsEnabled?: boolean;
    applicationTicketsEnabled?: boolean;
    ticketCategoryOptions?: Array<{ id: string; label: string }>;
    applicationFlowTargetsByCategoryId?: Record<string, string>;
    lifecycleApplicationTicketCategoryIds?: string[];
    onSave?: () => Promise<void>;
    /** When false, parent supplies Save + status (e.g. lifecycle core page). */
    showInlineSaveButton?: boolean;
  } = $props();

  let nodes = $state<Node[]>([]);
  let edges = $state<Edge[]>([]);
  let selectedStageId = $state<string | null>(null);
  let saving = $state(false);
  let colorMode = $state<ColorMode>('dark');
  let showAddStageDialog = $state(false);
  let newStageSlug = $state('');
  let newStageLabel = $state('');
  let addStageError = $state('');
  let deleteBlockedMessage = $state<string | null>(null);
  let slugEdit = $state('');
  let slugError = $state('');
  let listSearch = $state('');
  let detailTab = $state('transitions');
  onMount(() => {
    const unsub = theme.subscribe((t) => {
      colorMode = t === 'light' ? 'light' : 'dark';
    });
    return unsub;
  });

  const selectedDef = $derived(stageDefinitions.find((d) => d.id === selectedStageId) ?? null);
  const selectedRule = $derived(selectedStageId ? (stageRoleRules[selectedStageId] ?? {}) : {});
  const sidebarGroups = $derived(groupStagesForSidebar(stageSchema, stageDefinitions, listSearch));
  const graphStageDefinitions = $derived(
    stageDefinitions.filter((d) => d.id !== INACTIVE_STAGE_ID && !d.disabled)
  );
  const disabledStageSummaries = $derived(
    stageDefinitions.filter((d) => d.id !== INACTIVE_STAGE_ID && d.disabled)
  );
  const nextStagePickerIds = $derived.by(() => {
    const sel = selectedDef?.id ?? '';
    return stageIds.filter((sid) => {
      if (sid === sel) return false;
      if (sid === 'inactive' && showAmDemotionToggleForStage(sel)) return false;
      const targetDef = stageDefinitions.find((d) => d.id === sid);
      if (targetDef?.disabled) return false;
      return true;
    });
  });

  const managedPool = $derived(
    [...lifecycleManagedRoleIds].filter((id) => typeof id === 'string' && id.trim().length > 0).map((id) => id.trim())
  );

  const lifecycleApplicationTicketCategorySet = $derived(
    new Set(
      lifecycleApplicationTicketCategoryIds
        .map((id) => String(id ?? '').trim())
        .filter(Boolean)
    )
  );

  const applicationFlowTargetKeys = $derived(
    Object.keys(applicationFlowTargetsByCategoryId ?? {}).filter((k) => {
      const t = String((applicationFlowTargetsByCategoryId ?? {})[k] ?? '').trim().toLowerCase();
      return Boolean(k?.trim()) && Boolean(t);
    })
  );
  const useApplicationFlowStaffRouting = $derived(applicationFlowTargetKeys.length > 0);

  /** Staff gate: show non-application categories, plus application categories that target the selected stage. */
  const staffGateTicketCategoryOptions = $derived.by(() => {
    const selStageNorm = selectedStageId ? String(selectedStageId).trim().toLowerCase() : '';
    const flowTargets = applicationFlowTargetsByCategoryId ?? {};
    const hiddenLegacy = lifecycleApplicationTicketCategorySet;

    const base = ticketCategoryOptions.filter((c) => {
      const id = String(c.id ?? '').trim();
      if (!id) return false;
      if (useApplicationFlowStaffRouting) {
        const target = String(flowTargets[id] ?? '').trim().toLowerCase();
        if (target === '') return true;
        return target === selStageNorm;
      }
      return !hiddenLegacy.has(id);
    });

    const sel = String(selectedRule.requireStaffApprovalTicketCategoryId ?? '').trim();
    if (!sel) return base;

    const flowTargetForSel = String(flowTargets[sel] ?? '').trim().toLowerCase();
    const isAppFlow = useApplicationFlowStaffRouting && flowTargetForSel !== '';
    if (isAppFlow && flowTargetForSel !== selStageNorm) {
      const meta = ticketCategoryOptions.find((c) => String(c.id).trim() === sel);
      return [
        {
          id: sel,
          label: `${meta?.label ?? sel} (app flow — Config)`
        },
        ...base
      ];
    }
    if (!useApplicationFlowStaffRouting && hiddenLegacy.has(sel)) {
      const meta = ticketCategoryOptions.find((c) => String(c.id).trim() === sel);
      return [
        {
          id: sel,
          label: `${meta?.label ?? sel} (application flow — pick a general category or configure Applications)`
        },
        ...base
      ];
    }
    return base;
  });

  $effect(() => {
    const pool = new Set(managedPool);
    if (pool.size === 0) return;
    let changed = false;
    const next: Record<string, string[]> = { ...stageManagedRoleIds };
    for (const [stageId, ids] of Object.entries(next)) {
      const filtered = (ids ?? []).filter((id) => pool.has(id));
      if (filtered.length !== (ids?.length ?? 0)) {
        next[stageId] = filtered;
        changed = true;
      }
    }
    if (changed) {
      stageManagedRoleIds = next;
    }
  });
  $effect(() => {
    if (selectedDef) slugEdit = selectedDef.id;
    else slugEdit = '';
  });

  function defsToNodesAndEdges(defs: StageDef[], selectedId: string | null): { nodes: Node[]; edges: Edge[] } {
    const defaultX = 80;
    const defaultY = 80;
    const stepX = 220;
    const stepY = 120;
    const nodes: Node[] = defs.map((d, i) => {
      const sys = isSystemStageId(stageSchema, d.id);
      const sink = schemaEntryFor(stageSchema, d.id)?.activityMonitorSink === true;
      return {
        id: d.id,
        type: 'lifecycleStage',
        selected: selectedId === d.id,
        position: {
          x: d.positionX ?? defaultX + (i % 3) * stepX,
          y: d.positionY ?? defaultY + Math.floor(i / 3) * stepY
        },
        data: {
          id: d.id,
          label: d.label ?? d.id,
          isSystem: sys,
          activityMonitorSink: sink
        }
      };
    });
    const edgeIds = new Set<string>();
    const edges: Edge[] = [];
    for (const d of defs) {
      for (const nextId of d.allowedNextStageIds || []) {
        if (!nextId || !defs.some((x) => x.id === nextId)) continue;
        const eid = `e-${d.id}-${nextId}`;
        if (!edgeIds.has(eid)) {
          edgeIds.add(eid);
          edges.push({ id: eid, source: d.id, target: nextId });
        }
      }
    }
    return { nodes, edges };
  }

  function nodesAndEdgesToDefs(nodes: Node[], edges: Edge[], prevDefs: StageDef[]): StageDef[] {
    const byId = new Map(prevDefs.map((d) => [d.id, d]));
    const nextIdsBySource = new Map<string, string[]>();
    for (const e of edges) {
      const list = nextIdsBySource.get(e.source) ?? [];
      if (!list.includes(e.target)) list.push(e.target);
      nextIdsBySource.set(e.source, list);
    }
    return nodes.map((n) => {
      const prev = byId.get(n.id);
      return {
        id: n.id,
        label: (n.data as any)?.label ?? prev?.label ?? n.id,
        allowedNextStageIds: nextIdsBySource.get(n.id) ?? prev?.allowedNextStageIds ?? [],
        activityMonitorInactiveSource: prev?.activityMonitorInactiveSource,
        activityMonitorInactiveCutoffDays: prev?.activityMonitorInactiveCutoffDays,
        automationRules: Array.isArray(prev?.automationRules) ? [...prev!.automationRules!] : [],
        autoTransitionAfterDays: prev?.autoTransitionAfterDays,
        autoTransitionTargetStageId: prev?.autoTransitionTargetStageId,
        autoDemoteAfterDays: prev?.autoDemoteAfterDays,
        autoDemoteTargetStageId: prev?.autoDemoteTargetStageId,
        positionX: n.position.x,
        positionY: n.position.y,
        disabled: prev?.disabled
      };
    });
  }

  $effect(() => {
    const { nodes: n, edges: e } = defsToNodesAndEdges(graphStageDefinitions, selectedStageId);
    nodes = n;
    edges = e;
  });

  // Sync edge removals (user delete) back to stageDefinitions
  function edgesToAllowedNext(edgeList: Edge[]): Map<string, string[]> {
    const nextBySource = new Map<string, string[]>();
    for (const e of edgeList) {
      const list = nextBySource.get(e.source) ?? [];
      if (!list.includes(e.target)) list.push(e.target);
      nextBySource.set(e.source, list);
    }
    return nextBySource;
  }
  function allowedNextSignature(edgeList: Edge[]): string {
    const m = edgesToAllowedNext(edgeList);
    return JSON.stringify([...m.entries()].map(([k, v]) => [k, [...v].sort()]).sort());
  }
  $effect(() => {
    if (edges.length === 0 && stageDefinitions.length > 0) return; // avoid clearing on initial load
    const sigEdges = allowedNextSignature(edges);
    const sigDefs = allowedNextSignature(defsToNodesAndEdges(graphStageDefinitions, selectedStageId).edges);
    if (sigEdges === sigDefs) return;
    const fromEdges = edgesToAllowedNext(edges);
    stageDefinitions = stageDefinitions.map((d) => {
      if (d.id === INACTIVE_STAGE_ID || d.disabled) {
        return d;
      }
      const next = fromEdges.get(d.id) ?? [];
      if (!showAmDemotionToggleForStage(d.id)) {
        return { ...d, allowedNextStageIds: next };
      }
      const hasInactive = next.includes('inactive');
      let am = d.activityMonitorInactiveSource;
      if (!hasInactive) {
        am = false;
      } else if (am === false) {
        am = true;
      }
      return { ...d, allowedNextStageIds: next, activityMonitorInactiveSource: am };
    });
  });

  // Sync node deletion (user pressed Delete on a node) back to stageDefinitions. Do not remove stages that have members.
  // Stages with `disabled` are intentionally absent from the canvas — not user deletions.
  $effect(() => {
    const nodeIds = new Set(nodes.map((n) => n.id));
    const defIds = new Set(stageDefinitions.map((d) => d.id));
    const disabledIds = new Set(stageDefinitions.filter((d) => d.disabled).map((d) => d.id));
    const removed = [...defIds].filter(
      (id) => !nodeIds.has(id) && id !== INACTIVE_STAGE_ID && !disabledIds.has(id)
    );
    if (removed.length === 0) {
      deleteBlockedMessage = null;
      return;
    }
    const allowedToRemove = removed.filter(
      (id) => (stageCounts[id] ?? 0) === 0 && !isSystemStageId(stageSchema, id)
    );
    const blocked = removed.filter(
      (id) => (stageCounts[id] ?? 0) > 0 || isSystemStageId(stageSchema, id)
    );
    if (blocked.length > 0) {
      const first = blocked[0];
      if (isSystemStageId(stageSchema, first)) {
        deleteBlockedMessage = `Cannot remove system stage "${first}".`;
      } else {
        const n = stageCounts[first] ?? 0;
        deleteBlockedMessage = `Cannot delete stage "${first}": ${n} member${n === 1 ? '' : 's'} ${n === 1 ? 'is' : 'are'} in this stage. Move them to another stage first.`;
      }
    }
    if (allowedToRemove.length === 0) return; // keep stageDefinitions unchanged so the first effect restores the node
    deleteBlockedMessage = null;
    for (const id of allowedToRemove) {
      if (selectedStageId === id) selectedStageId = null;
    }
    stageDefinitions = stageDefinitions
      .filter((d) => !allowedToRemove.includes(d.id))
      .map((d) => ({
        ...d,
        allowedNextStageIds: (d.allowedNextStageIds ?? []).filter((next) => !allowedToRemove.includes(next)),
        autoTransitionTargetStageId: d.autoTransitionTargetStageId && allowedToRemove.includes(d.autoTransitionTargetStageId) ? null : d.autoTransitionTargetStageId,
          autoDemoteTargetStageId: d.autoDemoteTargetStageId && allowedToRemove.includes(d.autoDemoteTargetStageId) ? null : d.autoDemoteTargetStageId,
          automationRules: Array.isArray(d.automationRules)
            ? d.automationRules.map((r) => ({
                ...r,
                targetStageId: r?.targetStageId && allowedToRemove.includes(r.targetStageId) ? null : r.targetStageId
              }))
            : []
      }));
    const nextRules = { ...stageRoleRules };
    for (const id of allowedToRemove) delete nextRules[id];
    stageRoleRules = nextRules;
  });

  function handleConnect(conn: Connection) {
    if (!conn.source || !conn.target) return;
    const targetDef = stageDefinitions.find((d) => d.id === conn.target);
    if (targetDef?.disabled) return;
    edges = addEdge(conn, edges);
    const sourceDef = stageDefinitions.find((d) => d.id === conn.source);
    if (sourceDef) {
      const next = sourceDef.allowedNextStageIds.includes(conn.target!)
        ? sourceDef.allowedNextStageIds
        : [...sourceDef.allowedNextStageIds, conn.target!];
      stageDefinitions = stageDefinitions.map((d) =>
        d.id === conn.source ? { ...d, allowedNextStageIds: next } : d
      );
    }
  }

  function handleNodeDragStop(payload: { targetNode: Node | null; nodes: Node[]; event: MouseEvent | TouchEvent }) {
    const target = payload.targetNode ?? payload.nodes?.[0];
    if (target) {
      stageDefinitions = stageDefinitions.map((d) =>
        d.id === target.id ? { ...d, positionX: target.position.x, positionY: target.position.y } : d
      );
    }
  }

  function handleNodeClick(payload: { node: Node; event: MouseEvent | TouchEvent }) {
    selectedStageId = payload.node.id;
    deleteBlockedMessage = null;
  }

  function handlePaneClick(_payload: { event: MouseEvent }) {
    selectedStageId = null;
    deleteBlockedMessage = null;
  }

  function updateSelectedDef(patch: Partial<StageDef>) {
    if (!selectedStageId) return;
    stageDefinitions = stageDefinitions.map((d) => (d.id === selectedStageId ? { ...d, ...patch } : d));
  }

  function updateSelectedRule(patch: StageRule) {
    if (!selectedStageId) return;
    stageRoleRules = { ...stageRoleRules, [selectedStageId]: { ...selectedRule, ...patch } };
  }

  function toggleAllowedNext(nextId: string) {
    if (!selectedDef) return;
    const on = selectedDef.allowedNextStageIds.includes(nextId);
    const next = on
      ? selectedDef.allowedNextStageIds.filter((id) => id !== nextId)
      : [...selectedDef.allowedNextStageIds, nextId];
    const patch: Partial<StageDef> = { allowedNextStageIds: next };
    if (nextId === 'inactive') {
      patch.activityMonitorInactiveSource = next.includes('inactive');
    }
    updateSelectedDef(patch);
  }

  function amDemotionSwitchChecked(d: StageDef): boolean {
    if (d.activityMonitorInactiveSource === true) return true;
    if (d.activityMonitorInactiveSource === false) return false;
    return d.id === 'probation' || d.id === 'member';
  }

  function setAmDemotionSwitch(on: boolean) {
    if (!selectedStageId) return;
    const id = selectedStageId;
    stageDefinitions = stageDefinitions.map((d) => {
      if (d.id !== id) return d;
      const set = new Set(d.allowedNextStageIds ?? []);
      if (on) set.add('inactive');
      else set.delete('inactive');
      return { ...d, activityMonitorInactiveSource: on, allowedNextStageIds: [...set] };
    });
  }

  function showAmDemotionToggleForStage(id: string): boolean {
    if (id === 'inactive') return false;
    const meta = schemaEntryFor(stageSchema, id);
    if (meta?.category === 'terminal') return false;
    return true;
  }

  function toggleInactiveRestoreTarget(targetId: string, on: boolean) {
    if (!selectedDef || selectedDef.id !== 'inactive') return;
    const set = new Set(selectedDef.allowedNextStageIds ?? []);
    if (on) set.add(targetId);
    else set.delete(targetId);
    updateSelectedDef({ allowedNextStageIds: [...set] });
  }

  function openAddStageDialog() {
    newStageSlug = '';
    newStageLabel = 'New stage';
    addStageError = '';
    showAddStageDialog = true;
  }

  function addStage() {
    const slug = newStageSlug.trim().toLowerCase().replace(/\s+/g, '_');
    if (!slug) {
      addStageError = 'Enter a stage id (slug).';
      return;
    }
    if (!/^[a-z0-9_]+$/.test(slug)) {
      addStageError = 'Use only letters, numbers, and underscores.';
      return;
    }
    const existingIds = new Set(stageDefinitions.map((d) => d.id));
    if (existingIds.has(slug)) {
      addStageError = 'That stage id already exists.';
      return;
    }
    if (isSystemStageId(stageSchema, slug)) {
      addStageError = 'That id is reserved for a system stage.';
      return;
    }
    const maxX = Math.max(0, ...stageDefinitions.map((d) => d.positionX ?? 0));
    const maxY = Math.max(0, ...stageDefinitions.map((d) => d.positionY ?? 0));
    const stepX = 220;
    const stepY = 120;
    const newDef: StageDef = {
      id: slug,
      label: newStageLabel.trim() || slug,
      automationRules: [],
      allowedNextStageIds: [],
      positionX: maxX + stepX,
      positionY: maxY
    };
    stageDefinitions = [...stageDefinitions, newDef];
    selectedStageId = slug;
    showAddStageDialog = false;
  }

  function applySlugRename() {
    if (!selectedDef) return;
    if (isSystemStageId(stageSchema, selectedDef.id)) {
      slugError = 'System stage ids cannot be renamed.';
      return;
    }
    const newSlug = slugEdit.trim().toLowerCase().replace(/\s+/g, '_');
    if (!newSlug) {
      slugError = 'Enter a stage id (slug).';
      return;
    }
    if (!/^[a-z0-9_]+$/.test(newSlug)) {
      slugError = 'Use only letters, numbers, and underscores.';
      return;
    }
    const oldId = selectedDef.id;
    if (newSlug === oldId) {
      slugError = '';
      return;
    }
    const existingIds = new Set(stageDefinitions.map((d) => d.id));
    if (existingIds.has(newSlug)) {
      slugError = 'That stage id already exists.';
      return;
    }
    slugError = '';
    stageRenames = [...stageRenames, { from: oldId, to: newSlug }];
    stageDefinitions = stageDefinitions.map((d) => {
      if (d.id !== oldId) {
        return {
          ...d,
          allowedNextStageIds: (d.allowedNextStageIds ?? []).map((id) => (id === oldId ? newSlug : id)),
          autoTransitionTargetStageId: d.autoTransitionTargetStageId === oldId ? newSlug : d.autoTransitionTargetStageId,
          autoDemoteTargetStageId: d.autoDemoteTargetStageId === oldId ? newSlug : d.autoDemoteTargetStageId,
          automationRules: Array.isArray(d.automationRules)
            ? d.automationRules.map((r) => ({
                ...r,
                targetStageId: r?.targetStageId === oldId ? newSlug : r?.targetStageId
              }))
            : []
        };
      }
      return { ...d, id: newSlug };
    });
    const rule = stageRoleRules[oldId];
    const nextRules = { ...stageRoleRules };
    delete nextRules[oldId];
    if (rule) nextRules[newSlug] = rule;
    stageRoleRules = nextRules;
    const roleAction = roleActions[oldId];
    const nextRoleActions = { ...roleActions };
    delete nextRoleActions[oldId];
    if (roleAction) nextRoleActions[newSlug] = roleAction;
    roleActions = nextRoleActions;
    const sm = stageManagedRoleIds[oldId];
    const nextSm = { ...stageManagedRoleIds };
    delete nextSm[oldId];
    if (sm?.length) nextSm[newSlug] = sm;
    stageManagedRoleIds = nextSm;
    selectedStageId = newSlug;
    slugEdit = newSlug;
  }

  function deleteStage() {
    if (!selectedStageId) return;
    const id = selectedStageId;
    if (isSystemStageId(stageSchema, id)) {
      deleteBlockedMessage = `Cannot delete system stage "${id}".`;
      return;
    }
    const count = stageCounts[id] ?? 0;
    if (count > 0) {
      deleteBlockedMessage = `Cannot delete stage "${id}": ${count} member${count === 1 ? '' : 's'} ${count === 1 ? 'is' : 'are'} in this stage. Move them to another stage first.`;
      return;
    }
    deleteBlockedMessage = null;
    stageDefinitions = stageDefinitions
      .filter((d) => d.id !== id)
      .map((d) => ({
        ...d,
        allowedNextStageIds: (d.allowedNextStageIds ?? []).filter((next) => next !== id),
        autoTransitionTargetStageId: d.autoTransitionTargetStageId === id ? null : d.autoTransitionTargetStageId,
        autoDemoteTargetStageId: d.autoDemoteTargetStageId === id ? null : d.autoDemoteTargetStageId,
        automationRules: Array.isArray(d.automationRules)
          ? d.automationRules.map((r) => ({
              ...r,
              targetStageId: r?.targetStageId === id ? null : r?.targetStageId
            }))
          : []
      }));
    const { [id]: _, ...rest } = stageRoleRules;
    stageRoleRules = rest;
    const { [id]: __, ...restRoleActions } = roleActions;
    roleActions = restRoleActions;
    const { [id]: ___, ...restManaged } = stageManagedRoleIds;
    stageManagedRoleIds = restManaged;
    selectedStageId = null;
  }

  async function save() {
    if (onSave) {
      saving = true;
      try {
        await onSave();
      } finally {
        saving = false;
      }
    }
  }

  function selectStageFromList(id: string) {
    selectedStageId = id;
    deleteBlockedMessage = null;
    detailTab = 'transitions';
  }

  function toggleManagedRoleForSelectedStage(roleId: string, on: boolean) {
    if (!selectedStageId) return;
    const sid = selectedStageId;
    const cur = stageManagedRoleIds[sid] ?? [];
    const set = new Set(cur);
    if (on) {
      set.add(roleId);
    } else {
      set.delete(roleId);
    }
    stageManagedRoleIds = { ...stageManagedRoleIds, [sid]: [...set] };
  }

  function stageDisplayLabel(stageId: string): string {
    const id = String(stageId ?? '').trim();
    const d = stageDefinitions.find((x) => x.id === id);
    const lab = String(d?.label ?? '').trim();
    return lab && lab.toLowerCase() !== id ? lab : id;
  }

  const selectedStageFlowWarnings = $derived.by(() => {
    if (!selectedDef) return [] as string[];
    const w: string[] = [];
    const id = selectedDef.id;
    if (id === INACTIVE_STAGE_ID || id === 'rejected') return w;
    const next = selectedDef.allowedNextStageIds ?? [];
    const meta = schemaEntryFor(stageSchema, id);
    if (next.length === 0 && meta?.category !== 'terminal') {
      w.push('No outgoing transitions—members may be stuck here unless staff bypass the graph.');
    }
    return w;
  });

  function selectedAutomationRules() {
    if (!selectedDef || !Array.isArray(selectedDef.automationRules)) return [];
    return selectedDef.automationRules;
  }

  function updateSelectedAutomationRules(next: Array<{
    id?: string | null;
    kind?: 'promote_after_days' | 'demote_on_gate_failure' | string | null;
    targetStageId?: string | null;
    afterDays?: number | null;
    enabled?: boolean | null;
  }>) {
    updateSelectedDef({ automationRules: next });
  }

  function addAutomationRule(kind: 'promote_after_days' | 'demote_on_gate_failure') {
    if (!selectedDef) return;
    const current = selectedAutomationRules();
    const next = [...current];
    const ruleId = `${selectedDef.id}-${kind}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    next.push({
      id: ruleId,
      kind,
      targetStageId: kind === 'promote_after_days' ? 'member' : 'inactive',
      afterDays: kind === 'promote_after_days' ? 14 : null,
      enabled: true
    });
    updateSelectedAutomationRules(next);
  }

  function patchAutomationRule(ruleId: string, patch: Record<string, unknown>) {
    const current = selectedAutomationRules();
    updateSelectedAutomationRules(
      current.map((r) => (String(r.id ?? '') === ruleId ? { ...r, ...patch } : r))
    );
  }

  function removeAutomationRule(ruleId: string) {
    const current = selectedAutomationRules();
    updateSelectedAutomationRules(current.filter((r) => String(r.id ?? '') !== ruleId));
  }

  function moveAutomationRule(ruleId: string, dir: -1 | 1) {
    const current = selectedAutomationRules();
    const idx = current.findIndex((r) => String(r.id ?? '') === ruleId);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= current.length) return;
    const next = [...current];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    updateSelectedAutomationRules(next);
  }
</script>

<div class="flex w-full min-h-0 flex-col gap-3">
  <div class="flex flex-col gap-2">
    <div class="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" onclick={openAddStageDialog}>
        <Plus class="h-4 w-4 mr-1" />
        Add custom stage
      </Button>
    </div>
    {#if deleteBlockedMessage}
      <p class="text-sm text-destructive">{deleteBlockedMessage}</p>
    {/if}
    {#if disabledStageSummaries.length > 0}
      <div class="rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-sm">
        <p class="font-medium text-amber-950 dark:text-amber-100">Disabled stages (hidden from graph)</p>
        <ul class="mt-1 list-inside list-disc text-xs text-muted-foreground">
          {#each disabledStageSummaries as d (d.id)}
            <li>
              {d.label || d.id}
              {#if (stageCounts[d.id] ?? 0) > 0}
                — {stageCounts[d.id]} member{stageCounts[d.id] === 1 ? '' : 's'}
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </div>
  <Dialog.Root bind:open={showAddStageDialog}>
    <Dialog.Content>
      <Dialog.Header>
        <Dialog.Title>Add stage</Dialog.Title>
        <Dialog.Description>Slug and display label.</Dialog.Description>
      </Dialog.Header>
      <div class="grid gap-4 py-4">
        <label class="grid gap-2 text-sm">
          <span class="font-medium">Stage id (slug)</span>
          <input
            type="text"
            class="h-9 rounded border border-input bg-background px-3 text-sm"
            placeholder="e.g. staff or stage_1"
            bind:value={newStageSlug}
            oninput={() => (addStageError = '')}
          />
        </label>
        <label class="grid gap-2 text-sm">
          <span class="font-medium">Label</span>
          <input
            type="text"
            class="h-9 rounded border border-input bg-background px-3 text-sm"
            placeholder="Display name"
            bind:value={newStageLabel}
          />
        </label>
        {#if addStageError}
          <p class="text-sm text-destructive">{addStageError}</p>
        {/if}
      </div>
      <Dialog.Footer>
        <Button variant="outline" onclick={() => (showAddStageDialog = false)}>Cancel</Button>
        <Button onclick={addStage}>Create stage</Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>

  <div
    class="grid min-h-[min(70vh,40rem)] flex-1 grid-cols-1 gap-4 xl:grid-cols-[minmax(11rem,14rem)_minmax(0,1fr)_minmax(18rem,32rem)] xl:items-stretch"
  >
    <!-- Stage list -->
    <aside
      class="flex max-h-56 flex-col gap-2 overflow-hidden rounded-lg border bg-card/60 p-3 xl:max-h-none"
    >
      <p class="text-xs font-medium text-muted-foreground">Stages</p>
      <input
        type="search"
        placeholder="Search…"
        class="h-8 rounded-md border border-input bg-background px-2 text-xs"
        bind:value={listSearch}
      />
      <div class="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
        {#each sidebarGroups as group (group.category)}
          <div>
            <p class="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{group.title}</p>
            <div class="flex flex-col gap-1">
              {#each group.stages as def (def.id)}
                {@const dis = stageDefinitions.find((x) => x.id === def.id)?.disabled === true}
                <button
                  type="button"
                  class="flex flex-wrap items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted/80 {selectedStageId === def.id ? 'border-primary bg-muted/50 ring-1 ring-primary/30' : 'border-transparent'}"
                  onclick={() => selectStageFromList(def.id)}
                >
                  <span class="truncate font-medium">{def.label || def.id}</span>
                  <span class="flex shrink-0 flex-wrap items-center justify-end gap-1">
                    {#if dis}
                      <Badge variant="outline" class="px-1 py-0 text-[10px] text-amber-800 dark:text-amber-200">Off</Badge>
                    {/if}
                    {#if isSystemStageId(stageSchema, def.id)}
                      <Badge variant="secondary" class="px-1 py-0 text-[10px]">System</Badge>
                    {:else}
                      <Badge variant="outline" class="px-1 py-0 text-[10px]">Custom</Badge>
                    {/if}
                  </span>
                </button>
              {/each}
            </div>
          </div>
        {/each}
        {#if sidebarGroups.length === 0}
          <p class="text-xs text-muted-foreground">No stages match.</p>
        {/if}
      </div>
    </aside>

    <!-- Graph -->
    <div class="relative min-h-[280px] overflow-hidden rounded-lg border border-border bg-background xl:min-h-[360px]">
      <SvelteFlow
        bind:nodes
        bind:edges
        {nodeTypes}
        colorMode={colorMode}
        deleteKey="Delete"
        onconnect={handleConnect}
        onnodeclick={handleNodeClick}
        onpaneclick={handlePaneClick}
        onnodedragstop={handleNodeDragStop}
        fitView
        class="lifecycle-graph h-full w-full min-h-[280px] xl:min-h-0"
        style="height: 100%; width: 100%; max-height: 100%;"
        nodesDraggable
        nodesConnectable
        elementsSelectable
      >
        <Background variant={BackgroundVariant.Dots} />
        <Controls />
        <MiniMap nodeColor={() => '#6B7280'} />
      </SvelteFlow>
    </div>

    <!-- Detail panel -->
    <aside class="flex min-h-0 flex-col overflow-hidden rounded-lg border bg-card xl:max-h-[min(70vh,40rem)]">
      {#if selectedDef}
        <div class="flex shrink-0 items-center justify-between gap-2 border-b p-3">
          <div class="min-w-0">
            <h3 class="truncate text-lg font-semibold">{selectedDef.label?.trim() ? selectedDef.label : selectedDef.id}</h3>
            <p class="mt-1 text-xs text-muted-foreground">
              Stage id <span class="font-mono text-foreground">{selectedDef.id}</span>
            </p>
          </div>
          <Button variant="ghost" size="icon" onclick={() => (selectedStageId = null)} aria-label="Close">
            <X class="h-4 w-4" />
          </Button>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto p-3">
          {#if selectedDef.disabled}
            <div class="mb-3 rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-amber-950 dark:text-amber-100">
              This stage is disabled: it stays out of the graph and cannot be selected as a transition target. Members
              already here can still move to other stages.
            </div>
          {/if}
          {#if selectedStageFlowWarnings.length > 0}
            <div class="mb-3 rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-amber-950 dark:text-amber-100">
              {#each selectedStageFlowWarnings as msg}
                <p>{msg}</p>
              {/each}
            </div>
          {/if}
          {#if deleteBlockedMessage}
            <p class="mb-2 text-sm text-destructive">{deleteBlockedMessage}</p>
          {/if}
          <Button
            type="button"
            variant="destructive"
            size="sm"
            class="mb-3 w-full"
            onclick={deleteStage}
            disabled={(stageCounts[selectedDef.id] ?? 0) > 0 || isSystemStageId(stageSchema, selectedDef.id)}
            title={isSystemStageId(stageSchema, selectedDef.id)
              ? 'System stages cannot be deleted'
              : (stageCounts[selectedDef.id] ?? 0) > 0
                ? `${stageCounts[selectedDef.id]} members in this stage`
                : ''}
          >
            <Trash2 class="h-4 w-4 mr-1" />
            Delete stage{(stageCounts[selectedDef.id] ?? 0) > 0 ? ` (${stageCounts[selectedDef.id]} members)` : ''}
          </Button>

          <Tabs.Root bind:value={detailTab} class="w-full">
            <Tabs.List class="mb-3 grid h-auto w-full grid-cols-2 gap-1 rounded-md bg-muted p-1 sm:grid-cols-4">
              <Tabs.Trigger value="transitions" class="text-xs sm:text-sm">Transitions</Tabs.Trigger>
              <Tabs.Trigger value="automation" class="text-xs sm:text-sm">Automation</Tabs.Trigger>
              <Tabs.Trigger value="roles" class="text-xs sm:text-sm">Discord roles</Tabs.Trigger>
              <Tabs.Trigger value="gates" class="text-xs sm:text-sm">Entry gates</Tabs.Trigger>
            </Tabs.List>

            <Tabs.Content value="transitions" class="space-y-3 outline-none">
              <p class="text-xs text-muted-foreground">
                Transitions define where members can move next. Use the graph or the chips below.
              </p>
              <div class="space-y-2 text-sm">
                <label for="lifecycle-stage-label" class="block font-medium">Display label</label>
                <input
                  id="lifecycle-stage-label"
                  class="h-9 w-full rounded border bg-background px-2"
                  value={selectedDef.label}
                  oninput={(e) => updateSelectedDef({ label: (e.target as HTMLInputElement).value })}
                />
              </div>
              <div class="space-y-2 text-sm">
                <div class="font-medium">Technical id (read-only)</div>
                {#if isSystemStageId(stageSchema, selectedDef.id)}
                  <p class="rounded-md border bg-muted/50 px-2 py-2 font-mono text-xs">{selectedDef.id}</p>
                {:else}
                  <div class="flex gap-2">
                    <input
                      id="lifecycle-stage-slug"
                      class="h-9 flex-1 rounded border border-input bg-background px-2 font-mono text-sm"
                      value={slugEdit}
                      oninput={(e) => {
                        slugEdit = (e.target as HTMLInputElement).value;
                        slugError = '';
                      }}
                      onkeydown={(e) => e.key === 'Enter' && applySlugRename()}
                    />
                    <Button type="button" variant="secondary" size="sm" onclick={applySlugRename}>Apply</Button>
                  </div>
                  {#if slugError}<p class="text-xs text-destructive">{slugError}</p>{/if}
                {/if}
              </div>

              {#if selectedDef.id === 'inactive'}
                <div class="space-y-3 rounded-md border border-dashed bg-muted/20 p-3">
                  <div class="font-medium text-sm">Restore targets</div>
                  <div class="flex flex-col gap-2">
                    {#each stageIds.filter((tid) => tid !== 'inactive') as tid}
                      <label class="flex cursor-pointer items-center gap-2">
                        <Switch
                          checked={selectedDef.allowedNextStageIds?.includes(tid) ?? false}
                          onCheckedChange={(on) => toggleInactiveRestoreTarget(tid, on)}
                        />
                        <span class="text-sm">{stageDisplayLabel(tid)} <span class="font-mono text-xs text-muted-foreground">({tid})</span></span>
                      </label>
                    {/each}
                  </div>
                </div>
                {#if managedPool.length > 0}
                  <p class="text-xs text-muted-foreground">
                    This stage is not on the graph. Managed pool roles for inactive:
                    <button
                      type="button"
                      class="font-medium text-foreground underline decoration-dotted underline-offset-2 hover:no-underline"
                      onclick={() => (detailTab = 'roles')}>Discord roles tab</button>. Activity Monitor’s inactive role is kept automatically when it’s in the pool.
                  </p>
                {/if}
              {:else}
                <div class="space-y-3 rounded-md border border-dashed bg-muted/20 p-3">
                  {#if showAmDemotionToggleForStage(selectedDef.id)}
                    <div class="font-medium text-sm">Inactivity → inactive</div>
                    <label class="flex items-center gap-2">
                      <Switch
                        checked={amDemotionSwitchChecked(selectedDef)}
                        onCheckedChange={(on) => setAmDemotionSwitch(on)}
                      />
                      <span class="text-sm">Demote when cutoff is met</span>
                    </label>
                  {:else}
                    <div class="font-medium text-sm">Activity monitor</div>
                    <p class="text-xs text-muted-foreground">Override day threshold below, or leave default.</p>
                  {/if}
                  <div class="space-y-1 pt-1">
                    <label for="am-cutoff-override" class="text-xs font-medium text-muted-foreground"
                      >Inactivity days override</label
                    >
                    <p class="text-xs text-muted-foreground">Empty = server “Inactive after”.</p>
                    <input
                      id="am-cutoff-override"
                      type="number"
                      min="1"
                      max="9999"
                      placeholder="Default"
                      class="h-9 w-full max-w-[10rem] rounded border bg-background px-2 text-sm"
                      value={selectedDef.activityMonitorInactiveCutoffDays ?? ''}
                      oninput={(e) => {
                        const raw = (e.target as HTMLInputElement).value.trim();
                        if (raw === '') updateSelectedDef({ activityMonitorInactiveCutoffDays: null });
                        else {
                          const n = parseInt(raw, 10);
                          if (!Number.isNaN(n) && n >= 1) updateSelectedDef({ activityMonitorInactiveCutoffDays: n });
                        }
                      }}
                    />
                  </div>
                </div>
              {/if}

              {#if selectedDef.id !== 'inactive'}
                <div class="space-y-2 text-sm">
                  <div class="font-medium">Next stages</div>
                  <div class="flex flex-wrap gap-1">
                    {#each nextStagePickerIds as sid}
                      <button
                        type="button"
                        class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors {selectedDef.allowedNextStageIds?.includes(sid) ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}"
                        onclick={() => toggleAllowedNext(sid)}
                      >
                        → {stageDisplayLabel(sid)}
                      </button>
                    {/each}
                  </div>
                </div>
              {/if}
            </Tabs.Content>

            <Tabs.Content value="automation" class="space-y-4 outline-none">
              <p class="text-xs text-muted-foreground">
                Automation runs on a schedule: promote or demote members who meet day thresholds.
              </p>
              {#if selectedDef.id === 'inactive'}
                <p class="text-sm text-muted-foreground">Auto-promote / auto-demote do not apply to the inactive sink.</p>
              {:else}
              <div class="space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="font-medium text-sm">Automation rules (ordered)</div>
                  <div class="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onclick={() => addAutomationRule('promote_after_days')}>
                      + Promote rule
                    </Button>
                    <Button type="button" variant="outline" size="sm" onclick={() => addAutomationRule('demote_on_gate_failure')}>
                      + Demote rule
                    </Button>
                  </div>
                </div>
                <p class="text-xs text-muted-foreground">
                  Top to bottom priority. First matching enabled rule is attempted per member on each scheduled pass.
                </p>
                {#if selectedAutomationRules().length === 0}
                  <p class="text-xs text-muted-foreground">No automation rules on this stage.</p>
                {:else}
                  <div class="space-y-2">
                    {#each selectedAutomationRules() as rule, idx (String(rule.id ?? `${rule.kind}-${idx}`))}
                      {@const rid = String(rule.id ?? `${rule.kind}-${idx}`)}
                      <div class="rounded-md border p-2 space-y-2">
                        <div class="flex items-center justify-between gap-2">
                          <div class="text-xs font-medium text-muted-foreground">Rule {idx + 1}</div>
                          <div class="flex items-center gap-1">
                            <Button type="button" variant="ghost" size="sm" onclick={() => moveAutomationRule(rid, -1)} disabled={idx === 0}>↑</Button>
                            <Button type="button" variant="ghost" size="sm" onclick={() => moveAutomationRule(rid, 1)} disabled={idx === selectedAutomationRules().length - 1}>↓</Button>
                            <Button type="button" variant="ghost" size="sm" onclick={() => removeAutomationRule(rid)}>Remove</Button>
                          </div>
                        </div>
                        <label class="flex items-center gap-2">
                          <Switch
                            checked={rule.enabled ?? true}
                            onCheckedChange={(on) => patchAutomationRule(rid, { enabled: on })}
                          />
                          <span class="text-sm">Enabled</span>
                        </label>
                        <div class="grid gap-2 sm:grid-cols-3">
                          <label class="space-y-1">
                            <span class="text-xs text-muted-foreground">Type</span>
                            <select
                              class="h-8 w-full rounded border bg-background px-2 text-sm"
                              value={rule.kind ?? 'promote_after_days'}
                              onchange={(e) => {
                                const kind = (e.target as HTMLSelectElement).value as 'promote_after_days' | 'demote_on_gate_failure';
                                patchAutomationRule(rid, {
                                  kind,
                                  afterDays: kind === 'promote_after_days' ? (rule.afterDays ?? 14) : null,
                                  targetStageId: kind === 'promote_after_days' ? (rule.targetStageId ?? 'member') : (rule.targetStageId ?? 'inactive')
                                });
                              }}
                            >
                              <option value="promote_after_days">Promote after days</option>
                              <option value="demote_on_gate_failure">Demote on gate failure</option>
                            </select>
                          </label>
                          {#if rule.kind === 'promote_after_days'}
                            <label class="space-y-1">
                              <span class="text-xs text-muted-foreground">After days</span>
                              <input
                                type="number"
                                min="1"
                                class="h-8 w-full rounded border bg-background px-2 text-sm"
                                value={rule.afterDays ?? 14}
                                oninput={(e) => patchAutomationRule(rid, { afterDays: Number((e.target as HTMLInputElement).value) || 14 })}
                              />
                            </label>
                          {/if}
                          <label class="space-y-1 {rule.kind === 'demote_on_gate_failure' ? 'sm:col-span-2' : ''}">
                            <span class="text-xs text-muted-foreground">Target stage</span>
                            <select
                              class="h-8 w-full rounded border bg-background px-2 text-sm"
                              value={rule.targetStageId ?? 'member'}
                              onchange={(e) => patchAutomationRule(rid, { targetStageId: (e.target as HTMLSelectElement).value })}
                            >
                              {#each stageIds.filter((id) => id !== selectedDef.id) as sid}
                                <option value={sid}>{sid}</option>
                              {/each}
                            </select>
                          </label>
                        </div>
                        {#if rule.kind === 'demote_on_gate_failure'}
                          <p class="text-xs text-muted-foreground">Runs when member no longer meets this stage's gates.</p>
                        {/if}
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>
              {/if}
            </Tabs.Content>

            <Tabs.Content value="roles" class="space-y-3 outline-none">
              <p class="text-xs text-muted-foreground">
                Discord roles Lifecycle may add or remove when someone is in this stage (from your managed pool only).
              </p>
              {#if managedPool.length > 0}
                <p class="text-xs text-muted-foreground">
                  {#if selectedDef.id === 'inactive'}
                    Inactive is off the graph. Checked pool roles are kept for members in this stage (Activity Monitor inactive role is always included when it’s in the pool).
                  {:else}
                    Pool from core. On transition, members get exactly the checked pool roles (others in the pool are removed), if entry gates pass.
                  {/if}
                </p>
                <div class="flex flex-col gap-2">
                  {#each managedPool as rid (rid)}
                    {@const label = roleMultiSelectOptions.find((o) => o.object_id === rid)?.object_name ?? rid}
                    <label class="flex cursor-pointer items-center gap-2">
                      <Switch
                        checked={stageManagedRoleIds[selectedDef.id]?.includes(rid) ?? false}
                        onCheckedChange={(on) => toggleManagedRoleForSelectedStage(rid, on)}
                      />
                      <span class="text-sm">{label}</span>
                    </label>
                  {/each}
                </div>
              {:else}
                <p class="text-sm text-muted-foreground">
                  Discord roles here are <span class="font-medium text-foreground">set semantics</span> from the pool only. Add one or more roles under
                  <span class="font-medium text-foreground">Activity &amp; roles → Managed stage roles</span> on this config page, save core settings if needed, then
                  return to each stage’s <span class="font-medium text-foreground">Discord roles</span> tab and check which roles apply for that stage.
                </p>
              {/if}
            </Tabs.Content>

            <Tabs.Content value="gates" class="space-y-3 outline-none">
              <p class="text-xs text-muted-foreground">
                Entry gates block automatic entry until requirements are met (days in guild, tickets, etc.).
              </p>
              <label class="flex flex-wrap items-center gap-2">
                <span class="text-muted-foreground text-xs w-36 shrink-0">Min account age</span>
                <input
                  type="number"
                  min="0"
                  class="h-8 w-20 rounded border border-input bg-background px-2 text-sm"
                  value={selectedRule.minAccountAgeDays ?? ''}
                  oninput={(e) => {
                    const v = (e.target as HTMLInputElement).value;
                    updateSelectedRule({ minAccountAgeDays: v === '' ? null : Number(v) });
                  }}
                />
                <span class="text-muted-foreground text-xs">days</span>
              </label>
              <label class="flex flex-wrap items-center gap-2">
                <span class="text-muted-foreground text-xs w-36 shrink-0">Min days in server</span>
                <input
                  type="number"
                  min="0"
                  class="h-8 w-20 rounded border border-input bg-background px-2 text-sm"
                  value={selectedRule.minDaysInGuild ?? ''}
                  oninput={(e) => {
                    const v = (e.target as HTMLInputElement).value;
                    updateSelectedRule({ minDaysInGuild: v === '' ? null : Number(v) });
                  }}
                />
              </label>
              {#if analyticsEnabled}
                <label class="flex flex-wrap items-center gap-2">
                  <span class="text-muted-foreground text-xs w-28 shrink-0">Min engagement</span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    class="h-8 w-20 rounded border border-input bg-background px-2 text-sm"
                    value={selectedRule.minEngagementScore ?? ''}
                    oninput={(e) => {
                      const v = (e.target as HTMLInputElement).value;
                      updateSelectedRule({ minEngagementScore: v === '' ? null : Number(v) });
                    }}
                  />
                </label>
              {/if}
              {#if rostersEnabled}
                <label class="flex flex-wrap items-center gap-2">
                  <span class="text-muted-foreground text-xs w-28 shrink-0">Min roster</span>
                  <input
                    type="number"
                    min="0"
                    class="h-8 w-20 rounded border border-input bg-background px-2 text-sm"
                    value={selectedRule.minRosterAttendances ?? ''}
                    oninput={(e) => {
                      const v = (e.target as HTMLInputElement).value;
                      updateSelectedRule({ minRosterAttendances: v === '' ? null : Number(v) });
                    }}
                  />
                </label>
              {/if}
              {#if showRequireMainOrg}
                <label class="flex items-center gap-2">
                  <Switch
                    checked={selectedRule.requireMainOrg ?? false}
                    onCheckedChange={(c) => updateSelectedRule({ requireMainOrg: c })}
                  />
                  <span class="text-sm text-muted-foreground">Require main org</span>
                </label>
              {/if}
              {#if ticketsEnabled && applicationTicketsEnabled}
                <label class="flex items-center gap-2">
                  <Switch
                    checked={selectedRule.requireApplicationTicketApproved ?? false}
                    onCheckedChange={(c) => updateSelectedRule({ requireApplicationTicketApproved: c })}
                  />
                  <span class="text-sm text-muted-foreground">Require approved application ticket</span>
                </label>
              {/if}
              {#if ticketsEnabled && (ticketCategoryOptions.length > 0 || staffGateTicketCategoryOptions.length > 0)}
                <div class="space-y-1">
                  <span class="text-muted-foreground text-xs">Staff approval ticket category</span>
                  <p class="text-xs text-muted-foreground">
                    {#if useApplicationFlowStaffRouting}
                      Filled from application tracks on save; override with a general category if needed.
                    {:else}
                      Set under Config (applications) or pick a general category here.
                    {/if}
                  </p>
                  <select
                    class="h-9 w-full rounded border border-input bg-background px-2 text-sm"
                    value={selectedRule.requireStaffApprovalTicketCategoryId ?? ''}
                    onchange={(e) => {
                      const v = (e.target as HTMLSelectElement).value;
                      updateSelectedRule({ requireStaffApprovalTicketCategoryId: v || null });
                    }}
                  >
                    <option value="">None</option>
                    {#each staffGateTicketCategoryOptions as cat (cat.id)}
                      <option value={cat.id}>{cat.label || cat.id}</option>
                    {/each}
                  </select>
                </div>
              {/if}
            </Tabs.Content>
          </Tabs.Root>

          {#if onSave && showInlineSaveButton}
            <Button class="mt-4 w-full" onclick={save} disabled={saving}>{saving ? 'Saving...' : 'Save graph'}</Button>
          {/if}
        </div>
      {:else}
        <div class="flex flex-1 flex-col justify-center p-4 text-center">
          <p class="text-sm text-muted-foreground">Pick a stage from the list or the graph.</p>
          <Button type="button" variant="outline" size="sm" class="mt-4" onclick={openAddStageDialog}>
            <Plus class="h-4 w-4 mr-1" />
            Add custom stage
          </Button>
        </div>
      {/if}
    </aside>
  </div>
</div>

<style>
  /* Align with workflow editor: container and SvelteFlow fill (root has both .lifecycle-graph and .svelte-flow) */
  :global(.lifecycle-graph.svelte-flow) {
    height: 100% !important;
    width: 100% !important;
    max-height: 100% !important;
    position: relative !important;
  }

  /* FIX: Edge wrapper SVGs (SvelteFlow bug with Svelte 5) - same as workflow editor */
  :global(.lifecycle-graph .svelte-flow__edge-wrapper) {
    width: 100% !important;
    height: 100% !important;
    overflow: visible !important;
    position: absolute !important;
    top: 0 !important;
    left: 0 !important;
    pointer-events: none !important;
  }

  :global(.lifecycle-graph .svelte-flow__edges) {
    overflow: visible !important;
    width: 100% !important;
    height: 100% !important;
  }

  :global(.lifecycle-stage-node) {
    cursor: pointer;
  }

  /* Match WorkflowEditor.svelte: edges + delete hint; scoped so other xyflow instances are unaffected */
  :global(.lifecycle-graph .svelte-flow__edge-path) {
    stroke: #b1b1b7 !important;
    stroke-width: 1px !important;
    fill: none !important;
    cursor: pointer !important;
  }
  :global(.lifecycle-graph .svelte-flow__edge:hover .svelte-flow__edge-path) {
    stroke: #555 !important;
    stroke-width: 2px !important;
  }
  :global(.lifecycle-graph .svelte-flow__edge.selected .svelte-flow__edge-path) {
    stroke: #3b82f6 !important;
    stroke-width: 2px !important;
  }
  :global(.lifecycle-graph .svelte-flow__edge.selected::after) {
    content: 'Press Delete to remove';
    position: absolute;
    background: rgba(0, 0, 0, 0.8);
    color: white;
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 12px;
    pointer-events: none;
    z-index: 1000;
  }
</style>
