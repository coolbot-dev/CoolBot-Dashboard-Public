<script lang="ts">
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import { lifecycleRealtime } from '$lib/client/lifecycleRealtime';
  import {
    Activity,
    ArrowLeft,
    PauseCircle,
    PlayCircle,
    ShieldAlert,
    ShieldCheck,
    Ticket as TicketIcon,
    Trash2,
    UserCheck
  } from 'lucide-svelte';
  import type { MemberLifecycleSnapshot } from './memberWorkspaceTypes';

  let { data }: { data: MemberLifecycleSnapshot } = $props();

  let actingKey = $state<string | null>(null);
  let errorDialogOpen = $state(false);
  let errorDialogTitle = $state('');
  let errorDialogMessage = $state('');

  function openErrorDialog(title: string, message: string) {
    errorDialogTitle = title;
    errorDialogMessage = message;
    errorDialogOpen = true;
  }
  let stageDialogOpen = $state(false);
  let stageDialogTarget = $state('member');
  let stageDialogBypassGates = $state(false);
  let stageDialogRecordReview = $state(false);
  let stageDialogAdjustTracks = $state(false);
  let stageDialogTrackIds = $state<Set<string>>(new Set());

  const serverId = $derived(data.serverId);
  const userId = $derived(data.userId);
  let member = $state<any>(data.member ?? {});
  let memberPayload = $state<any>(data.memberPayload ?? {});
  let compareRow = $state<any>(data.compareRow ?? null);
  const config = $derived((memberPayload as any)?.config ?? {});

  let staffNoteDraft = $state('');
  let staffNoteBusy = $state(false);

  const staffNotesSorted = $derived.by(() => {
    const raw = member?.staffNotes;
    if (!Array.isArray(raw)) return [];
    return [...raw].sort((a: any, b: any) => Number(b?.createdAt ?? 0) - Number(a?.createdAt ?? 0));
  });

  const stageOrder = ['new', 'pending_review', 'probation', 'member', 'inactive', 'rejected', 'alumni'];

  const stageDialogOptions = $derived.by(() => {
    const defs = config?.stageDefinitions;
    if (Array.isArray(defs) && defs.length > 0) {
      return defs
        .map((d: any) => ({
          value: String(d.id ?? '').trim().toLowerCase(),
          label: String(d.label ?? d.id ?? '')
        }))
        .filter((o: { value: string }) => o.value);
    }
    return stageOrder.map((id) => ({
      value: id,
      label: id
        .split('_')
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(' ')
    }));
  });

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

  function badgeVariant(stage: string) {
    switch (stage) {
      case 'inactive':
      case 'rejected':
        return 'destructive';
      case 'pending_review':
      case 'probation':
        return 'secondary';
      case 'alumni':
        return 'outline';
      default:
        return 'default';
    }
  }

  function formatLastActive(m: any): string {
    if (m?.lastActiveDisplayAt) return formatRelative(m.lastActiveDisplayAt);
    const rawLastEvent = String(m?.activity?.lastEvent ?? m?.activityDebug?.lastEvent ?? '');
    const rawLastActive = m?.activity?.lastActive ?? m?.activityDebug?.lastActiveRaw ?? null;
    if (rawLastEvent && rawLastEvent !== 'ActivityProfileCreation' && rawLastActive) return formatRelative(rawLastActive);
    return 'Unknown';
  }

  function formatHistoryTitle(entry: any): string {
    if (entry?.action === 'bootstrap' || !entry?.fromStage) return `Bootstrapped as ${formatStage(entry?.toStage)}`;
    return `${formatStage(entry?.fromStage)} → ${formatStage(entry?.toStage)}`;
  }

  function formatHistoryAction(entry: any): string {
    if (entry?.action === 'bootstrap') return 'Bootstrap';
    return formatStage(entry?.action);
  }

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

  function linkedTicketsOf(m: any): any[] {
    if (Array.isArray(m?.linkedTickets) && m.linkedTickets.length > 0) {
      return m.linkedTickets;
    }
    return m?.linkedTicket ? [m.linkedTicket] : [];
  }

  function hasLinkedTickets(m: any): boolean {
    return linkedTicketsOf(m).length > 0;
  }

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
    stageDialogTarget = String(member?.stage ?? 'member');
    stageDialogBypassGates = false;
    stageDialogRecordReview = false;
    stageDialogAdjustTracks = false;
    const tracks = Array.isArray(member?.approvedTrackStageIds) ? member.approvedTrackStageIds : [];
    stageDialogTrackIds = new Set(tracks.map((s: string) => String(s).trim().toLowerCase()).filter(Boolean));
    stageDialogOpen = true;
  }

  async function submitStageDialog() {
    if (!serverId || !userId) return;
    actingKey = `${userId}:transition`;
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
      await lifecycleRealtime.stageAction(String(serverId), String(userId), body);
      stageDialogOpen = false;
      await reloadLifecycleMember();
    } catch (err) {
      openErrorDialog(
        'Stage change failed',
        err instanceof Error ? err.message : 'Stage change failed'
      );
    } finally {
      actingKey = null;
    }
  }

  async function runStageAction(action: string, extras: Record<string, unknown> = {}) {
    if (!serverId || !userId) return;
    actingKey = action;
    try {
      await lifecycleRealtime.stageAction(String(serverId), String(userId), { action, ...extras });
      await reloadLifecycleMember();
    } catch (err) {
      openErrorDialog('Action failed', err instanceof Error ? err.message : 'Action failed');
    } finally {
      actingKey = null;
    }
  }

  async function togglePause(enabled: boolean) {
    if (!serverId || !userId) return;
    actingKey = enabled ? 'pause' : 'resume';
    try {
      await lifecycleRealtime.togglePause(String(serverId), String(userId), enabled);
      await reloadLifecycleMember();
    } catch (err) {
      openErrorDialog('Could not update pause', err instanceof Error ? err.message : 'Failed to update');
    } finally {
      actingKey = null;
    }
  }

  async function toggleProtect(enabled: boolean) {
    if (!serverId || !userId) return;
    actingKey = enabled ? 'protect' : 'unprotect';
    try {
      await lifecycleRealtime.toggleProtect(String(serverId), String(userId), enabled);
      await reloadLifecycleMember();
    } catch (err) {
      openErrorDialog('Could not update protection', err instanceof Error ? err.message : 'Failed to update');
    } finally {
      actingKey = null;
    }
  }

  async function markMemberActive() {
    if (!serverId || !userId) return;
    actingKey = 'mark-active';
    try {
      await lifecycleRealtime.markActive(String(serverId), String(userId));
      await reloadLifecycleMember();
    } catch (err) {
      openErrorDialog('Could not mark active', err instanceof Error ? err.message : 'Failed to record activity');
    } finally {
      actingKey = null;
    }
  }

  async function reloadLifecycleMember() {
    const response = await fetch(`/api/lifecycle?path=${encodeURIComponent(`/guilds/${serverId}/lifecycle/${userId}`)}`);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.error?.message || payload?.message || payload?.error || 'Failed to reload member');
    }
    memberPayload = payload;
    member = (payload as any)?.member ?? payload;
  }

  async function submitStaffNote() {
    const text = staffNoteDraft.trim();
    if (!text || !serverId || !userId) return;
    staffNoteBusy = true;
    try {
      const res = await fetch('/api/lifecycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: `/guilds/${serverId}/lifecycle/${userId}/notes`,
          body: text
        })
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error?.message || payload?.message || 'Could not save note');
      }
      staffNoteDraft = '';
      await reloadLifecycleMember();
    } catch (err) {
      openErrorDialog('Note not saved', err instanceof Error ? err.message : 'Failed to save note');
    } finally {
      staffNoteBusy = false;
    }
  }

  async function removeStaffNote(noteId: string) {
    if (!serverId || !userId || !noteId) return;
    staffNoteBusy = true;
    try {
      const path = `/guilds/${serverId}/lifecycle/${userId}/notes/${noteId}`;
      const res = await fetch(`/api/lifecycle?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error?.message || payload?.message || 'Could not delete note');
      }
      await reloadLifecycleMember();
    } catch (err) {
      openErrorDialog('Note not deleted', err instanceof Error ? err.message : 'Failed to delete note');
    } finally {
      staffNoteBusy = false;
    }
  }
</script>

<svelte:head>
  <title>Member – {member?.user_name ?? member?.global_name ?? userId} – Lifecycle</title>
</svelte:head>

<div class="space-y-5">
  <div class="flex items-center gap-3">
    <a
      href="/u/{serverId}/lifecycle"
      class="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft class="h-4 w-4" />
      Back to Lifecycle
    </a>
  </div>

  <Card>
    <CardHeader>
      <CardTitle>{member?.user_name ?? member?.global_name ?? 'Member'}</CardTitle>
      <CardDescription>
        Lifecycle, activity, and compare in one place. Stage entered {formatRelative(member?.enteredStageAt)}.
      </CardDescription>
    </CardHeader>
    <CardContent
      class="grid gap-8 xl:grid-cols-[minmax(0,1fr)_min(100%,22rem)] xl:items-start"
    >
      <div class="min-w-0 space-y-6 order-2 xl:order-1">
      <!-- Compare (RSI) -->
      <div class="space-y-3">
        <h3 class="text-sm font-semibold text-foreground">RSI Compare</h3>
        {#if (memberPayload as any)?.compareAuthorityEnabled}
          <p class="text-xs text-muted-foreground">
            Rank roles from Compare may override direct lifecycle role edits except through compare-aware restore.
          </p>
          {#if compareRow}
            <div class="rounded-lg border p-3 space-y-2">
              <div class="flex justify-between gap-3">
                <span class="text-muted-foreground">Rank</span>
                <span class="font-medium">{compareRow.rank ?? compareRow.suggestedRank ?? '—'}</span>
              </div>
              <div class="flex justify-between gap-3">
                <span class="text-muted-foreground">Org</span>
                <Badge variant="outline">{compareRow.orgStatus ?? '—'}</Badge>
              </div>
              {#if compareRow.handle}
                <div class="flex justify-between gap-3">
                  <span class="text-muted-foreground">RSI handle</span>
                  <span class="font-mono text-sm">{compareRow.handle}</span>
                </div>
              {/if}
            </div>
            <a
              href="/u/{serverId}/compare/v2"
              class="inline-flex text-sm text-primary underline-offset-4 hover:underline"
            >
              Open full Compare
            </a>
          {:else}
            <p class="text-sm text-muted-foreground">No compare row for this member in the latest report. Run Compare to refresh.</p>
            <a
              href="/u/{serverId}/compare/v2"
              class="inline-flex text-sm text-primary underline-offset-4 hover:underline"
            >
              Open Compare
            </a>
          {/if}
        {:else}
          <p class="text-sm text-muted-foreground">RSI Compare is not enabled for this server.</p>
        {/if}
      </div>

      <div class="space-y-2">
        <h3 class="text-sm font-semibold text-foreground">Open tickets (as requester)</h3>
        {#if linkedTicketsOf(member).length === 0}
          <p class="text-sm text-muted-foreground">None</p>
        {:else}
          <ul class="space-y-1 text-sm">
            {#each linkedTicketsOf(member) as t (t.snowflakeID)}
              <li>
                <a
                  class="inline-flex items-center gap-2 text-primary underline-offset-4 hover:underline"
                  href="/u/{serverId}/tickets/{t.snowflakeID}"
                >
                  <TicketIcon class="h-4 w-4 shrink-0" />
                  #{t.number ?? t.snowflakeID}
                </a>
              </li>
            {/each}
          </ul>
        {/if}
      </div>

      <section class="space-y-2" aria-labelledby="member-actions-heading">
        <h3 id="member-actions-heading" class="text-sm font-semibold text-foreground">Actions</h3>
        <div class="flex flex-wrap gap-2">
          {#if member?.stage === 'pending_review'}
            <Button
              disabled={actingKey === 'approve'}
              onclick={() =>
                runStageAction('approve', {
                  closeLinkedTicket: hasLinkedTickets(member) && effectiveAutoCloseOnApprove(member, config)
                })}
            >
              <UserCheck class="mr-2 h-4 w-4" />
              Approve
            </Button>
            <Button
              variant="destructive"
              disabled={actingKey === 'reject'}
              onclick={() =>
                runStageAction('reject', {
                  closeLinkedTicket: hasLinkedTickets(member) && effectiveAutoCloseOnReject(member, config)
                })}
            >
              Reject
            </Button>
          {/if}
          <Button
            variant="default"
            disabled={actingKey === `${userId}:transition`}
            onclick={openStageDialog}
            title={actionHelperLabel('transition')}
          >
            Change stage…
          </Button>
          {#if member?.stage === 'inactive'}
            <Button disabled={actingKey === 'restore'} onclick={() => runStageAction('restore')}>
              Restore
            </Button>
          {/if}
          <Button
            variant="outline"
            disabled={actingKey === 'mark-active'}
            onclick={markMemberActive}
            title={actionHelperLabel('mark-active')}
          >
            <Activity class="mr-2 h-4 w-4" />
            Mark active
          </Button>
          <Button
            variant="outline"
            disabled={actingKey === (member?.automationPaused ? 'resume' : 'pause')}
            onclick={() => togglePause(!member?.automationPaused)}
            title={member?.automationPaused ? actionHelperLabel('resume') : actionHelperLabel('pause')}
          >
            {#if member?.automationPaused}
              <PlayCircle class="mr-2 h-4 w-4" />
              Resume automation
            {:else}
              <PauseCircle class="mr-2 h-4 w-4" />
              Pause automation
            {/if}
          </Button>
          <Button
            variant="outline"
            disabled={actingKey === (member?.protectedFromInactivity ? 'unprotect' : 'protect')}
            onclick={() => toggleProtect(!member?.protectedFromInactivity)}
            title={member?.protectedFromInactivity ? actionHelperLabel('unprotect') : actionHelperLabel('protect')}
          >
            {#if member?.protectedFromInactivity}
              <ShieldCheck class="mr-2 h-4 w-4" />
              Remove protection
            {:else}
              <ShieldAlert class="mr-2 h-4 w-4" />
              Protect from inactivity
            {/if}
          </Button>
        </div>
        <p class="text-xs text-muted-foreground">
          Change stage: move them on the graph (or bypass). Mark active: record qualifying activity now. Resume / pause automation: control inactivity automation. Protect:
          skip inactivity enforcement.
        </p>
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
              <Label for="lifecycle-detail-stage-target">Target stage</Label>
              <select
                id="lifecycle-detail-stage-target"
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
                <p class="text-xs text-muted-foreground pl-6">
                  Stages listed here are normally added when staff approve an application ticket that targets a lifecycle track.
                  Checked stages replace the stored list when you apply this change.
                </p>
                <div class="flex max-h-44 flex-col gap-2 overflow-y-auto pr-1 pl-6">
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
            <Button type="button" onclick={() => void submitStageDialog()} disabled={actingKey === `${userId}:transition`}>
              Apply
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Root>

      <section class="space-y-2" aria-labelledby="member-history-heading">
        <h3 id="member-history-heading" class="text-sm font-semibold text-foreground">History</h3>
        {#if member?.history?.length}
          <div class="space-y-2">
            {#each [...member.history].slice(-8).reverse() as entry}
              <div class="rounded-lg border p-3">
                <p class="font-medium leading-snug">{formatHistoryNarrative(entry)}</p>
                <p class="mt-1 text-xs text-muted-foreground">{formatRelative(entry.at)} · {entry.by || 'system'}</p>
                <details class="mt-2 text-xs text-muted-foreground">
                  <summary class="cursor-pointer font-medium text-foreground">Technical summary</summary>
                  <p class="mt-1 font-mono">{formatHistoryTitle(entry)} · {formatHistoryAction(entry)}</p>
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

      <details class="rounded-lg border bg-muted/20 p-3 text-sm">
        <summary class="cursor-pointer font-semibold text-foreground">Diagnostics</summary>
        <div class="mt-3 space-y-2 text-xs text-muted-foreground">
          {#if Array.isArray(member?.approvedTrackStageIds) && member.approvedTrackStageIds.length > 0}
            <p>
              <span class="font-medium text-foreground">Application tracks:</span>
              {member.approvedTrackStageIds.map(formatStage).join(', ')}
            </p>
          {/if}
          {#if member?.activityDisplayReason}
            <p><span class="font-medium text-foreground">Activity reason:</span> {member.activityDisplayReason}</p>
          {/if}
          {#if member?.activityDebug}
            <p>isActive: {String(member.activityDebug.isActive)}</p>
            <p>hasRecordedActivity: {String(member.activityDebug.hasRecordedActivity)}</p>
            <p>displayReason(debug): {member.activityDebug.displayReason ?? 'null'}</p>
            <p>lastEvent: {member.activityDebug.lastEvent ?? 'null'}</p>
            <p>lastActiveRaw: {member.activityDebug.lastActiveRaw ?? 'null'}</p>
          {:else}
            <p>No low-level activity debug payload for this member.</p>
          {/if}
        </div>
      </details>
      </div>

      <aside
        class="min-w-0 space-y-6 order-1 xl:order-2 xl:sticky xl:top-20 xl:z-[1] xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:self-start"
      >
        <section class="space-y-3" aria-labelledby="member-status-heading">
          <h3 id="member-status-heading" class="text-sm font-semibold text-foreground">Status</h3>
          <p class="text-sm text-muted-foreground">
            <span class="font-medium text-foreground">{formatStage(member?.stage)}</span>
            — current lifecycle stage. Stage entered {formatRelative(member?.enteredStageAt)}.
            {#if member?.blockers?.length}
              Needs attention: {member.blockers.map(formatBlocker).join(', ')}.
            {:else}
              No blockers on record.
            {/if}
          </p>
          <div class="flex flex-wrap gap-2">
            <Badge variant={badgeVariant(member?.stage)}>{formatStage(member?.stage)}</Badge>
            {#if member?.automationPaused}
              <Badge variant="secondary">Automation paused</Badge>
            {/if}
            {#if member?.protectedFromInactivity}
              <Badge variant="outline">Protected from inactivity</Badge>
            {/if}
          </div>
          {#if member?.automationPaused}
            <p class="text-xs text-muted-foreground">Automation paused: inactivity rules will not move this member until you resume.</p>
          {/if}
          {#if member?.protectedFromInactivity}
            <p class="text-xs text-muted-foreground">Protection on: they will not be marked inactive automatically.</p>
          {/if}
          <div class="rounded-lg border p-3 space-y-2">
            <div class="flex justify-between gap-3">
              <span class="text-muted-foreground">Last active</span>
              <span class="font-medium">{formatLastActive(member)}</span>
            </div>
            <div class="flex justify-between gap-3">
              <span class="text-muted-foreground">Activity signal</span>
              <span class="font-medium">{member?.activityStatus ?? '—'}</span>
            </div>
          </div>
        </section>

          <section class="space-y-3" aria-labelledby="staff-notes-heading">
            <h3 id="staff-notes-heading" class="text-sm font-semibold text-foreground">Staff notes</h3>
            <p class="text-xs text-muted-foreground">
              Private notes for admins (not visible to the member). Stored on the lifecycle record.
            </p>
            {#if staffNotesSorted.length === 0}
              <p class="text-sm text-muted-foreground">No notes yet.</p>
            {:else}
              <ul class="space-y-2">
                {#each staffNotesSorted as n (n.id)}
                  <li class="rounded-lg border bg-muted/20 p-3 text-sm">
                    <p class="whitespace-pre-wrap text-foreground">{n.body}</p>
                    <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span
                        >{formatRelative(n.createdAt)} · author {String(n.authorUserId ?? '').slice(0, 8)}…</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        class="h-8 text-destructive hover:text-destructive"
                        disabled={staffNoteBusy}
                        onclick={() => removeStaffNote(String(n.id))}
                        aria-label="Delete note">
                        <Trash2 class="h-4 w-4" />
                      </Button>
                    </div>
                  </li>
                {/each}
              </ul>
            {/if}
            <div class="space-y-2">
              <Label for="staff-note-body">Add note</Label>
              <Textarea
                id="staff-note-body"
                rows={4}
                placeholder="Visible to staff with lifecycle access…"
                bind:value={staffNoteDraft}
                disabled={staffNoteBusy}
                class="min-h-[5rem]"
              />
              <Button type="button" disabled={staffNoteBusy || !staffNoteDraft.trim()} onclick={() => submitStaffNote()}>
                Save note
              </Button>
            </div>
          </section>
      </aside>
    </CardContent>
  </Card>

  <Dialog.Root bind:open={errorDialogOpen}>
    <Dialog.Content class="max-w-md">
      <Dialog.Header>
        <Dialog.Title>{errorDialogTitle}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground whitespace-pre-wrap">{errorDialogMessage}</Dialog.Description>
      </Dialog.Header>
      <Dialog.Footer>
        <Button onclick={() => (errorDialogOpen = false)}>OK</Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>
</div>
