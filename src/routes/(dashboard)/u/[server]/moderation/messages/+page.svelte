<script lang="ts">
  import type { PageData } from './$types';
  import * as Table from '$lib/components/ui/table';
  import { Badge } from '$lib/components/ui/badge';
  import { Input } from '$lib/components/ui/input';
  import StatusBadge from '$lib/components/ui/status-badge.svelte';
  import { Callout, Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import DiscordEntityPicker, { type DiscordEntityOption } from '$lib/components/ui/DiscordEntityPicker.svelte';
  import { goto } from '$app/navigation';
  import { moderationRealtime } from '$lib/client/moderationRealtime';
  import { moderationStore } from '$lib/stores/moderationStore';
  import { Button } from '$lib/components/ui/button';
  import * as Dialog from '$lib/components/ui/dialog';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import MemberWithAvatar from '$lib/components/moderation/MemberWithAvatar.svelte';
  import { filterMemberIdsNeedingBulkProfile, mergeBulkMemberProfileResponse } from '$lib/moderation/memberHydration';

  let { data }: { data: PageData } = $props();
  let searchText = $state(String(data.queryState?.q ?? ''));
  let statusFilter = $state<'all' | 'active' | 'deleted'>(
    (data.queryState?.status === 'active' || data.queryState?.status === 'deleted' || data.queryState?.status === 'all')
      ? data.queryState.status
      : 'all'
  );
  let selectedUserId = $state(String(data.queryState?.user ?? ''));
  let selectedChannelId = $state(String(data.queryState?.channel ?? ''));
  let loadError = $state<string | null>(data.loadError ?? null);
  let loading = $state(true);
  let memberMap = $state<Record<string, any>>((data.memberMap ?? {}) as Record<string, any>);
  let channelMap = $state<Record<string, string>>((data.channelMap ?? {}) as Record<string, string>);
  let caseOptions = $state<any[]>([]);
  let selectedRow = $state<any | null>(null);
  let attachCaseOpen = $state(false);
  let attachCaseRow = $state<any | null>(null);
  let attachCaseChosenId = $state('');
  let evidencePendingByMessageId = $state<Record<string, boolean>>({});
  const guildState = $derived($moderationStore[data.serverId] ?? { messages: [] });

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

  function messageTimestampMs(row: any): number | null {
    const raw = row?.timeCreated ?? row?.time_created ?? row?.createdAt;
    if (raw == null || raw === '') return null;
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
  }

  function formatMessageTime(row: any): string {
    const ms = messageTimestampMs(row);
    if (ms == null) return 'n/a';
    return new Date(ms).toLocaleString();
  }

  /** JDA `Emoji.toString()` legacy rows; new rows use `getFormatted()`. */
  function displayReactionEmoji(reaction: any): string {
    const raw = String(reaction?.emoji ?? '');
    if (!raw) return '?';
    if (raw.includes('UnicodeEmoji(')) {
      const inner = raw.match(/UnicodeEmoji\(codepoints=([^)]+)\)/)?.[1];
      if (!inner) return raw;
      const matches = inner.match(/U\+[0-9A-Fa-f]+/gi);
      if (!matches?.length) return raw;
      try {
        return matches
          .map((p) => String.fromCodePoint(parseInt(p.replace(/^U\+/i, ''), 16)))
          .join('');
      } catch {
        return raw;
      }
    }
    const custom = raw.match(/CustomEmoji:([^(]+)\(id=(\d+)\)/);
    if (custom) {
      const name = custom[1].trim();
      const id = custom[2];
      return `<:${name}:${id}>`;
    }
    return raw;
  }

  function reactionTooltipLines(reaction: any): string {
    const ids = Array.isArray(reaction?.reactorUserIds) ? reaction.reactorUserIds.filter(Boolean) : [];
    if (ids.length === 0) {
      return 'Who reacted is not stored for this row yet. It will appear after the message is re-indexed from Discord.';
    }
    return ids.map((id: string) => memberLabel(id)).join('\n');
  }

  /** Length beyond which we assume CSS ellipsis applies and show a rich tooltip. */
  const CHANNEL_TRUNC_HINT = 22;
  const MESSAGE_TRUNC_HINT = 72;
  const ATTACH_TRUNC_HINT = 28;
  const AUTHOR_LABEL_TRUNC_HINT = 28;

  function openAttachCaseDialog(row: any) {
    attachCaseRow = row;
    attachCaseChosenId = caseOptions[0] ? String(caseOptions[0].snowflakeID ?? '') : '';
    attachCaseOpen = true;
  }

  async function confirmAttachCase() {
    if (!attachCaseRow || !attachCaseChosenId) return;
    await addToCase(attachCaseRow, attachCaseChosenId);
    attachCaseOpen = false;
    attachCaseRow = null;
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
    Object.entries((channelMap ?? {}) as Record<string, string>).map(([id, name]: [string, string]) => ({
      id,
      label: String(name || 'Unknown channel'),
      subtitle: `#${String(name || 'unknown')}`,
      kind: 'channel'
    }))
  );

  async function applyFilters() {
    const query = new URLSearchParams();
    if (searchText.trim()) query.set('q', searchText.trim());
    if (selectedUserId) query.set('user', selectedUserId);
    if (selectedChannelId) query.set('channel', selectedChannelId);
    if (statusFilter !== 'all') query.set('status', statusFilter);
    await goto(`/u/${data.serverId}/moderation/messages${query.toString() ? `?${query.toString()}` : ''}`);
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
      // Best-effort member enrichment only.
    }
  }

  async function addToCase(row: any, caseId: string) {
    if (!caseId || !row?.snowflakeID) return;
    const messageId = String(row.snowflakeID);
    evidencePendingByMessageId = { ...evidencePendingByMessageId, [messageId]: true };
    try {
      const channelId = String(row.channelID ?? row.channelId ?? '');
      await moderationRealtime.attachEvidence(data.serverId, {
        caseId,
        sourceType: 'message_link',
        evidenceSource: 'message-explorer',
        messageId,
        sourceId: messageId,
        channelId: channelId || undefined,
        jumpUrl: row.jumpUrl || undefined,
        contentText: row.contentRaw || undefined
      });
      toast.success('Message added to case');
    } catch (error) {
      toast.fail(error, 'Failed to add message to case');
    } finally {
      evidencePendingByMessageId = { ...evidencePendingByMessageId, [messageId]: false };
    }
  }

  async function loadExplorer() {
    loadError = null;
    loading = true;
    try {
      const qs = data.queryState;
      searchText = String(qs?.q ?? '');
      selectedUserId = String(qs?.user ?? '');
      selectedChannelId = String(qs?.channel ?? '');
      statusFilter =
        qs?.status === 'active' || qs?.status === 'deleted' || qs?.status === 'all' ? (qs.status as any) : 'all';

      const context = await moderationRealtime.getContext(data.serverId);
      const nextMemberMap = (context?.memberMap ?? {}) as Record<string, any>;
      const nextChannelMap = (context?.channelMap ?? {}) as Record<string, string>;
      if (Object.keys(nextMemberMap).length > 0) memberMap = { ...memberMap, ...nextMemberMap };
      if (Object.keys(nextChannelMap).length > 0) channelMap = { ...channelMap, ...nextChannelMap };

      const caseResponse = await moderationRealtime.listCases(data.serverId, 100);
      caseOptions = Array.isArray(caseResponse?.items) ? caseResponse.items : [];

      const payload: Record<string, any> = { limit: 200 };
      if (selectedUserId) payload.authorUserId = selectedUserId;
      if (selectedChannelId) payload.channelId = selectedChannelId;
      if (statusFilter === 'active') payload.deleted = false;
      if (statusFilter === 'deleted') payload.deleted = true;
      if (searchText.trim()) payload.search = searchText.trim();
      const response = await moderationRealtime.searchMessages(data.serverId, payload);
      const rows = Array.isArray(response?.items) ? response.items : [];
      moderationStore.setMessages(data.serverId, rows);
      const authorIds = Array.from(
        new Set(rows.map((row: any) => String(row?.authorID ?? row?.authorUserId ?? '')).filter(Boolean))
      ) as string[];
      const reactorIds: string[] = [];
      for (const row of rows) {
        for (const reaction of (row as any).reactions ?? []) {
          for (const id of reaction.reactorUserIds ?? []) {
            if (id) reactorIds.push(String(id));
          }
        }
      }
      const toHydrate = filterMemberIdsNeedingBulkProfile(memberMap, [...authorIds, ...reactorIds]);
      if (toHydrate.length > 0) {
        await fetchBulkMembers(toHydrate);
      }
    } catch (error) {
      loadError = error instanceof Error ? error.message : 'Failed to load messages';
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    data.queryState;
    data.serverId;
    void loadExplorer();
  });
