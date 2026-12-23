<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/stores';
  import { get } from 'svelte/store';
  import { Page, PageToolbar, PageBody, PageSplit, PageState, Callout } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Popover, PopoverContent, PopoverTrigger } from '$lib/components/ui/popover';
  import { ScrollArea } from '$lib/components/ui/scroll-area';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Textarea } from '$lib/components/ui/textarea';
  import {
    Activity,
    ChevronDown,
    ChevronUp,
    Loader2,
    PauseCircle,
    PlayCircle,
    Search,
    ShieldAlert,
    ShieldCheck,
    Ticket as TicketIcon,
    Trash2,
    UserCheck
  } from 'lucide-svelte';
  import type { PageData } from './$types';

  type SortColumn = 'member' | 'stage' | 'blockers' | 'linkedTicket' | 'lastActive' | 'risk';
  type SortDir = 'asc' | 'desc';

  let { data }: { data: PageData } = $props();

  let lifecyclePayload = $state<any | null>(data?.lifecycle ?? null);
  let loading = $state(data?.lifecycle == null);
  function openErrorDialog(title: string, message: string, opts?: { showRetry?: boolean }) {
    toast.error(title, {
      description: message,
      action: opts?.showRetry ? { label: 'Try again', onClick: () => void loadLifecycle() } : undefined
    });
  }

  let searchQuery = $state('');
  let selectedStageIds = $state<Set<string>>(new Set());
  let selectedRiskIds = $state<Set<string>>(new Set(['healthy', 'warning', 'inactive', 'unknown']));
  let stageFiltersInitialized = $state(false);
  let prevFilterServerId = $state<string | null>(null);
  let selectedUserId = $state<string | null>(null);
  let selectedUserIds = $state<Set<string>>(new Set());
  let actingKey = $state<string | null>(null);
  let bulkActionKey = $state<string | null>(null);
  let stageDialogOpen = $state(false);
  let stageDialogTarget = $state('member');
  let stageDialogBypassGates = $state(false);
  let stageDialogRecordReview = $state(false);
  let stageDialogAdjustTracks = $state(false);
  let stageDialogTrackIds = $state<Set<string>>(new Set());
  let sortBy = $state<SortColumn>('member');
  let sortDir = $state<SortDir>('asc');

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const members = $derived(Array.isArray(lifecyclePayload?.members) ? lifecyclePayload.members : []);
  const selectedMember = $derived(members.find((member: any) => member.userId === selectedUserId) ?? null);

  let notesMemberDetail = $state<any | null>(null);
  let notesLoading = $state(false);
  let notesFetchSeq = 0;
  let lifecycleNotesGeneration = $state(0);
  let staffNoteDraft = $state('');
  let staffNoteBusy = $state(false);

  const staffNotesSorted = $derived.by(() => {
    const raw = notesMemberDetail?.staffNotes;
    if (!Array.isArray(raw)) return [];
    return [...raw].sort((a: any, b: any) => Number(b?.createdAt ?? 0) - Number(a?.createdAt ?? 0));
  });

  const notesInSync = $derived(
    Boolean(
      selectedMember &&
        notesMemberDetail &&
        String(notesMemberDetail.userId ?? '') === String(selectedMember.userId ?? '')
    )
  );

  async function loadMemberNotesDetail(userId: string | null) {
    if (!serverId || !userId) {
      notesMemberDetail = null;
      notesLoading = false;
      return;
    }
    if (notesMemberDetail?.userId && String(notesMemberDetail.userId) !== String(userId)) {
      notesMemberDetail = null;
    }
    const seq = ++notesFetchSeq;
    notesLoading = true;
    try {
      const response = await fetch(
        `/api/lifecycle?path=${encodeURIComponent(`/guilds/${serverId}/lifecycle/${userId}`)}`
      );
      const payload = await response.json().catch(() => ({}));
      if (seq !== notesFetchSeq) return;
      if (!response.ok) {
        notesMemberDetail = null;
        return;
      }
      notesMemberDetail = (payload as any)?.member ?? payload;
    } finally {
      if (seq === notesFetchSeq) notesLoading = false;
    }
  }

  async function submitStaffNote() {
    const text = staffNoteDraft.trim();
    if (!text || !serverId || !selectedMember?.userId) return;
    staffNoteBusy = true;
    try {
      const uid = selectedMember.userId;
      const res = await fetch('/api/lifecycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: `/guilds/${serverId}/lifecycle/${uid}/notes`,
          body: text
        })
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error?.message || payload?.message || 'Could not save note');
      }
      staffNoteDraft = '';
      await loadMemberNotesDetail(uid);
    } catch (err) {
      openErrorDialog('Note not saved', err instanceof Error ? err.message : 'Failed to save note');
    } finally {
      staffNoteBusy = false;
    }
  }

  async function removeStaffNote(noteId: string) {
    if (!serverId || !selectedMember?.userId || !noteId) return;
    staffNoteBusy = true;
    try {
      const uid = selectedMember.userId;
      const path = `/guilds/${serverId}/lifecycle/${uid}/notes/${noteId}`;
      const res = await fetch(`/api/lifecycle?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error?.message || payload?.message || 'Could not delete note');
      }
      await loadMemberNotesDetail(uid);
    } catch (err) {
      openErrorDialog('Note not deleted', err instanceof Error ? err.message : 'Failed to delete note');
    } finally {
      staffNoteBusy = false;
    }
  }
  const selectedCount = $derived(selectedUserIds.size);

  const stageOrder = ['new', 'pending_review', 'probation', 'member', 'inactive', 'rejected', 'alumni'];

  const stageDialogOptions = $derived.by(() => {
    const defs = lifecyclePayload?.config?.stageDefinitions;
    if (Array.isArray(defs) && defs.length > 0) {
      return defs.map((d: any) => ({
        value: String(d.id ?? '').trim().toLowerCase(),
        label: String(d.label ?? d.id ?? '')
      })).filter((o: { value: string }) => o.value);
    }
    return stageOrder.map((id) => ({
      value: id,
      label: id
        .split('_')
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(' ')
    }));
  });

  const riskFilterOptions = [
    { value: 'healthy', label: 'Healthy' },
    { value: 'warning', label: 'Warning' },
    { value: 'inactive', label: 'Inactive (activity)' },
    { value: 'unknown', label: 'Unknown' }
  ] as const;

  $effect(() => {
    if (!serverId) return;
    if (prevFilterServerId !== serverId) {
      prevFilterServerId = serverId;
      stageFiltersInitialized = false;
      selectedStageIds = new Set();
      selectedRiskIds = new Set(['healthy', 'warning', 'inactive', 'unknown']);
    }
  });

  $effect(() => {
    const opts = stageDialogOptions;
    if (stageFiltersInitialized || opts.length === 0) return;
    selectedStageIds = new Set(opts.map((o: { value: string }) => o.value));
    stageFiltersInitialized = true;
  });

  function linkedTicketsOf(member: any): any[] {
    if (Array.isArray(member?.linkedTickets) && member.linkedTickets.length > 0) {
      return member.linkedTickets;
    }
    return member?.linkedTicket ? [member.linkedTicket] : [];
  }

  function hasLinkedTickets(member: any): boolean {
    return linkedTicketsOf(member).length > 0;
  }

  function memberSearchHaystack(member: any): string {
    const ticketBits = linkedTicketsOf(member).flatMap((t: any) => [
      String(t?.number ?? ''),
      String(t?.snowflakeID ?? '')
    ]);
    return [member.user_name, member.global_name, member.userId, ...ticketBits]
      .map((x) => String(x ?? '').toLowerCase())
      .join(' ');
  }

  function toggleStageFilter(stageId: string) {
    const next = new Set(selectedStageIds);
    if (next.has(stageId)) next.delete(stageId);
    else next.add(stageId);
    selectedStageIds = next;
  }

  function toggleRiskFilter(risk: string) {
    const next = new Set(selectedRiskIds);
    if (next.has(risk)) next.delete(risk);
    else next.add(risk);
    selectedRiskIds = next;
  }

  function selectAllStages() {
    selectedStageIds = new Set(stageDialogOptions.map((o: { value: string }) => o.value));
  }

  function deselectAllStages() {
    selectedStageIds = new Set();
  }

  function selectAllRisks() {
    selectedRiskIds = new Set(riskFilterOptions.map((o) => o.value));
  }

  function clearLifecycleFilters() {
    selectAllStages();
    selectAllRisks();
  }

  const hasActiveLifecycleFilters = $derived(
    selectedStageIds.size < stageDialogOptions.length || selectedRiskIds.size < riskFilterOptions.length
  );

  function effectiveAutoCloseOnApprove(member: any, cfg: any): boolean {
    const appIds = new Set(
      (Array.isArray(cfg?.applicationCategoryIds) ? cfg.applicationCategoryIds : []).map((x: string) => String(x).trim()).filter(Boolean)
    );
    const tickets = linkedTicketsOf(member);
    const catId =
      tickets
        .map((t: any) => String(t?.categoryId ?? '').trim())
        .find((id: string) => id && appIds.has(id)) ??
      (tickets[0]?.categoryId ? String(tickets[0].categoryId).trim() : '');
    const pol = catId ? (cfg?.applicationFlowPolicyByCategoryId ?? {})[catId] : undefined;
    if (pol && typeof pol.autoCloseOnApprove === 'boolean') return pol.autoCloseOnApprove;
    return Boolean(cfg?.autoCloseOnApprove ?? true);
  }

  function effectiveAutoCloseOnReject(member: any, cfg: any): boolean {
    const appIds = new Set(
      (Array.isArray(cfg?.applicationCategoryIds) ? cfg.applicationCategoryIds : []).map((x: string) => String(x).trim()).filter(Boolean)
    );
    const tickets = linkedTicketsOf(member);
    const catId =
      tickets
        .map((t: any) => String(t?.categoryId ?? '').trim())
        .find((id: string) => id && appIds.has(id)) ??
      (tickets[0]?.categoryId ? String(tickets[0].categoryId).trim() : '');
    const pol = catId ? (cfg?.applicationFlowPolicyByCategoryId ?? {})[catId] : undefined;
    if (pol && typeof pol.autoCloseOnReject === 'boolean') return pol.autoCloseOnReject;
    return Boolean(cfg?.autoCloseOnReject ?? true);
  }

  function openStageDialog() {
    if (!selectedMember) return;
    stageDialogTarget = String(selectedMember.stage ?? 'member');
    stageDialogBypassGates = false;
    stageDialogRecordReview = false;
    stageDialogAdjustTracks = false;
    const tracks = Array.isArray(selectedMember.approvedTrackStageIds) ? selectedMember.approvedTrackStageIds : [];
    stageDialogTrackIds = new Set(tracks.map((s: string) => String(s).trim().toLowerCase()).filter(Boolean));
    stageDialogOpen = true;
  }

  async function submitStageDialog() {
    if (!serverId || !selectedMember) return;
    actingKey = `${selectedMember.userId}:transition`;
    try {
      const body: Record<string, unknown> = {
        action: 'transition',
        targetStageId: stageDialogTarget,
        bypassGates: stageDialogBypassGates,
        recordReview: stageDialogRecordReview,
        closeLinkedTicket: false
      };
      if (stageDialogAdjustTracks) {
        body.approvedTrackStageIds = [...stageDialogTrackIds];
      }
      await postLifecycle(`/guilds/${serverId}/lifecycle/${selectedMember.userId}/stage`, body);
      stageDialogOpen = false;
      await loadLifecycle(selectedMember.userId);
    } catch (err) {
      openErrorDialog(
        'Stage change failed',
        err instanceof Error ? err.message : 'Stage change failed'
      );
    } finally {
      actingKey = null;
    }
  }

  function toggleSelection(userId: string) {
    const next = new Set(selectedUserIds);
    if (next.has(userId)) next.delete(userId);
    else next.add(userId);
    selectedUserIds = next;
  }

  function toggleSelectAll() {
    if (selectedUserIds.size === filteredMembers.length) {
      selectedUserIds = new Set();
    } else {
      selectedUserIds = new Set(filteredMembers.map((m: any) => m.userId));
    }
  }

  async function loadLifecycle(preferredUserId: string | null = selectedUserId) {
    if (!serverId) return;
    loading = true;
    try {
      const response = await fetch(`/api/lifecycle?path=${encodeURIComponent(`/guilds/${serverId}/lifecycle`)}`);
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error?.message || payload?.message || payload?.error || 'Failed to load lifecycle');
      }
      lifecyclePayload = payload;
      const urlMember = get(page).url.searchParams.get('member')?.trim() ?? null;
      const pick =
        urlMember && payload?.members?.some((member: any) => member.userId === urlMember)
          ? urlMember
          : preferredUserId && payload?.members?.some((member: any) => member.userId === preferredUserId)
            ? preferredUserId
            : payload?.members?.[0]?.userId ?? null;
      selectedUserId = pick;
      lifecycleNotesGeneration++;
    } catch (err) {
      openErrorDialog(
        "Couldn't load lifecycle",
        err instanceof Error ? err.message : 'Failed to load lifecycle',
        { showRetry: true }
      );
    } finally {
      loading = false;
    }
  }

  async function postLifecycle(path: string, body: Record<string, unknown>) {
    const response = await fetch('/api/lifecycle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, ...body })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.error?.message || payload?.message || payload?.error || 'Lifecycle request failed');
    }
    return payload;
  }

  async function runStageAction(member: any, action: string, extras: Record<string, unknown> = {}) {
    if (!serverId || !member?.userId) return;
    actingKey = `${member.userId}:${action}`;
    try {
      await postLifecycle(`/guilds/${serverId}/lifecycle/${member.userId}/stage`, {
        action,
        ...extras
      });
      await loadLifecycle(member.userId);
    } catch (err) {
      openErrorDialog('Action failed', err instanceof Error ? err.message : 'Lifecycle action failed');
    } finally {
      actingKey = null;
    }
  }

  async function togglePause(member: any, enabled: boolean) {
    if (!serverId || !member?.userId) return;
    const action = enabled ? 'pause' : 'resume';
    actingKey = `${member.userId}:${action}`;
    try {
      await postLifecycle(`/guilds/${serverId}/lifecycle/${member.userId}/pause`, { enabled });
      await loadLifecycle(member.userId);
    } catch (err) {
      openErrorDialog(
        'Could not update pause',
        err instanceof Error ? err.message : 'Failed to update lifecycle pause state'
      );
    } finally {
      actingKey = null;
    }
  }

  async function toggleProtect(member: any, enabled: boolean) {
    if (!serverId || !member?.userId) return;
    const action = enabled ? 'protect' : 'unprotect';
    actingKey = `${member.userId}:${action}`;
    try {
      await postLifecycle(`/guilds/${serverId}/lifecycle/${member.userId}/protect`, { enabled });
      await loadLifecycle(member.userId);
    } catch (err) {
      openErrorDialog(
        'Could not update protection',
        err instanceof Error ? err.message : 'Failed to update lifecycle protection'
      );
    } finally {
      actingKey = null;
    }
  }

  async function markMemberActive(member: any) {
    if (!serverId || !member?.userId) return;
    actingKey = `${member.userId}:mark-active`;
    try {
      await postLifecycle(`/guilds/${serverId}/lifecycle/${member.userId}/mark-active`, {});
      await loadLifecycle(member.userId);
    } catch (err) {
      openErrorDialog(
        'Could not mark active',
        err instanceof Error ? err.message : 'Failed to record activity'
      );
    } finally {
      actingKey = null;
    }
  }

  function defaultDiscordEmbedAvatarUrl(userId: string): string {
    try {
      const i = Number((BigInt(userId) >> 22n) % 6n);
      return `https://cdn.discordapp.com/embed/avatars/${i}.png`;
    } catch {
      return 'https://cdn.discordapp.com/embed/avatars/0.png';
    }
  }

  function formatStage(stage: string | null | undefined): string {
    return String(stage ?? 'unknown')
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  function formatBlocker(blocker: string): string {
    return blocker === 'awaiting_staff_review'
      ? 'Awaiting staff review'
      : blocker === 'inactive_cutoff'
        ? 'Inactive cutoff'
        : formatStage(blocker);
  }

  function formatRelative(value: number | string | null | undefined): string {
    if (!value) return 'Unknown';
    const normalizedValue =
      typeof value === 'string'
        ? value.replace(/\[[^\]]+\]$/, '')
        : value;
    const timestamp = typeof normalizedValue === 'string' ? Date.parse(normalizedValue) : Number(normalizedValue);
    if (!Number.isFinite(timestamp) || timestamp <= 0) return 'Unknown';
    const diffMs = Math.max(0, Date.now() - timestamp);
    const minutes = Math.floor(diffMs / 60_000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }

  type ToneVariant = 'success' | 'info' | 'warning' | 'danger' | 'muted';

  const STAGE_BADGE: Record<string, ToneVariant> = {
    new: 'info',
    pending_review: 'warning',
    probation: 'warning',
    member: 'success',
    inactive: 'danger',
    rejected: 'danger',
    alumni: 'muted'
  };

  const RISK_BADGE: Record<string, ToneVariant> = {
    healthy: 'muted',
    warning: 'warning',
    inactive: 'danger'
  };

  const SORT_COLUMNS: { key: SortColumn; label: string }[] = [
    { key: 'member', label: 'Member' },
    { key: 'stage', label: 'Stage' },
    { key: 'blockers', label: 'Blockers' },
    { key: 'linkedTicket', label: 'Open tickets' },
    { key: 'lastActive', label: 'Last Active' },
    { key: 'risk', label: 'Risk' }
  ];

  function badgeVariant(stage: string | null | undefined): ToneVariant {
    return STAGE_BADGE[String(stage ?? '')] ?? 'muted';
  }

  function riskBadgeVariant(risk: string | null | undefined): ToneVariant {
    return RISK_BADGE[String(risk ?? '')] ?? 'muted';
  }

  function formatLastActive(member: any): string {
    if (member?.lastActiveDisplayAt) {
      return formatRelative(member.lastActiveDisplayAt);
    }
    const rawLastEvent = String(member?.activity?.lastEvent ?? '');
    const rawLastActive = member?.activity?.lastActive ?? null;
    if (rawLastEvent && rawLastEvent !== 'ActivityProfileCreation' && rawLastActive) {
      return formatRelative(rawLastActive);
    }
    return 'Unknown';
  }

  function formatHistoryTitle(entry: any): string {
    if (entry?.action === 'bootstrap' || !entry?.fromStage) {
      return `Bootstrapped as ${formatStage(entry?.toStage)}`;
    }
    return `${formatStage(entry?.fromStage)} -> ${formatStage(entry?.toStage)}`;
  }

  function formatHistoryAction(entry: any): string {
    if (entry?.action === 'bootstrap') {
      return 'Bootstrap';
    }
    return formatStage(entry?.action);
  }

  /** Primary sentence for operators; keep technical `reason` in diagnostics when needed. */
  function formatHistoryNarrative(entry: any): string {
    if (entry?.action === 'bootstrap' || !entry?.fromStage) {
      return `Member started in ${formatStage(entry?.toStage)}.`;
    }
    return `Moved from ${formatStage(entry?.fromStage)} to ${formatStage(entry?.toStage)}.`;
  }

  function actionHelperLabel(action: string): string {
    switch (action) {
      case 'transition':
        return 'Move this member to another stage when the graph or gates allow, or use bypass for an override.';
      case 'pause':
        return 'Pause stops automatic inactivity handling for this member until you resume.';
      case 'resume':
        return 'Resume allows automation to run again for this member.';
      case 'protect':
        return 'Protection skips inactivity enforcement while keeping other staff actions available.';
      case 'unprotect':
        return 'Removes inactivity protection so normal rules apply again.';
      case 'mark-active':
        return 'Sets last activity to now, records a staff activity event, and runs the same Activity Monitor re-add / lifecycle restore path as real Discord activity (when the inactive role applies).';
      default:
        return '';
    }
  }

  let filteredMembers = $derived(
    members.filter((member: any) => {
      const stageId = String(member.stage ?? '').trim().toLowerCase();
      if (!selectedStageIds.has(stageId)) {
        return false;
      }
      const risk = String(member.risk ?? 'unknown').trim().toLowerCase();
      if (!selectedRiskIds.has(risk)) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) {
        return true;
      }
      return memberSearchHaystack(member).includes(q);
    })
  );

  const selectedProbationMembers = $derived(filteredMembers.filter((m: any) => selectedUserIds.has(m.userId) && m.stage === 'probation'));
  const selectedInactiveMembers = $derived(filteredMembers.filter((m: any) => selectedUserIds.has(m.userId) && m.stage === 'inactive'));

  function getLastActiveSortKey(member: any): number {
    const raw = member?.lastActiveDisplayAt ?? member?.activity?.lastActive ?? null;
    if (raw == null) return 0;
    const ts = typeof raw === 'number' ? raw : Date.parse(String(raw));
    return Number.isFinite(ts) ? ts : 0;
  }

  function getMemberSortKey(member: any, column: SortColumn): string | number {
    switch (column) {
      case 'member':
        return `${String(member.user_name ?? '').toLowerCase()}|${String(member.global_name ?? '').toLowerCase()}`;
      case 'stage':
        return stageOrder.indexOf(member.stage ?? '') >= 0 ? stageOrder.indexOf(member.stage) : 999;
      case 'blockers':
        return (member.blockers?.length ?? 0) > 0 ? String(member.blockers[0] ?? '') : '';
      case 'linkedTicket': {
        const lt = linkedTicketsOf(member);
        if (lt.length === 0) return '';
        return `${String(lt.length).padStart(4, '0')}:${lt[0]?.number ?? lt[0]?.snowflakeID ?? ''}`;
      }
      case 'lastActive':
        return getLastActiveSortKey(member);
      case 'risk':
        return member.risk === 'healthy' ? 0 : member.risk === 'warning' ? 1 : 2;
      default:
        return '';
    }
  }

  let sortedMembers = $derived.by(() => {
    const list = [...filteredMembers];
    const col = sortBy;
    const dir = sortDir;
    list.sort((a: any, b: any) => {
      const va = getMemberSortKey(a, col);
      const vb = getMemberSortKey(b, col);
      let cmp = 0;
      if (typeof va === 'number' && typeof vb === 'number') {
        cmp = va - vb;
      } else {
        cmp = String(va).localeCompare(String(vb), undefined, { numeric: true });
      }
      return dir === 'asc' ? cmp : -cmp;
    });
    return list;
  });

  function cycleSort(column: SortColumn) {
    if (sortBy === column) {
      sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      sortBy = column;
      sortDir = 'asc';
    }
  }

  async function bulkProtectProbation() {
    if (!serverId || selectedProbationMembers.length === 0 || bulkActionKey) return;
    bulkActionKey = 'protect';
    try {
      for (const member of selectedProbationMembers) {
        await postLifecycle(`/guilds/${serverId}/lifecycle/${member.userId}/protect`, { enabled: true });
      }
      await loadLifecycle();
      selectedUserIds = new Set();
    } catch (err) {
      openErrorDialog('Bulk protect failed', err instanceof Error ? err.message : 'Bulk protect failed');
    } finally {
      bulkActionKey = null;
    }
  }

  async function bulkRunCompareThenRestore() {
    if (!serverId || selectedInactiveMembers.length === 0 || bulkActionKey) return;
    bulkActionKey = 'compare-restore';
    try {
      const runRes = await fetch(`/api/compare/run?guild=${encodeURIComponent(serverId)}`, { method: 'POST' });
      if (!runRes.ok) {
        const body = await runRes.json().catch(() => ({}));
        throw new Error((body as any)?.error ?? 'Compare run failed');
      }
      for (const member of selectedInactiveMembers) {
        await postLifecycle(`/guilds/${serverId}/lifecycle/${member.userId}/stage`, { action: 'restore' });
      }
      await loadLifecycle();
      selectedUserIds = new Set();
    } catch (err) {
      openErrorDialog(
        'Bulk action failed',
        err instanceof Error ? err.message : 'Bulk run compare then restore failed'
      );
    } finally {
      bulkActionKey = null;
    }
  }

  $effect(() => {
    if (lifecyclePayload == null && serverId) {
      loadLifecycle();
    }
  });

  afterNavigate(() => {
    const members = lifecyclePayload?.members;
    if (!Array.isArray(members) || members.length === 0) return;
    const mid = get(page).url.searchParams.get('member')?.trim() ?? null;
    if (mid && members.some((m: any) => m.userId === mid)) {
      selectedUserId = mid;
    }
  });

  $effect(() => {
    const id = selectedUserId;
    lifecycleNotesGeneration;
    if (!serverId || !id) {
      notesMemberDetail = null;
      return;
    }
    void loadMemberNotesDetail(id);
  });

</script>

<svelte:head>
  <title>Lifecycle - {(data.server as any)?.name || (data.server as any)?.object_name || data.serverId}</title>
</svelte:head>

<Page>
  <PageToolbar>
    <div class="relative w-full max-w-sm" data-guide="lifecycle-filters">
      <Search class="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        class="h-8 w-full pl-9"
        placeholder="Search name, handle, user ID, or ticket #..."
        aria-label="Search members"
        bind:value={searchQuery}
      />
    </div>
    <div class="flex items-center gap-2">
      <Label class="whitespace-nowrap text-muted-foreground">Stage</Label>
      <Popover>
        <PopoverTrigger
          class="inline-flex h-8 min-w-[11rem] items-center justify-between gap-2 whitespace-nowrap rounded-md border border-input bg-transparent px-3 py-1 text-sm hover:bg-accent hover:text-accent-foreground"
        >
          {#if selectedStageIds.size === stageDialogOptions.length}
            All stages
          {:else if selectedStageIds.size === 0}
            None selected
          {:else}
            {selectedStageIds.size} of {stageDialogOptions.length} stages
          {/if}
          <ChevronDown class="h-4 w-4 shrink-0 opacity-50" />
        </PopoverTrigger>
        <PopoverContent class="w-[min(42rem,calc(100vw-2rem))] min-w-[18rem] p-0" align="start">
          <div class="flex items-center justify-between border-b px-3 py-2">
            <span class="text-sm font-medium">Stage</span>
            <div class="flex gap-1">
              <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllStages}>All</Button>
              <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={deselectAllStages}>None</Button>
            </div>
          </div>
          <ScrollArea class="h-[220px] rounded-b-md border-t border-border/50">
            <div class="space-y-1 p-2">
              {#each stageDialogOptions as opt (opt.value)}
                <label class="flex cursor-pointer items-start gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent">
                  <Checkbox
                    checked={selectedStageIds.has(opt.value)}
                    onCheckedChange={() => toggleStageFilter(opt.value)}
                  />
                  <span class="break-words leading-tight">{opt.label}</span>
                </label>
              {/each}
            </div>
          </ScrollArea>
        </PopoverContent>
      </Popover>
    </div>
    <div class="flex items-center gap-2">
      <Label class="whitespace-nowrap text-muted-foreground">Risk</Label>
      <Popover>
        <PopoverTrigger
          class="inline-flex h-8 min-w-[11rem] items-center justify-between gap-2 whitespace-nowrap rounded-md border border-input bg-transparent px-3 py-1 text-sm hover:bg-accent hover:text-accent-foreground"
        >
          {#if selectedRiskIds.size === riskFilterOptions.length}
            All risk levels
          {:else if selectedRiskIds.size === 0}
            None selected
          {:else}
            {selectedRiskIds.size} of {riskFilterOptions.length} levels
          {/if}
          <ChevronDown class="h-4 w-4 shrink-0 opacity-50" />
        </PopoverTrigger>
        <PopoverContent class="w-[220px] p-0" align="start">
          <div class="flex items-center justify-between border-b px-3 py-2">
            <span class="text-sm font-medium">Activity risk</span>
            <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllRisks}>All</Button>
          </div>
          <div class="space-y-1 p-2">
            {#each riskFilterOptions as r (r.value)}
              <label class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent">
                <Checkbox
                  checked={selectedRiskIds.has(r.value)}
                  onCheckedChange={() => toggleRiskFilter(r.value)}
                />
                <span>{r.label}</span>
              </label>
            {/each}
          </div>
        </PopoverContent>
      </Popover>
    </div>
    {#if hasActiveLifecycleFilters}
      <Button variant="ghost" size="sm" class="h-8" onclick={clearLifecycleFilters}>Show all</Button>
    {/if}
  </PageToolbar>

  {#if loading && !lifecyclePayload}
    <PageBody width="full" flush>
      <PageState variant="loading" skeleton="table" />
    </PageBody>
  {:else}
    <PageSplit side="right" asideClass="md:w-[24rem] lg:w-[28rem]">
      {#snippet aside()}
        <div class="space-y-6 p-4">
          <div class="space-y-1">
            <h2 class="font-serif text-lg font-semibold">
              {selectedMember ? selectedMember.user_name : 'Select a member'}
            </h2>
            {#if selectedMember}
              <p class="text-xs text-muted-foreground">
                Stage entered {formatRelative(selectedMember.enteredStageAt)}
              </p>
              <a
                href="/u/{serverId}/lifecycle/{selectedMember.userId}"
                class="text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Open full member page (staff notes &amp; full history)
              </a>
            {:else}
              <p class="text-xs text-muted-foreground">Pick someone from the table.</p>
            {/if}
          </div>

          {#if selectedMember}
            <div class="space-y-6">
              <section class="space-y-2" aria-labelledby="lifecycle-status-heading">
                <h3 id="lifecycle-status-heading" class="text-sm font-semibold text-foreground">Status</h3>
                <p class="text-sm text-muted-foreground">
                  <span class="font-medium text-foreground">{formatStage(selectedMember.stage)}</span>
                  — where they are in your lifecycle right now.
                  {#if selectedMember.blockers?.length}
                    Needs attention: {selectedMember.blockers.map(formatBlocker).join(', ')}.
                  {:else}
                    No blockers on record.
                  {/if}
                </p>
                <div class="flex flex-wrap gap-2">
                  <Badge variant={badgeVariant(selectedMember.stage)}>{formatStage(selectedMember.stage)}</Badge>
                  {#if selectedMember.automationPaused}
                    <Badge variant="warning">Automation paused</Badge>
                  {/if}
                  {#if selectedMember.protectedFromInactivity}
                    <Badge variant="info">Protected from inactivity</Badge>
                  {/if}
                </div>
                {#if selectedMember.automationPaused}
                  <p class="text-xs text-muted-foreground">Automation paused: inactivity rules will not move this member until you resume.</p>
                {/if}
                {#if selectedMember.protectedFromInactivity}
                  <p class="text-xs text-muted-foreground">Protection on: they will not be marked inactive automatically.</p>
                {/if}

                {#if selectedMember.compareAuthorityEnabled}
                  <Callout variant="info">
                    Some roles are managed by RSI Compare and may not be changed here except through compare-aware restore flows.
                  </Callout>
                {/if}

                <div class="space-y-3 rounded-lg border border-border p-3">
                  <div class="flex items-center justify-between gap-3">
                    <p class="text-xs uppercase tracking-wide text-muted-foreground">Last active</p>
                    <p class="text-sm font-medium tabular-nums">{formatLastActive(selectedMember)}</p>
                  </div>
                  <div class="flex flex-col gap-2">
                    <p class="text-xs uppercase tracking-wide text-muted-foreground">Open tickets (as requester)</p>
                    {#if linkedTicketsOf(selectedMember).length === 0}
                      <p class="text-sm text-muted-foreground">None</p>
                    {:else}
                      <ul class="space-y-1 text-sm">
                        {#each linkedTicketsOf(selectedMember) as t (t.snowflakeID)}
                          <li>
                            <a class="inline-flex items-center gap-2 text-primary underline-offset-4 hover:underline" href={`/u/${serverId}/tickets/${t.snowflakeID}`}>
                              <TicketIcon class="h-4 w-4 shrink-0" />
                              #{t.number ?? t.snowflakeID}
                            </a>
                          </li>
                        {/each}
                      </ul>
                    {/if}
                  </div>
                </div>
              </section>

              <section class="space-y-2" aria-labelledby="lifecycle-actions-heading">
                <h3 id="lifecycle-actions-heading" class="text-sm font-semibold text-foreground">Actions</h3>
                <div class="flex flex-wrap gap-2">
                  {#if selectedMember.stage === 'pending_review'}
                    <Button
                      size="sm"
                      disabled={actingKey === `${selectedMember.userId}:approve`}
                      onclick={() =>
                        runStageAction(selectedMember, 'approve', {
                          closeLinkedTicket: hasLinkedTickets(selectedMember) && effectiveAutoCloseOnApprove(selectedMember, lifecyclePayload?.config)
                        })}
                    >
                      <UserCheck class="mr-2 h-4 w-4" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={actingKey === `${selectedMember.userId}:reject`}
                      onclick={() =>
                        runStageAction(selectedMember, 'reject', {
                          closeLinkedTicket: hasLinkedTickets(selectedMember) && effectiveAutoCloseOnReject(selectedMember, lifecyclePayload?.config)
                        })}
                    >
                      Reject
                    </Button>
                  {/if}
                  <Button
                    size="sm"
                    variant="default"
                    disabled={actingKey === `${selectedMember.userId}:transition`}
                    onclick={openStageDialog}
                    title={actionHelperLabel('transition')}
                  >
                    Change stage…
                  </Button>
                  {#if selectedMember.stage === 'inactive'}
                    <Button
                      size="sm"
                      disabled={actingKey === `${selectedMember.userId}:restore`}
                      onclick={() => runStageAction(selectedMember, 'restore')}
                    >
                      Restore
                    </Button>
                  {/if}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actingKey === `${selectedMember.userId}:mark-active`}
                    onclick={() => markMemberActive(selectedMember)}
                    title={actionHelperLabel('mark-active')}
                  >
                    <Activity class="mr-2 h-4 w-4" />
                    Mark active
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actingKey === `${selectedMember.userId}:${selectedMember.automationPaused ? 'resume' : 'pause'}`}
                    onclick={() => togglePause(selectedMember, !selectedMember.automationPaused)}
                    title={selectedMember.automationPaused ? actionHelperLabel('resume') : actionHelperLabel('pause')}
                  >
                    {#if selectedMember.automationPaused}
                      <PlayCircle class="mr-2 h-4 w-4" />
                      Resume automation
                    {:else}
                      <PauseCircle class="mr-2 h-4 w-4" />
                      Pause automation
                    {/if}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actingKey === `${selectedMember.userId}:${selectedMember.protectedFromInactivity ? 'unprotect' : 'protect'}`}
                    onclick={() => toggleProtect(selectedMember, !selectedMember.protectedFromInactivity)}
                    title={selectedMember.protectedFromInactivity ? actionHelperLabel('unprotect') : actionHelperLabel('protect')}
                  >
                    {#if selectedMember.protectedFromInactivity}
                      <ShieldCheck class="mr-2 h-4 w-4" />
                      Remove protection
                    {:else}
                      <ShieldAlert class="mr-2 h-4 w-4" />
                      Protect from inactivity
                    {/if}
                  </Button>
                </div>
              </section>

              <section class="space-y-3" aria-labelledby="lifecycle-list-staff-notes-heading">
                <h3 id="lifecycle-list-staff-notes-heading" class="text-sm font-semibold text-foreground">
                  Staff notes
                </h3>
                {#if notesLoading && !notesInSync}
                  <p class="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 class="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                    Loading notes…
                  </p>
                {:else if !notesInSync}
                  <p class="text-sm text-muted-foreground">Could not load notes for this member.</p>
                {:else}
                  <p class="text-xs text-muted-foreground">
                    Private notes for admins (not visible to the member). Same notes as on the full member page.
                  </p>
                  {#if staffNotesSorted.length === 0}
                    <p class="text-sm text-muted-foreground">No notes yet.</p>
                  {:else}
                    <ul class="max-h-48 space-y-2 overflow-y-auto pr-1">
                      {#each staffNotesSorted as n (n.id)}
                        <li class="rounded-lg border border-border bg-muted/20 p-3 text-sm">
                          <p class="whitespace-pre-wrap text-foreground">{n.body}</p>
                          <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span class="tabular-nums"
                              >{formatRelative(n.createdAt)} · author <span class="font-mono text-[0.8125rem]">{String(n.authorUserId ?? '').slice(0, 8)}…</span></span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              class="h-8 text-danger hover:text-danger"
                              disabled={staffNoteBusy}
                              onclick={() => removeStaffNote(String(n.id))}
                              aria-label="Delete note"
                            >
                              <Trash2 class="h-4 w-4" />
                            </Button>
                          </div>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                  <div class="space-y-2">
                    <Label for="lifecycle-list-staff-note-body">Add note</Label>
                    <Textarea
                      id="lifecycle-list-staff-note-body"
                      rows={3}
                      placeholder="Visible to staff with lifecycle access…"
                      bind:value={staffNoteDraft}
                      disabled={staffNoteBusy}
                      class="min-h-[4rem]"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={staffNoteBusy || !staffNoteDraft.trim()}
                      onclick={() => void submitStaffNote()}
                    >
                      Save note
                    </Button>
                  </div>
                {/if}
              </section>

              <Dialog.Root bind:open={stageDialogOpen}>
                <Dialog.Content class="max-w-md">
                  <Dialog.Header>
                    <Dialog.Title>Change stage</Dialog.Title>
                    <Dialog.Description>
                      Choose any configured stage. Use bypass when staff must override the stage graph (no allowed edge) or entry gates (days in stage, etc.).
                    </Dialog.Description>
                  </Dialog.Header>
                  <div class="grid gap-4 py-2">
                    <div class="space-y-2">
                      <Label for="lifecycle-stage-target">Target stage</Label>
                      <select
                        id="lifecycle-stage-target"
                        class="h-10 w-full rounded-md border bg-background px-3 text-sm"
                        bind:value={stageDialogTarget}
                      >
                        {#each stageDialogOptions as opt}
                          <option value={opt.value}>{opt.label}</option>
                        {/each}
                      </select>
                    </div>
                    <label class="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox bind:checked={stageDialogBypassGates} />
                      Bypass stage graph &amp; entry gates
                    </label>
                    <label class="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox bind:checked={stageDialogRecordReview} />
                      Record staff review (last review time)
                    </label>
                    <div class="space-y-2">
                      <label class="flex cursor-pointer items-center gap-2 text-sm">
                        <Checkbox bind:checked={stageDialogAdjustTracks} />
                        Replace application track list
                      </label>
                      {#if stageDialogAdjustTracks}
                        <p class="pl-6 text-xs text-muted-foreground">
                          Stages listed here are normally added when staff approve an application ticket that targets a lifecycle track.
                          Checked stages replace the stored list when you apply this change.
                        </p>
                        <div class="flex max-h-44 flex-col gap-2 overflow-y-auto pl-6 pr-1">
                          {#each stageDialogOptions as opt}
                            <label class="flex cursor-pointer items-center gap-2 text-sm">
                              <Checkbox
                                checked={stageDialogTrackIds.has(opt.value)}
                                onCheckedChange={(on) => {
                                  const next = new Set(stageDialogTrackIds);
                                  if (on) next.add(opt.value);
                                  else next.delete(opt.value);
                                  stageDialogTrackIds = next;
                                }}
                              />
                              <span>{opt.label}</span>
                            </label>
                          {/each}
                        </div>
                      {/if}
                    </div>
                  </div>
                  <Dialog.Footer>
                    <Button variant="outline" type="button" onclick={() => (stageDialogOpen = false)}>Cancel</Button>
                    <Button type="button" onclick={() => void submitStageDialog()} disabled={actingKey === `${selectedMember.userId}:transition`}>
                      Apply
                    </Button>
                  </Dialog.Footer>
                </Dialog.Content>
              </Dialog.Root>

              <section class="space-y-2" aria-labelledby="lifecycle-history-heading">
                <h3 id="lifecycle-history-heading" class="text-sm font-semibold text-foreground">History</h3>
                {#if selectedMember.history?.length}
                  <div class="space-y-2">
                    {#each [...selectedMember.history].slice(-8).reverse() as entry}
                      <div class="rounded-lg border border-border p-3">
                        <p class="font-medium leading-snug">{formatHistoryNarrative(entry)}</p>
                        <p class="mt-1 text-xs tabular-nums text-muted-foreground">{formatRelative(entry.at)} · {entry.by || 'system'}</p>
                        <details class="mt-2 text-xs text-muted-foreground">
                          <summary class="cursor-pointer font-medium text-foreground">Technical summary</summary>
                          <p class="mt-1 font-mono text-[0.8125rem]">{formatHistoryTitle(entry)} · {formatHistoryAction(entry)}</p>
                          {#if entry.reason}
                            <p class="mt-1">Reason: {entry.reason}</p>
                          {/if}
                        </details>
                      </div>
                    {/each}
                  </div>
                {:else}
                  <p class="text-sm text-muted-foreground">No lifecycle history yet.</p>
                {/if}
              </section>

              <details class="rounded-lg border border-border bg-muted/20 p-3 text-sm">
                <summary class="cursor-pointer font-semibold text-foreground">Diagnostics</summary>
                <div class="mt-3 space-y-2 text-xs text-muted-foreground">
                  {#if Array.isArray(selectedMember.approvedTrackStageIds) && selectedMember.approvedTrackStageIds.length > 0}
                    <p>
                      <span class="font-medium text-foreground">Application tracks:</span>
                      {selectedMember.approvedTrackStageIds.map(formatStage).join(', ')}
                    </p>
                  {/if}
                  {#if selectedMember.activityDisplayReason}
                    <p><span class="font-medium text-foreground">Activity reason:</span> {selectedMember.activityDisplayReason}</p>
                  {/if}
                </div>
              </details>
            </div>
          {/if}
        </div>
      {/snippet}

      {#if selectedCount > 0}
        <div class="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-border bg-muted/40 px-4 py-2 backdrop-blur">
          <span class="text-sm font-medium tabular-nums">{selectedCount} selected</span>
          <Button variant="ghost" size="sm" onclick={() => (selectedUserIds = new Set())}>Clear</Button>
          {#if selectedProbationMembers.length > 0}
            <Button size="sm" disabled={bulkActionKey !== null} onclick={bulkProtectProbation}>
              {#if bulkActionKey === 'protect'}
                <Loader2 class="mr-2 h-4 w-4 animate-spin" />
              {/if}
              Protect all probation ({selectedProbationMembers.length})
            </Button>
          {/if}
          {#if selectedInactiveMembers.length > 0}
            <Button variant="secondary" size="sm" disabled={bulkActionKey !== null} onclick={bulkRunCompareThenRestore}>
              {#if bulkActionKey === 'compare-restore'}
                <Loader2 class="mr-2 h-4 w-4 animate-spin" />
              {/if}
              Run compare then restore ({selectedInactiveMembers.length})
            </Button>
          {/if}
        </div>
      {/if}

      {#if filteredMembers.length === 0}
        <PageState variant="empty" title="No members match these filters." />
      {:else}
        <div class="[&>div]:overflow-visible">
          <Table>
            <TableHeader class="sticky top-0 z-10 bg-background">
              <TableRow>
                <TableHead class="w-10 pl-4">
                  <Checkbox
                    checked={selectedCount === filteredMembers.length && filteredMembers.length > 0}
                    indeterminate={selectedCount > 0 && selectedCount < filteredMembers.length}
                    onCheckedChange={() => toggleSelectAll()}
                    aria-label="Select all"
                  />
                </TableHead>
                {#each SORT_COLUMNS as col (col.key)}
                  <TableHead>
                    <button
                      type="button"
                      class="inline-flex items-center gap-1 font-medium hover:underline focus:underline focus:outline-none"
                      onclick={() => cycleSort(col.key)}
                    >
                      {col.label}
                      {#if sortBy === col.key}
                        {#if sortDir === 'asc'}
                          <ChevronUp class="h-4 w-4" />
                        {:else}
                          <ChevronDown class="h-4 w-4" />
                        {/if}
                      {/if}
                    </button>
                  </TableHead>
                {/each}
              </TableRow>
            </TableHeader>
            <TableBody>
              {#each sortedMembers as member (member.userId)}
                <TableRow
                  class={selectedUserId === member.userId ? 'bg-muted/60' : undefined}
                  onclick={() => (selectedUserId = member.userId)}
                >
                  <TableCell class="pl-4" onclick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selectedUserIds.has(member.userId)}
                      onCheckedChange={() => toggleSelection(member.userId)}
                      aria-label="Select {member.user_name}"
                    />
                  </TableCell>
                  <TableCell>
                    <a
                      href="/u/{serverId}/lifecycle?member={encodeURIComponent(member.userId)}"
                      class="flex items-center gap-2 hover:underline focus:underline focus:outline-none"
                      onclick={(e) => e.stopPropagation()}
                    >
                      <img
                        src={member.avatar_url || defaultDiscordEmbedAvatarUrl(member.userId)}
                        alt=""
                        class="h-8 w-8 shrink-0 rounded-full bg-muted"
                        width="32"
                        height="32"
                      />
                      <span class="flex min-w-0 flex-col">
                        <span class="truncate font-medium">{member.user_name}</span>
                        {#if member.global_name && member.global_name !== member.user_name}
                          <span class="truncate text-xs text-muted-foreground">{member.global_name}</span>
                        {/if}
                      </span>
                    </a>
                  </TableCell>
                  <TableCell>
                    <Badge variant={badgeVariant(member.stage)}>{formatStage(member.stage)}</Badge>
                  </TableCell>
                  <TableCell>
                    {#if member.blockers?.length}
                      <div class="flex flex-wrap gap-1">
                        {#each member.blockers as blocker}
                          <Badge variant="outline">{formatBlocker(blocker)}</Badge>
                        {/each}
                      </div>
                    {:else}
                      <span class="text-sm text-muted-foreground">None</span>
                    {/if}
                  </TableCell>
                  <TableCell>
                    {#if linkedTicketsOf(member).length === 0}
                      <span class="text-sm text-muted-foreground">None</span>
                    {:else}
                      <div class="flex max-w-[10rem] flex-col gap-0.5">
                        {#each linkedTicketsOf(member) as t (t.snowflakeID)}
                          <a
                            class="truncate text-sm tabular-nums text-primary underline-offset-4 hover:underline"
                            href={`/u/${serverId}/tickets/${t.snowflakeID}`}
                            title={`#${t.number ?? t.snowflakeID}`}
                            onclick={(e) => e.stopPropagation()}
                          >
                            #{t.number ?? t.snowflakeID}
                          </a>
                        {/each}
                      </div>
                    {/if}
                  </TableCell>
                  <TableCell class="tabular-nums">{formatLastActive(member)}</TableCell>
                  <TableCell>
                    <Badge variant={riskBadgeVariant(member.risk)}>
                      {formatStage(member.risk)}
                    </Badge>
                  </TableCell>
                </TableRow>
              {/each}
            </TableBody>
          </Table>
        </div>
      {/if}
    </PageSplit>
  {/if}
</Page>
