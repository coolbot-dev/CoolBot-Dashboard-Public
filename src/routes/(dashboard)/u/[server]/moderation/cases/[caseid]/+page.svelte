<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import { Callout, Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { ArrowLeft } from 'lucide-svelte';
  import { Badge } from '$lib/components/ui/badge';
  import * as Table from '$lib/components/ui/table';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import * as Dialog from '$lib/components/ui/dialog';
  import { goto } from '$app/navigation';
  import { moderationRealtime } from '$lib/client/moderationRealtime';
  import { moderationStore } from '$lib/stores/moderationStore';
  import DiscordEntityPicker, { type DiscordEntityOption } from '$lib/components/ui/DiscordEntityPicker.svelte';
  import ImageUploadZone from '$lib/components/ImageUploadZone.svelte';
  import MemberWithAvatar from '$lib/components/moderation/MemberWithAvatar.svelte';
  import { filterMemberIdsNeedingBulkProfile, mergeBulkMemberProfileResponse } from '$lib/moderation/memberHydration';
  import {
    formatModerationActionDetails,
    humanizeModerationActionType
  } from '$lib/moderation/formatModerationActionDetails';
  import { toTitleCaseLabel } from '$lib/moderation/displayLabels';

  let { data }: { data: PageData } = $props();
  let item = $state<any>((data as any).item ?? null);
  let evidence = $state<any[]>(Array.isArray(data.evidence) ? data.evidence : []);
  let actions = $state<any[]>(Array.isArray(data.actions) ? data.actions : []);
  let loadError = $state<string | null>((data as any).loadError ?? null);
  let loading = $state(!(data as any).item && !(data as any).loadError);
  let closing = $state(false);
  let actionPending = $state(false);
  let evidencePending = $state(false);
  let memberMap = $state<Record<string, any>>((data.memberMap ?? {}) as Record<string, any>);
  let channelMap = $state<Record<string, string>>((data.channelMap ?? {}) as Record<string, string>);
  let modConfig = $state<Record<string, any> | null>(null);
  let viewingEvidence = $state<any | null>(null);
  let evidenceModalOpen = $state(false);
  let evidenceDeleting = $state(false);
  let attachReportId = $state('');
  let attachReportNote = $state('');
  let reportAttachPending = $state(false);

  const guildReports = $derived($moderationStore[data.serverId]?.reports ?? []);
  const reportsOnCase = $derived(guildReports.filter((r: any) => String(r?.caseId ?? '') === data.caseId));
  const linkableReports = $derived(
    guildReports.filter(
      (r: any) => !String(r?.caseId ?? '').trim() && String(r?.status ?? '') !== 'dismissed'
    )
  );

  async function openEvidenceDialog(ev: any) {
    evidenceModalOpen = true;
    viewingEvidence = ev;
    if (ev?.userId) await fetchBulkMembers([String(ev.userId)]);
  }

  let actionState = $state({
    actionType: 'warn',
    targetUserId: String(((data as any).item?.subjectUserIds?.[0]) ?? ''),
    targetMessageId: '',
    targetChannelId: '',
    reason: '',
    durationMinutes: 10,
    deleteMessageDays: 0
  });
  let evidenceState = $state({
    sourceType: 'manual_note' as 'manual_note' | 'screenshot_url',
    contentText: '',
    messageId: '',
    channelId: '',
    sourceId: '',
    jumpUrl: ''
  });

  const reasonPlaceholder = $derived.by(() => {
    const cfg = modConfig;
    if (!cfg) return 'Brief reason for this action';
    const parts: string[] = [];
    if (cfg.requireReason) parts.push('Required on this server');
    if (cfg.dmUsersOnAction) parts.push('Included in member DMs when the bot sends them');
    if (cfg.logChannelId && String(cfg.logChannelId).trim()) parts.push('Posted to the mod log channel');
    if (!parts.length) return 'Optional note for your team';
    return parts.join(' · ');
  });

  /** One line for the selected action type (no full list). */
  const takeActionDescription = $derived.by(() => {
    switch (actionState.actionType) {
      case 'warn':
        return 'Records a warning on this case in Coolbot only. Coolbot-internal — does not affect Discord.';
      case 'note':
        return 'Adds an internal note for moderators. Coolbot-internal — does not affect Discord.';
      case 'timeout':
        return 'Applies a Discord timeout (mute) for the duration you set. Subject to your hierarchy and protected roles.';
      case 'kick':
        return 'Removes the member from the server on Discord; they can rejoin with an invite. Subject to hierarchy and protected roles.';
      case 'ban':
        return 'Bans the user on Discord by user id. Optional message purge window (0–7 days). Subject to hierarchy and protected roles.';
      case 'unban':
        return 'Lifts an existing Discord ban for that user id.';
      case 'delete_message':
        return 'Deletes a single message on Discord in the channel you specify. Requires channel and message id.';
      default:
        return 'Choose an action type below.';
    }
  });

  function memberLabel(userId?: string | null) {
    if (!userId) return 'Unknown user';
    const member = memberMap?.[userId];
    if (!member) return 'Unknown user';
    return (
      String(member.displayName ?? member.object_name ?? member.global_name ?? member.username ?? member.user_name ?? '')
        .trim() || 'Unknown user'
    );
  }

  function channelLabel(channelId?: string | null) {
    if (!channelId) return 'Unknown channel';
    return channelMap?.[channelId] || 'Unknown channel';
  }

  function isProbablyImageUrl(s: string | undefined | null) {
    const u = String(s ?? '').trim().toLowerCase();
    if (!u.startsWith('http')) return false;
    return /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(u) || u.includes('ufs.sh') || u.includes('utfs.io') || u.includes('/image');
  }

  function evidenceRowSummary(ev: any) {
    if (ev.messageId) return 'Message';
    if (ev.sourceType === 'screenshot_url' || isProbablyImageUrl(ev.contentText)) return 'Image / link';
    if (ev.jumpUrl) return 'Jump link';
    if (ev.contentText) {
      const t = String(ev.contentText).replace(/\s+/g, ' ').trim();
      return t.length > 48 ? `${t.slice(0, 48)}…` : t;
    }
    return ev.sourceId ? `Ref ${String(ev.sourceId).slice(-8)}` : '—';
  }

  const userOptions = $derived<DiscordEntityOption[]>(
    Object.entries(memberMap ?? {}).map(([id, member]: [string, any]) => ({
      id,
      label: String(
        member?.displayName ?? member?.object_name ?? member?.global_name ?? member?.username ?? member?.user_name ?? 'Unknown user'
      ),
      kind: 'member'
    }))
  );

  const channelOptions = $derived<DiscordEntityOption[]>(
    Object.entries(channelMap ?? {}).map(([id, name]: [string, string]) => ({
      id,
      label: String(name || 'Unknown channel'),
      subtitle: `#${String(name || 'unknown')}`,
      kind: 'channel'
    }))
  );

  const subjectIds = $derived(
    Array.isArray(item?.subjectUserIds) ? (item.subjectUserIds as string[]).filter(Boolean) : []
  );

  function syncEvidenceFieldsForType() {
    const t = evidenceState.sourceType;
    if (t === 'manual_note') {
      evidenceState.messageId = '';
      evidenceState.channelId = '';
      evidenceState.jumpUrl = '';
      evidenceState.sourceId = '';
    } else if (t === 'screenshot_url') {
      evidenceState.messageId = '';
      evidenceState.channelId = '';
      evidenceState.jumpUrl = '';
      evidenceState.sourceId = '';
    }
  }

  async function fetchBulkMembers(memberIds: string[]) {
    const unique = [...new Set(memberIds.filter(Boolean))] as string[];
    const missing = filterMemberIdsNeedingBulkProfile(memberMap, unique);
    if (missing.length === 0) return;
    try {
      const response = await fetch('/api/bulk-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId: data.serverId, memberIds: missing })
      });
      if (!response.ok) return;
      const json = await response.json();
      const fetched = (json?.data ?? {}) as Record<string, any>;
      memberMap = mergeBulkMemberProfileResponse(memberMap, fetched, missing);
    } catch {
      // best-effort
    }
  }

  async function closeCase() {
    if (!item) return;
    closing = true;
    try {
      const response = await moderationRealtime.closeCase(data.serverId, data.caseId, 'Closed from dashboard', 'resolved');
      item = response?.item ?? item;
      toast.success('Case closed');
    } catch (error) {
      toast.fail(error, 'Failed to close case');
    } finally {
      closing = false;
    }
  }

  let deleting = $state(false);

  async function deleteCase() {
    if (!item) return;
    // TODO(ConfirmDialog)
    if (!confirm('Delete this case and all attached evidence? This cannot be undone.')) return;
    deleting = true;
    try {
      await moderationRealtime.deleteCase(data.serverId, data.caseId);
      moderationStore.removeCase(data.serverId, data.caseId);
      toast.success('Case deleted');
      await goto(`/u/${data.serverId}/moderation/cases`);
    } catch (error) {
      toast.fail(error, 'Failed to delete case');
    } finally {
      deleting = false;
    }
  }

  async function submitAction() {
    if (!item) return;
    actionPending = true;
    try {
      const payload: Record<string, any> = {
        caseId: data.caseId,
        actionType: actionState.actionType,
        targetUserId: actionState.targetUserId || undefined,
        targetMessageId: actionState.targetMessageId || undefined,
        targetChannelId: actionState.targetChannelId || undefined,
        reason: actionState.reason || undefined
      };
      if (actionState.actionType === 'timeout') {
        payload.durationMs = Math.max(60000, Number(actionState.durationMinutes || 0) * 60000);
      }
      if (actionState.actionType === 'ban' || actionState.actionType === 'delete_message') {
        payload.deleteMessageDays = Number(actionState.deleteMessageDays || 0);
      }

      const response = await moderationRealtime.executeAction(data.serverId, payload);
      const created = response?.item;
      if (created) {
        actions = [created, ...actions];
        moderationStore.upsertAction(data.serverId, created);
      }
      toast.success('Action executed');
    } catch (error) {
      toast.fail(error, 'Failed to execute action');
    } finally {
      actionPending = false;
    }
  }

  async function submitEvidence() {
    if (!item) return;
    const t = evidenceState.sourceType;
    if (t === 'manual_note' && !evidenceState.contentText.trim()) {
      toast.warning('Add a note before attaching.');
      return;
    }
    if (t === 'screenshot_url' && !evidenceState.contentText.trim()) {
      toast.warning('Paste an image URL or upload a file.');
      return;
    }

    evidencePending = true;
    try {
      const response = await moderationRealtime.attachEvidence(data.serverId, {
        caseId: data.caseId,
        sourceType: evidenceState.sourceType,
        contentText: evidenceState.contentText.trim() || undefined,
        messageId: evidenceState.messageId.trim() || undefined,
        channelId: evidenceState.channelId || undefined,
        sourceId: evidenceState.sourceId.trim() || undefined,
        jumpUrl: evidenceState.jumpUrl.trim() || undefined
      });
      if (response?.item) {
        evidence = [response.item, ...evidence];
        moderationStore.pushEvidence(data.serverId, data.caseId, response.item);
      }
      evidenceState = {
        sourceType: 'manual_note',
        contentText: '',
        messageId: '',
        channelId: '',
        sourceId: '',
        jumpUrl: ''
      };
      toast.success('Evidence added');
    } catch (error) {
      toast.fail(error, 'Failed to attach evidence');
    } finally {
      evidencePending = false;
    }
  }

  async function deleteEvidenceRow(ev: any) {
    const id = ev?.snowflakeID ?? ev?.id;
    // TODO(ConfirmDialog)
    if (!id || !confirm('Remove this evidence from the case?')) return;
    evidenceDeleting = true;
    try {
      await moderationRealtime.deleteEvidence(data.serverId, id);
      evidence = evidence.filter((row) => (row.snowflakeID ?? row.id) !== id);
      moderationStore.removeEvidence(data.serverId, data.caseId, id);
      if (viewingEvidence && (viewingEvidence.snowflakeID ?? viewingEvidence.id) === id) {
        viewingEvidence = null;
        evidenceModalOpen = false;
      }
      toast.success('Evidence removed');
    } catch (error) {
      toast.fail(error, 'Failed to delete evidence');
    } finally {
      evidenceDeleting = false;
    }
  }

  async function attachReportToThisCase() {
    if (!attachReportId) {
      toast.warning('Choose a report to attach.');
      return;
    }
    reportAttachPending = true;
    try {
      const res = await moderationRealtime.attachReportToCase(data.serverId, attachReportId, data.caseId, {
        triageReason: attachReportNote.trim() || undefined
      });
      if (res?.item) moderationStore.upsertReport(data.serverId, res.item);
      const caseData = await moderationRealtime.getCase(data.serverId, data.caseId);
      evidence = Array.isArray(caseData?.evidence) ? caseData.evidence : [];
      moderationStore.setEvidenceByCase(data.serverId, data.caseId, evidence);
      attachReportId = '';
      attachReportNote = '';
      toast.success('Report attached');
    } catch (error) {
      toast.fail(error, 'Failed to attach report');
    } finally {
      reportAttachPending = false;
    }
  }

  onMount(() => {
    let active = true;
    (async () => {
      try {
        const context = await moderationRealtime.getContext(data.serverId);
        if (!active) return;
        modConfig = (context?.config ?? null) as Record<string, any> | null;
        const nextMemberMap = (context?.memberMap ?? {}) as Record<string, any>;
        const nextChannelMap = (context?.channelMap ?? {}) as Record<string, string>;
        if (Object.keys(nextMemberMap).length > 0) memberMap = { ...memberMap, ...nextMemberMap };
        if (Object.keys(nextChannelMap).length > 0) channelMap = { ...channelMap, ...nextChannelMap };

        const [caseData, actionData, reportsData] = await Promise.all([
          moderationRealtime.getCase(data.serverId, data.caseId),
          moderationRealtime.listActions(data.serverId, { caseId: data.caseId, limit: 100 }),
          moderationRealtime.listReports(data.serverId, 200)
        ]);
        if (!active) return;
        item = caseData?.item ?? null;
        evidence = Array.isArray(caseData?.evidence) ? caseData.evidence : [];
        actions = Array.isArray(actionData?.items) ? actionData.items : [];
        moderationStore.setActions(data.serverId, actions);
        moderationStore.setEvidenceByCase(data.serverId, data.caseId, evidence);
        moderationStore.setReports(
          data.serverId,
          Array.isArray(reportsData?.items) ? reportsData.items : []
        );

        const firstSubject = Array.isArray(item?.subjectUserIds) ? item.subjectUserIds[0] : '';
        if (firstSubject && !actionState.targetUserId) {
          actionState.targetUserId = String(firstSubject);
        }

        const memberIds: string[] = [];
        if (Array.isArray(item?.subjectUserIds)) memberIds.push(...item.subjectUserIds);
        if (item?.reporterUserId) memberIds.push(item.reporterUserId);
        for (const ev of evidence) {
          if (ev?.userId) memberIds.push(String(ev.userId));
        }
        for (const a of actions) {
          if (a?.targetUserId) memberIds.push(String(a.targetUserId));
          if (a?.actorUserId) memberIds.push(String(a.actorUserId));
        }
        for (const r of Array.isArray(reportsData?.items) ? reportsData.items : []) {
          if (r?.reporterUserId) memberIds.push(r.reporterUserId);
          if (r?.reportedUserId) memberIds.push(r.reportedUserId);
        }
        await fetchBulkMembers(memberIds);
      } catch (error) {
        if (!active) return;
        loadError = error instanceof Error ? error.message : 'Failed to load case';
      } finally {
        if (active) loading = false;
      }
    })();
    return () => {
      active = false;
    };
  });

  $effect(() => {
    if (!evidenceModalOpen) viewingEvidence = null;
  });

  function caseStatusVariant(status: string | undefined | null) {
    const s = String(status ?? '').toLowerCase();
    if (s === 'new') return 'info' as const;
    if (s === 'open') return 'success' as const;
    return 'muted' as const;
  }

  function reportStatusVariant(status: string | undefined | null) {
    const s = String(status ?? '').toLowerCase();
    if (s === 'new') return 'info' as const;
    if (s === 'in_review') return 'warning' as const;
    if (s === 'resolved') return 'success' as const;
    return 'muted' as const;
  }

  const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
  const thClass = 'h-9 px-4 text-left text-xs font-medium text-muted-foreground';