</script>

<svelte:head>
  <title>Message explorer</title>
</svelte:head>

<Tooltip.Provider>
  <Page>
    <PageToolbar>
      <Input class="h-8 w-64" bind:value={searchText} placeholder="Search message text, user, channel" aria-label="Search messages" />
      <div class="w-48">
        <DiscordEntityPicker
          kind="member"
          options={userOptions}
          bind:value={selectedUserId}
          placeholder="All users"
          searchPlaceholder="Filter user"
          emptyLabel="No users"
        />
      </div>
      <div class="w-48">
        <DiscordEntityPicker
          kind="channel"
          options={channelOptions}
          bind:value={selectedChannelId}
          placeholder="All channels"
          searchPlaceholder="Filter channel"
          emptyLabel="No channels"
        />
      </div>
      <select
        class="h-8 rounded-md border border-input bg-background px-2 text-sm"
        aria-label="Status"
        bind:value={statusFilter}
      >
        <option value="all">All statuses</option>
        <option value="active">Active only</option>
        <option value="deleted">Deleted only</option>
      </select>
      {#snippet actions()}
        <Button size="sm" variant="outline" onclick={applyFilters}>Apply filters</Button>
      {/snippet}
    </PageToolbar>

    <PageBody width="full" flush>
      {#if loadError && (guildState.messages ?? []).length === 0}
        <PageState variant="error" title="Could not load messages" message={loadError} onRetry={() => void loadExplorer()} />
      {:else if loading && (guildState.messages ?? []).length === 0}
        <PageState variant="loading" skeleton="table" />
      {:else if (guildState.messages ?? []).length === 0}
        <PageState variant="empty" title="No indexed messages" />
      {:else}
        {#if loadError}
          <div class="p-4 pb-0"><Callout variant="danger">{loadError}</Callout></div>
        {/if}
        <table class="w-full text-sm">
          <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
            <Table.Row>
              <Table.Head class="h-9 min-w-[12rem]">Author</Table.Head>
              <Table.Head class="h-9 min-w-[14rem]">Message</Table.Head>
              <Table.Head class="h-9 min-w-[8rem] max-w-[10rem]">Channel</Table.Head>
              <Table.Head class="h-9 min-w-[8rem]">Media</Table.Head>
              <Table.Head class="h-9 min-w-[7rem]">Reactions</Table.Head>
              <Table.Head class="h-9 w-[5.5rem]">Status</Table.Head>
              <Table.Head class="h-9 min-w-[9rem]">Created</Table.Head>
              <Table.Head class="h-9 min-w-[10rem]">Actions</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each guildState.messages as row}
              <Table.Row
                class={selectedRow?.snowflakeID === row.snowflakeID ? 'cursor-pointer bg-muted/50' : 'cursor-pointer hover:bg-muted/50'}
                onclick={() => (selectedRow = row)}
              >
                <Table.Cell class="max-w-[220px] align-top">
                  {#if memberLabel((row as any).authorUserId ?? (row as any).authorID).length > AUTHOR_LABEL_TRUNC_HINT}
                    <Tooltip.Root delayDuration={250}>
                      <Tooltip.Trigger class="block w-full min-w-0 text-left" onclick={(e) => e.stopPropagation()}>
                        <MemberWithAvatar
                          userId={(row as any).authorUserId ?? (row as any).authorID}
                          member={memberMap[String((row as any).authorUserId ?? (row as any).authorID ?? '')]}
                          imageUrlOverride={(row as any).authorAvatarUrl}
                        />
                      </Tooltip.Trigger>
                      <Tooltip.Content side="top" class="max-w-sm text-left text-xs">
                        {memberLabel((row as any).authorUserId ?? (row as any).authorID)}
                      </Tooltip.Content>
                    </Tooltip.Root>
                  {:else}
                    <MemberWithAvatar
                      userId={(row as any).authorUserId ?? (row as any).authorID}
                      member={memberMap[String((row as any).authorUserId ?? (row as any).authorID ?? '')]}
                      imageUrlOverride={(row as any).authorAvatarUrl}
                    />
                  {/if}
                </Table.Cell>
                <Table.Cell class="max-w-[min(24rem,40vw)] align-top">
                  {#if String(row.contentRaw || '').length > MESSAGE_TRUNC_HINT}
                    <Tooltip.Root delayDuration={250}>
                      <Tooltip.Trigger class="block w-full min-w-0 text-left" onclick={(e) => e.stopPropagation()}>
                        <div class="truncate">{row.contentRaw || '(no content)'}</div>
                      </Tooltip.Trigger>
                      <Tooltip.Content side="top" class="max-w-md whitespace-pre-wrap break-words text-left text-xs">
                        {row.contentRaw || '(no content)'}
                      </Tooltip.Content>
                    </Tooltip.Root>
                  {:else}
                    <div class="truncate">{row.contentRaw || '(no content)'}</div>
                  {/if}
                </Table.Cell>
                <Table.Cell class="max-w-[10rem] align-top">
                  {#if channelLabel((row as any).channelId ?? (row as any).channelID).length > CHANNEL_TRUNC_HINT}
                    <Tooltip.Root delayDuration={250}>
                      <Tooltip.Trigger class="block w-full min-w-0 text-left" onclick={(e) => e.stopPropagation()}>
                        <span class="block truncate">{channelLabel((row as any).channelId ?? (row as any).channelID)}</span>
                      </Tooltip.Trigger>
                      <Tooltip.Content side="top" class="max-w-xs text-left text-xs">
                        {channelLabel((row as any).channelId ?? (row as any).channelID)}
                      </Tooltip.Content>
                    </Tooltip.Root>
                  {:else}
                    <span class="block truncate">{channelLabel((row as any).channelId ?? (row as any).channelID)}</span>
                  {/if}
                </Table.Cell>
                <Table.Cell class="max-w-[220px] align-top">
                  {#if Array.isArray((row as any).attachments) && (row as any).attachments.length > 0}
                    <ul class="flex max-w-[220px] flex-col gap-0.5 text-xs">
                      {#each (row as any).attachments as att, i}
                        {@const label = String(att?.fileName || `Attachment ${i + 1}`)}
                        <li class="min-w-0">
                          {#if att?.url}
                            {#if label.length > ATTACH_TRUNC_HINT}
                              <Tooltip.Root delayDuration={250}>
                                <Tooltip.Trigger class="block w-full min-w-0 text-left" onclick={(e) => e.stopPropagation()}>
                                  <a
                                    class="block truncate text-primary underline"
                                    href={att.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    onclick={(e) => e.stopPropagation()}
                                  >
                                    {label}
                                  </a>
                                </Tooltip.Trigger>
                                <Tooltip.Content side="top" class="max-w-xs break-all text-left text-xs">{label}</Tooltip.Content>
                              </Tooltip.Root>
                            {:else}
                              <a
                                class="text-primary underline"
                                href={att.url}
                                target="_blank"
                                rel="noreferrer"
                                onclick={(e) => e.stopPropagation()}
                              >
                                {label}
                              </a>
                            {/if}
                          {:else}
                            {#if label.length > ATTACH_TRUNC_HINT}
                              <Tooltip.Root delayDuration={250}>
                                <Tooltip.Trigger class="block w-full min-w-0 text-left" onclick={(e) => e.stopPropagation()}>
                                  <span class="block truncate text-muted-foreground">{label}</span>
                                </Tooltip.Trigger>
                                <Tooltip.Content side="top" class="max-w-xs break-all text-left text-xs">{label}</Tooltip.Content>
                              </Tooltip.Root>
                            {:else}
                              <span class="text-muted-foreground">{label}</span>
                            {/if}
                          {/if}
                        </li>
                      {/each}
                    </ul>
                  {:else}
                    <span class="text-xs text-muted-foreground">None</span>
                  {/if}
                </Table.Cell>
                <Table.Cell>
                  {#if Array.isArray((row as any).reactions) && (row as any).reactions.length > 0}
                    <div class="flex max-w-[240px] flex-wrap gap-1">
                      {#each (row as any).reactions as reaction}
                        <Tooltip.Root delayDuration={200}>
                          <Tooltip.Trigger
                            class="inline-flex"
                            onclick={(e) => e.stopPropagation()}
                            onkeydown={(e) => e.stopPropagation()}
                          >
                            <Badge variant="outline" class="cursor-default whitespace-nowrap tabular-nums">
                              <span class="mr-1">{displayReactionEmoji(reaction)}</span>
                              {reaction.count}
                            </Badge>
                          </Tooltip.Trigger>
                          <Tooltip.Content side="top" class="max-w-xs whitespace-pre-line text-left text-xs">
                            {reactionTooltipLines(reaction)}
                          </Tooltip.Content>
                        </Tooltip.Root>
                      {/each}
                    </div>
                  {:else}
                    <span class="text-xs text-muted-foreground">None</span>
                  {/if}
                </Table.Cell>
                <Table.Cell>
                  <StatusBadge status={row.deleted ? 'error' : 'active'} label={row.deleted ? 'Deleted' : 'Active'} />
                </Table.Cell>
                <Table.Cell class="align-top text-xs">
                  <span class="inline-block max-w-[11rem] truncate tabular-nums" title={formatMessageTime(row)}>
                    {formatMessageTime(row)}
                  </span>
                </Table.Cell>
                <Table.Cell>
                  <div class="flex flex-col gap-1 sm:flex-row sm:flex-wrap">
                    {#if !row.deleted && (row as any).jumpUrl}
                      <Button
                        size="sm"
                        variant="ghost"
                        class="h-8 px-2"
                        href={(row as any).jumpUrl}
                        target="_blank"
                        rel="noreferrer"
                        onclick={(e) => e.stopPropagation()}
                      >
                        Open in Discord
                      </Button>
                    {/if}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={caseOptions.length === 0 || Boolean(evidencePendingByMessageId[row.snowflakeID])}
                      onclick={(e) => {
                        e.stopPropagation();
                        openAttachCaseDialog(row);
                      }}
                    >
                      {evidencePendingByMessageId[row.snowflakeID] ? 'Adding...' : 'Add to case'}
                    </Button>
                  </div>
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </table>
      {/if}
    </PageBody>

    {#if selectedRow}
      <div class="max-h-48 shrink-0 overflow-y-auto border-t border-border bg-muted/20 px-4 py-3">
        <p class="mb-1 text-xs font-medium text-muted-foreground">Selected message</p>
        <p class="whitespace-pre-wrap break-words text-sm">{selectedRow.contentRaw || '(no content)'}</p>
        <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
          <div class="text-foreground">
            <MemberWithAvatar
              userId={(selectedRow as any).authorUserId ?? (selectedRow as any).authorID}
              member={memberMap[String((selectedRow as any).authorUserId ?? (selectedRow as any).authorID ?? '')]}
              imageUrlOverride={(selectedRow as any).authorAvatarUrl}
            />
          </div>
          <span>{channelLabel((selectedRow as any).channelId ?? (selectedRow as any).channelID)}</span>
        </div>
      </div>
    {/if}
  </Page>

  <Dialog.Root bind:open={attachCaseOpen}>
    <Dialog.Content class="sm:max-w-md">
      <Dialog.Header>
        <Dialog.Title>Add message to case</Dialog.Title>
        <Dialog.Description>Pick a case to attach this message as evidence.</Dialog.Description>
      </Dialog.Header>
      <div class="space-y-2 py-2">
        <label class="text-xs font-medium text-muted-foreground" for="attach-case-select">Case</label>
        <select
          id="attach-case-select"
          class="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          bind:value={attachCaseChosenId}
        >
          <option value="">Select case</option>
          {#each caseOptions as c}
            <option value={String(c.snowflakeID)}>#{c.caseNumber} — {c.summary || c.title || 'Untitled case'}</option>
          {/each}
        </select>
      </div>
      <Dialog.Footer class="gap-2 sm:justify-end">
        <Button variant="outline" onclick={() => (attachCaseOpen = false)}>Cancel</Button>
        <Button disabled={!attachCaseChosenId || !attachCaseRow} onclick={() => void confirmAttachCase()}>
          Add evidence
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>
</Tooltip.Provider>