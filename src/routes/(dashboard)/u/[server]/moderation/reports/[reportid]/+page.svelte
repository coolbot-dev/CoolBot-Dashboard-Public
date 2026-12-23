<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import { Callout, Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { ArrowLeft } from 'lucide-svelte';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { goto } from '$app/navigation';
  import { moderationRealtime } from '$lib/client/moderationRealtime';
  import { toTitleCaseLabel } from '$lib/moderation/displayLabels';
  import MemberWithAvatar from '$lib/components/moderation/MemberWithAvatar.svelte';
  import { filterMemberIdsNeedingBulkProfile, mergeBulkMemberProfileResponse } from '$lib/moderation/memberHydration';

  let { data }: { data: PageData } = $props();
  let item = $state<any>(data.item ?? null);
  let triageReason = $state('');
  let pending = $state<'none' | 'in_review' | 'resolved' | 'dismissed' | 'case'>('none');
  let loadError = $state<string | null>(data.loadError ?? null);
  let loading = $state(!data.item && !data.loadError);
  let memberMap = $state<Record<string, any>>((data.memberMap ?? {}) as Record<string, any>);
  let indexedMessage = $state<any | null>(null);
  let messageLoadError = $state<string | null>(null);

  function isImageUrl(url: string) {
    const u = url.toLowerCase();
    return /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(u) || u.includes('cdn.discordapp.com') || u.includes('media.discordapp.net');
  }

  async function triageReport(status: 'in_review' | 'resolved' | 'dismissed') {
    if (!item) return;
    pending = status;
    try {
      const response = await moderationRealtime.updateReport(data.serverId, data.reportId, {
        status,
        triageReason: triageReason.trim() || undefined
      });
      item = response?.item ?? item;
      toast.success('Report updated');
    } catch (error) {
      toast.fail(error, 'Failed to triage report');
    } finally {
      pending = 'none';
    }
  }

  async function createCaseFromReport() {
    if (!item) return;
    pending = 'case';
    try {
      const title = `Report: ${item.category ?? 'other'}`;
      const caseResponse = await moderationRealtime.createCaseFromReport(data.serverId, data.reportId, { title });
      const caseId = caseResponse?.item?.snowflakeID;
      if (!caseId) {
        toast.warning('Case created, but response did not include case id.');
        pending = 'none';
        return;
      }
      const report = await moderationRealtime.getReport(data.serverId, data.reportId);
      item = report?.item ?? item;
      await goto(`/u/${data.serverId}/moderation/cases/${caseId}`);
    } catch (error) {
      toast.fail(error, 'Failed to create case from report');
      pending = 'none';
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
      /* optional */
    }
  }

  onMount(() => {
    let active = true;
    (async () => {
      try {
        const context = await moderationRealtime.getContext(data.serverId);
        if (!active) return;
        const nextMemberMap = (context?.memberMap ?? {}) as Record<string, any>;
        if (Object.keys(nextMemberMap).length > 0) memberMap = { ...memberMap, ...nextMemberMap };

        const report = await moderationRealtime.getReport(data.serverId, data.reportId);
        if (!active) return;
        item = report?.item ?? null;

        if (item?.messageId) {
          try {
            const msgRes = await moderationRealtime.getMessage(data.serverId, item.messageId);
            indexedMessage = msgRes?.item ?? null;
            messageLoadError = null;
          } catch (e) {
            indexedMessage = null;
            messageLoadError =
              e instanceof Error ? e.message : 'Message is not in the indexed history (jump link still works).';
          }
        } else {
          indexedMessage = null;
          messageLoadError = null;
        }

        const ids = [item?.reporterUserId, item?.reportedUserId, item?.triagedByUserId].filter(Boolean) as string[];
        await fetchBulkMembers(ids);
      } catch (error) {
        if (!active) return;
        loadError = error instanceof Error ? error.message : 'Failed to load report';
      } finally {
        if (active) loading = false;
      }
    })();
    return () => {
      active = false;
    };
  });
  function reportStatusVariant(status: string | undefined | null) {
    const s = String(status ?? '').toLowerCase();
    if (s === 'new') return 'info' as const;
    if (s === 'in_review') return 'warning' as const;
    if (s === 'resolved') return 'success' as const;
    return 'muted' as const;
  }
</script>

<Page>
  <PageToolbar>
    <Button variant="ghost" size="sm" onclick={() => goto(`/u/${data.serverId}/moderation/reports`)}>
      <ArrowLeft class="mr-2 h-4 w-4" />
      Reports
    </Button>
    {#if item}
      <Badge variant={reportStatusVariant(item.status)}>{toTitleCaseLabel(item.status)}</Badge>
      <span class="text-sm text-muted-foreground">{toTitleCaseLabel(item.category ?? 'other')}</span>
      {#if item.caseId}
        <Badge variant="outline">
          Case: <a class="ml-1 underline" href="/u/{data.serverId}/moderation/cases/{item.caseId}">open</a>
        </Badge>
      {/if}
    {/if}
    {#snippet actions()}
      {#if item}
        <Button size="sm" variant="outline" disabled={pending !== 'none'} onclick={() => triageReport('in_review')}>Mark in review</Button>
        <Button size="sm" variant="outline" disabled={pending !== 'none'} onclick={() => triageReport('dismissed')}>Dismiss</Button>
        <Button size="sm" variant="outline" disabled={pending !== 'none'} onclick={() => triageReport('resolved')}>Resolve</Button>
        <Button size="sm" disabled={pending !== 'none'} onclick={createCaseFromReport}>Create case from report</Button>
      {/if}
    {/snippet}
  </PageToolbar>

  {#if loading}
    <PageBody width="full" flush>
      <PageState variant="loading" skeleton="cards" />
    </PageBody>
  {:else if loadError && !item}
    <PageBody width="full" flush>
      <PageState variant="error" title="Report unavailable" message={loadError} />
    </PageBody>
  {:else if !item}
    <PageBody width="full" flush>
      <PageState variant="empty" title="Report not found" />
    </PageBody>
  {:else}
    <PageBody width="wide">
      {#if loadError}
        <Callout variant="danger">{loadError}</Callout>
      {/if}

      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
        <div class="min-w-0 space-y-6">
          <div>
            <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Reporter description</p>
            <p class="mt-2 whitespace-pre-wrap break-words text-sm">{item.description || '—'}</p>
          </div>

          {#if item.messageJumpUrl || item.messageId}
            <Panel title="Reported message" bodyClass="space-y-2 p-4 text-sm">
              {#if item.messageJumpUrl}
                <a class="inline-block text-primary underline" href={item.messageJumpUrl} target="_blank" rel="noreferrer"
                  >Open in Discord</a
                >
              {/if}
              {#if item.messageId}
                <div class="font-mono text-[0.8125rem] text-muted-foreground">Message ID: {item.messageId}</div>
              {/if}
              {#if messageLoadError && !indexedMessage}
                <p class="text-xs text-muted-foreground">{messageLoadError}</p>
              {/if}
              {#if indexedMessage}
                <div class="space-y-2">
                  <p class="whitespace-pre-wrap break-words text-foreground">{indexedMessage.contentRaw || '(empty)'}</p>
                  {#if Array.isArray(indexedMessage.attachments) && indexedMessage.attachments.length > 0}
                    <div class="flex flex-wrap gap-2">
                      {#each indexedMessage.attachments as att}
                        {#if att?.url && isImageUrl(att.url)}
                          <a href={att.url} target="_blank" rel="noreferrer" class="block">
                            <img src={att.url} alt={att.fileName ?? ''} class="max-h-48 max-w-full rounded border object-contain" />
                          </a>
                        {:else if att?.url}
                          <a class="text-xs text-primary underline" href={att.url} target="_blank" rel="noreferrer">{att.fileName ?? att.url}</a>
                        {/if}
                      {/each}
                    </div>
                  {/if}
                </div>
              {/if}
            </Panel>
          {/if}

          {#if Array.isArray(item.attachmentUrls) && item.attachmentUrls.length > 0}
            <Panel title="Attachments captured with report" bodyClass="flex flex-wrap gap-2 p-4 text-sm">
              {#each item.attachmentUrls as url}
                {#if typeof url === 'string' && isImageUrl(url)}
                  <a href={url} target="_blank" rel="noreferrer" class="block">
                    <img src={url} alt="" class="max-h-48 max-w-full rounded border object-contain" />
                  </a>
                {:else if typeof url === 'string'}
                  <a class="break-all text-xs text-primary underline" href={url} target="_blank" rel="noreferrer">{url}</a>
                {/if}
              {/each}
            </Panel>
          {/if}
        </div>

        <div class="min-w-0 space-y-6">
          <Panel title="People" bodyClass="space-y-4 p-4 text-sm">
            <div>
              <div class="mb-1 text-xs text-muted-foreground">Reporter</div>
              <MemberWithAvatar
                userId={item.reporterUserId}
                member={item.reporterUserId ? memberMap[item.reporterUserId] : null}
                fallbackDisplay={item.reporterDisplayName}
              />
            </div>
            <div>
              <div class="mb-1 text-xs text-muted-foreground">Target</div>
              <MemberWithAvatar
                userId={item.reportedUserId}
                member={item.reportedUserId ? memberMap[item.reportedUserId] : null}
                fallbackDisplay={item.reportedDisplayName}
                whenEmpty="No target"
              />
            </div>
            <div>
              <div class="mb-1 text-xs text-muted-foreground">Triaged by</div>
              {#if item.triagedByUserId}
                <MemberWithAvatar userId={item.triagedByUserId} member={memberMap[item.triagedByUserId]} />
              {:else}
                <div>Not triaged yet</div>
              {/if}
            </div>
            <div>
              <div class="text-xs text-muted-foreground">Reported at</div>
              <div class="tabular-nums">{item.createdAt ? new Date(item.createdAt).toLocaleString() : 'n/a'}</div>
            </div>
          </Panel>

          <Panel title="Triage" bodyClass="space-y-2 p-4">
            <Label for="triageReason">Triage note</Label>
            <Input id="triageReason" bind:value={triageReason} placeholder="Optional triage reason or summary" />
          </Panel>
        </div>
      </div>
    </PageBody>
  {/if}
</Page>