</script>

<Page>
  <PageToolbar>
    <Button variant="ghost" size="sm" onclick={() => goto(`/u/${data.serverId}/moderation`)}>
      <ArrowLeft class="mr-2 h-4 w-4" />
      Moderation
    </Button>
    {#if item}
      <span class="font-mono text-[0.8125rem] font-medium tabular-nums">#{item.caseNumber}</span>
      <Badge variant={caseStatusVariant(item.status)}>{toTitleCaseLabel(item.status)}</Badge>
      <Badge variant="outline">{toTitleCaseLabel(item.type)}</Badge>
      <Badge variant="outline">{toTitleCaseLabel(item.priority)}</Badge>
      {#if item.caseChannelId}
        <Badge variant="outline">Case channel: {channelLabel(item.caseChannelId)}</Badge>
      {/if}
    {/if}
    {#snippet actions()}
      {#if item}
        {#if item.status !== 'closed'}
          <Button size="sm" variant="outline" disabled={closing} onclick={closeCase}>Close case</Button>
          <Button size="sm" variant="destructive" disabled={deleting} onclick={deleteCase}>Delete case</Button>
        {:else}
          <Badge variant="muted">Archived</Badge>
        {/if}
      {/if}
    {/snippet}
  </PageToolbar>

  {#if loading}
    <PageBody width="full" flush>
      <PageState variant="loading" skeleton="cards" />
    </PageBody>
  {:else if loadError && !item}
    <PageBody width="full" flush>
      <PageState variant="error" title="Case unavailable" message={loadError} />
    </PageBody>
  {:else if !item}
    <PageBody width="full" flush>
      <PageState variant="empty" title="Case not found" />
    </PageBody>
  {:else}
    <PageBody width="wide">
      {#if loadError}
        <Callout variant="danger">{loadError}</Callout>
      {/if}

      {#if item.summary}
        <p class="whitespace-pre-wrap break-words text-sm">{item.summary}</p>
      {/if}

      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        <div class="min-w-0 space-y-6">
          {#if reportsOnCase.length > 0}
            <Panel title="Reports on this case" bodyClass="p-0">
              <Table.Root>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>Report</Table.Head>
                    <Table.Head>Status</Table.Head>
                    <Table.Head>Category</Table.Head>
                    <Table.Head>Reporter</Table.Head>
                    <Table.Head>Target</Table.Head>
                    <Table.Head class="text-right">Open</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {#each reportsOnCase as rep (rep.snowflakeID)}
                    <Table.Row>
                      <Table.Cell class="font-mono text-[0.8125rem] text-muted-foreground" title={rep.snowflakeID}>
                        …{String(rep.snowflakeID ?? '').slice(-8)}
                      </Table.Cell>
                      <Table.Cell>
                        <Badge variant={reportStatusVariant(rep.status)}>{toTitleCaseLabel(rep.status)}</Badge>
                      </Table.Cell>
                      <Table.Cell>{rep.category ?? 'other'}</Table.Cell>
                      <Table.Cell class="max-w-[200px]">
                        <MemberWithAvatar
                          userId={rep.reporterUserId}
                          member={rep.reporterUserId ? memberMap[rep.reporterUserId] : null}
                          fallbackDisplay={rep.reporterDisplayName}
                        />
                      </Table.Cell>
                      <Table.Cell class="max-w-[200px]">
                        <MemberWithAvatar
                          userId={rep.reportedUserId}
                          member={rep.reportedUserId ? memberMap[rep.reportedUserId] : null}
                          fallbackDisplay={rep.reportedDisplayName}
                          whenEmpty="No target"
                        />
                      </Table.Cell>
                      <Table.Cell class="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onclick={() => goto(`/u/${data.serverId}/moderation/reports/${rep.snowflakeID}`)}
                        >
                          View
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  {/each}
                </Table.Body>
              </Table.Root>
            </Panel>
          {/if}

          <Panel title="Evidence" bodyClass="p-0">
            <div class="space-y-3 border-b border-border p-4">
              <p class="text-xs text-muted-foreground">
                To attach a Discord message, use
                <a
                  class="text-primary underline underline-offset-4"
                  href={`/u/${data.serverId}/moderation/messages`}>Message Explorer</a>
                and choose “attach to case”.
              </p>
              <div class="grid gap-3 md:grid-cols-2">
                <div class="space-y-2 md:col-span-2">
                  <Label for="sourceType">Type</Label>
                  <select
                    id="sourceType"
                    class="{selectClass} max-w-md"
                    bind:value={evidenceState.sourceType}
                    onchange={() => {
                      syncEvidenceFieldsForType();
                    }}
                  >
                    <option value="manual_note">Manual note</option>
                    <option value="screenshot_url">Screenshot / image URL</option>
                  </select>
                </div>

                {#if evidenceState.sourceType === 'manual_note'}
                  <div class="space-y-2 md:col-span-2">
                    <Label for="contentText">Note</Label>
                    <Textarea
                      id="contentText"
                      class="min-h-[100px]"
                      bind:value={evidenceState.contentText}
                      placeholder="What should other moderators know?"
                    />
                  </div>
                {:else if evidenceState.sourceType === 'screenshot_url'}
                  <div class="space-y-2 md:col-span-2">
                    <Label for="shotUrl">Image URL</Label>
                    <Input id="shotUrl" bind:value={evidenceState.contentText} placeholder="https://…" />
                  </div>
                  <div class="space-y-2 md:col-span-2">
                    <ImageUploadZone
                      endpoint="moderationEvidenceMedia"
                      compact
                      hint="Or upload an image — the URL is filled in automatically."
                      label="Drop screenshot here or click to upload"
                      onComplete={(files) => {
                        const first = files[0];
                        if (first?.ufsUrl) evidenceState.contentText = first.ufsUrl;
                      }}
                      onError={(msg) => {
                        toast.error(msg);
                      }}
                    />
                  </div>
                {/if}
              </div>
              <div class="flex items-center gap-2">
                <Button size="sm" disabled={evidencePending} onclick={submitEvidence}>
                  {evidencePending ? 'Attaching...' : 'Add evidence'}
                </Button>
              </div>
            </div>
            <Table.Root>
              <Table.Header>
                <Table.Row>
                  <Table.Head>Type</Table.Head>
                  <Table.Head>Summary</Table.Head>
                  <Table.Head>Captured</Table.Head>
                  <Table.Head class="text-right">Actions</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {#if evidence.length === 0}
                  <Table.Row><Table.Cell colspan={4} class="py-6 text-center text-sm text-muted-foreground">No evidence attached.</Table.Cell></Table.Row>
                {:else}
                  {#each evidence as ev (ev.snowflakeID ?? ev.id)}
                    <Table.Row>
                      <Table.Cell class="whitespace-nowrap">{ev.sourceType}</Table.Cell>
                      <Table.Cell class="max-w-[280px] truncate">{evidenceRowSummary(ev)}</Table.Cell>
                      <Table.Cell class="whitespace-nowrap text-sm tabular-nums text-muted-foreground">
                        {ev.capturedAt ? new Date(ev.capturedAt).toLocaleString() : '—'}
                      </Table.Cell>
                      <Table.Cell class="text-right">
                        <Button size="sm" variant="outline" class="mr-1" onclick={() => openEvidenceDialog(ev)}>View</Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          class="text-danger hover:text-danger"
                          disabled={evidenceDeleting}
                          onclick={() => deleteEvidenceRow(ev)}
                        >
                          Remove
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  {/each}
                {/if}
              </Table.Body>
            </Table.Root>
          </Panel>

          <Panel title="Actions" bodyClass="p-0">
            <Table.Root>
              <Table.Header>
                <Table.Row>
                  <Table.Head>Type</Table.Head>
                  <Table.Head>Actor</Table.Head>
                  <Table.Head>Target</Table.Head>
                  <Table.Head>Details</Table.Head>
                  <Table.Head>Result</Table.Head>
                  <Table.Head>Executed</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {#if !Array.isArray(actions) || actions.length === 0}
                  <Table.Row><Table.Cell colspan={6} class="py-6 text-center text-sm text-muted-foreground">No actions yet.</Table.Cell></Table.Row>
                {:else}
                  {#each actions as row}
                    {@const actionDetails = formatModerationActionDetails(row, channelLabel)}
                    <Table.Row>
                      <Table.Cell class="whitespace-nowrap">{humanizeModerationActionType(row.actionType)}</Table.Cell>
                      <Table.Cell class="max-w-[200px]">
                        <MemberWithAvatar
                          userId={row.actorUserId}
                          member={row.actorUserId ? memberMap[row.actorUserId] : null}
                          whenEmpty="Unknown"
                        />
                      </Table.Cell>
                      <Table.Cell class="max-w-[200px]">
                        <MemberWithAvatar
                          userId={row.targetUserId}
                          member={row.targetUserId ? memberMap[row.targetUserId] : null}
                          whenEmpty="—"
                        />
                      </Table.Cell>
                      <Table.Cell class="max-w-[min(420px,55vw)] text-xs text-muted-foreground">
                        <span class="line-clamp-3" title={actionDetails}>{actionDetails}</span>
                      </Table.Cell>
                      <Table.Cell>
                        {#if row.discordSuccess}
                          <Badge variant="success">Success</Badge>
                        {:else}
                          <Badge variant="danger">Failed</Badge>
                        {/if}
                      </Table.Cell>
                      <Table.Cell class="whitespace-nowrap tabular-nums">{row.executedAt ? new Date(row.executedAt).toLocaleString() : 'n/a'}</Table.Cell>
                    </Table.Row>
                  {/each}
                {/if}
              </Table.Body>
            </Table.Root>
          </Panel>
        </div>

        <div class="min-w-0 space-y-6">
          {#if subjectIds.length > 0}
            <Panel title={`Subject${subjectIds.length > 1 ? 's' : ''}`} bodyClass="space-y-3 p-4">
              {#each subjectIds as uid (uid)}
                <div class="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/20 px-3 py-2">
                  <MemberWithAvatar userId={uid} member={memberMap[uid]} subtitle={uid} size="md" />
                  <Button
                    size="sm"
                    variant="outline"
                    onclick={() =>
                      goto(`/u/${data.serverId}/members/${encodeURIComponent(uid)}?tab=moderation`)}
                  >
                    Member history
                  </Button>
                </div>
              {/each}
            </Panel>
          {/if}

          <Panel title="Take action" bodyClass="space-y-3 p-4">
            <p class="text-xs text-muted-foreground">{takeActionDescription}</p>
            <div class="grid gap-3">
              <div class="space-y-2">
                <Label for="actionType">Action</Label>
                <select id="actionType" class={selectClass} bind:value={actionState.actionType}>
                  <option value="warn">Warn</option>
                  <option value="note">Note</option>
                  <option value="timeout">Timeout</option>
                  <option value="kick">Kick</option>
                  <option value="ban">Ban</option>
                  <option value="unban">Unban</option>
                  <option value="delete_message">Delete message</option>
                </select>
              </div>
              <div class="space-y-2">
                <Label for="targetUserId">Target user</Label>
                <DiscordEntityPicker
                  id="targetUserId"
                  kind="member"
                  options={userOptions}
                  bind:value={actionState.targetUserId}
                  placeholder="Select target user"
                  searchPlaceholder="Filter user"
                  emptyLabel="No users"
                />
              </div>
              {#if actionState.actionType === 'timeout'}
                <div class="space-y-2">
                  <Label for="durationMinutes">Duration (minutes)</Label>
                  <Input id="durationMinutes" type="number" class="tabular-nums" bind:value={actionState.durationMinutes} min="1" max="40320" />
                </div>
              {/if}
              {#if actionState.actionType === 'ban' || actionState.actionType === 'delete_message'}
                <div class="space-y-2">
                  <Label for="deleteDays">Delete message days</Label>
                  <Input id="deleteDays" type="number" class="tabular-nums" bind:value={actionState.deleteMessageDays} min="0" max="7" />
                </div>
              {/if}
              {#if actionState.actionType === 'delete_message'}
                <div class="space-y-2">
                  <Label for="targetChannelId">Target channel</Label>
                  <DiscordEntityPicker
                    id="targetChannelId"
                    kind="channel"
                    options={channelOptions}
                    bind:value={actionState.targetChannelId}
                    placeholder="Select channel"
                    searchPlaceholder="Filter channel"
                    emptyLabel="No channels"
                  />
                </div>
                <div class="space-y-2">
                  <Label for="targetMessageId">Target message ID</Label>
                  <Input id="targetMessageId" class="font-mono text-[0.8125rem]" bind:value={actionState.targetMessageId} placeholder="Discord message id" />
                </div>
              {/if}
            </div>
            <div class="space-y-2">
              <Label for="actionReason">
                Reason
                {#if modConfig?.requireReason}<span class="text-danger">*</span>{/if}
              </Label>
              <Input id="actionReason" bind:value={actionState.reason} placeholder={reasonPlaceholder} />
            </div>
            <Button size="sm" disabled={actionPending} onclick={submitAction}>
              {actionPending ? 'Submitting...' : 'Execute action'}
            </Button>
          </Panel>

          {#if linkableReports.length > 0}
            <Panel title="Attach a report" bodyClass="space-y-3 p-4">
              <p class="text-xs text-muted-foreground">
                If the report references a message, it is added as evidence when not already on the case.
              </p>
              <div class="space-y-1">
                <Label for="pickReport">Report</Label>
                <select id="pickReport" class={selectClass} bind:value={attachReportId}>
                  <option value="">Select report…</option>
                  {#each linkableReports as rep (rep.snowflakeID)}
                    <option value={String(rep.snowflakeID)}>
                      …{String(rep.snowflakeID ?? '').slice(-8)} — {rep.category ?? 'other'} ({rep.status})
                    </option>
                  {/each}
                </select>
              </div>
              <div class="space-y-1">
                <Label for="attachRepNote">Note (optional)</Label>
                <Input id="attachRepNote" bind:value={attachReportNote} placeholder="Why it belongs on this case" />
              </div>
              <Button size="sm" disabled={reportAttachPending} onclick={() => attachReportToThisCase()}>
                {reportAttachPending ? 'Attaching…' : 'Attach to case'}
              </Button>
            </Panel>
          {/if}
        </div>
      </div>
    </PageBody>
  {/if}
</Page>

<Dialog.Root bind:open={evidenceModalOpen}>
  <Dialog.Content class="max-h-[85vh] max-w-lg overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title>Evidence</Dialog.Title>
      <Dialog.Description>
        {viewingEvidence?.sourceType ?? ''} · {viewingEvidence?.capturedAt
          ? new Date(viewingEvidence.capturedAt).toLocaleString()
          : ''}
      </Dialog.Description>
    </Dialog.Header>
    {#if viewingEvidence}
      <div class="space-y-3 text-sm">
        {#if viewingEvidence.jumpUrl}
          <div>
            <div class="text-xs font-medium text-muted-foreground">Jump link</div>
            <a class="break-all text-primary underline" href={viewingEvidence.jumpUrl} target="_blank" rel="noreferrer"
              >Open in Discord</a
            >
          </div>
        {/if}
        {#if viewingEvidence.messageId}
          <div>
            <div class="text-xs font-medium text-muted-foreground">Message ID</div>
            <div class="break-all font-mono text-xs">{viewingEvidence.messageId}</div>
          </div>
        {/if}
        {#if viewingEvidence.channelId}
          <div>
            <div class="text-xs font-medium text-muted-foreground">Channel</div>
            <div>{channelLabel(viewingEvidence.channelId)}</div>
          </div>
        {/if}
        {#if viewingEvidence.userId}
          <div>
            <div class="mb-1 text-xs font-medium text-muted-foreground">Message author</div>
            <MemberWithAvatar
              userId={viewingEvidence.userId}
              member={memberMap[viewingEvidence.userId]}
            />
          </div>
        {/if}
        {#if viewingEvidence.contentText}
          <div>
            <div class="text-xs font-medium text-muted-foreground">Content / URL</div>
            {#if isProbablyImageUrl(viewingEvidence.contentText)}
              <a class="mb-2 block break-all text-xs text-primary underline" href={viewingEvidence.contentText} target="_blank" rel="noreferrer"
                >{viewingEvidence.contentText}</a
              >
              <img
                src={viewingEvidence.contentText}
                alt="Evidence"
                class="max-h-64 max-w-full rounded-md border object-contain"
              />
            {:else}
              <p class="whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-2">{viewingEvidence.contentText}</p>
            {/if}
          </div>
        {/if}
        {#if viewingEvidence.payload && typeof viewingEvidence.payload === 'object' && viewingEvidence.payload.contentRaw}
          <div>
            <div class="text-xs font-medium text-muted-foreground">Indexed message text</div>
            <p class="whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-2">{String(viewingEvidence.payload.contentRaw)}</p>
          </div>
        {/if}
      </div>
      <Dialog.Footer class="gap-2 sm:justify-between">
        <Button variant="destructive" disabled={evidenceDeleting} onclick={() => deleteEvidenceRow(viewingEvidence)}>
          Remove evidence
        </Button>
        <Button type="button" variant="outline" onclick={() => (evidenceModalOpen = false)}>Close</Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
