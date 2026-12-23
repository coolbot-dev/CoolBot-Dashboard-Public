<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import StatusBadge from '$lib/components/ui/status-badge.svelte';
  import { Callout, Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
  import { ticketsStore, type TicketItem, type TicketMessageItem } from '$lib/stores/ticketsStore';
  import {
    ArrowLeft,
    ArrowRightLeft,
    Clock3,
    Loader2,
    Paperclip,
    Shield,
    User,
    UserPlus,
    UserRoundCheck,
    UserRoundMinus,
    XCircle
  } from 'lucide-svelte';

  type ManagerOption = {
    object_id?: string;
    object_name?: string;
  };

  let { data = {} }: { data?: any } = $props();

  const serverId = $derived($page.params.server || data?.serverId || '');
  const ticketId = $derived($page.params.ticketId || '');
  const basePath = $derived(`/u/${serverId}/tickets`);
  const ticketManagers = $derived((data?.ticketManagers ?? []) as ManagerOption[]);
  const currentUserDiscordId = $derived(data?.currentUserDiscordId ? String(data.currentUserDiscordId) : '');

  let ticket = $state<TicketItem | null>(null);
  let optimisticTicket = $state<TicketItem | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let saving = $state<string | null>(null);
  let requestedKey = $state('');

  let transferUserId = $state('');
  let involveInput = $state('');
  let closeReasonInput = $state('');

  onMount(() => {
    const unsubscribe = ticketsStore.subscribe((state) => {
      const detail = state.details[ticketId];
      if (detail) {
        ticket = detail;
        if (!saving) {
          optimisticTicket = null;
        }
        if ((!closeReasonInput || saving === 'close') && detail.closeReason) {
          closeReasonInput = detail.closeReason;
        }
      }
      if (!saving) {
        error = state.error;
      }
    });
    return unsubscribe;
  });

  $effect(() => {
    const nextKey = serverId && ticketId ? `${serverId}:${ticketId}` : '';
    if (!nextKey) {
      loading = false;
      error = 'Missing server or ticket';
      ticket = null;
      optimisticTicket = null;
      return;
    }
    if (requestedKey === nextKey) {
      return;
    }

    requestedKey = nextKey;
    loading = true;
    error = null;
    optimisticTicket = null;

    void ticketsStore
      .getTicket(serverId, ticketId, true)
      .then((value) => {
        ticket = value;
        if (value?.closeReason) {
          closeReasonInput = value.closeReason;
        }
      })
      .catch((err: unknown) => {
        error = err instanceof Error ? err.message : 'Failed to load ticket';
      })
      .finally(() => {
        loading = false;
      });
  });

  const ticketView = $derived(optimisticTicket ?? ticket);
  const isApplicationTicket = $derived(ticketView?.lifecycleKind === 'application');
  const involvedUsers = $derived(
    Object.entries(ticketView?.users ?? {}).filter(([userId]) => userId !== ticketView?.initatiorID)
  );
  const removableUsers = $derived(
    Object.entries(ticketView?.users ?? {}).filter(([userId]) => userId !== ticketView?.initatiorID)
  );
  const messages = $derived(
    (ticketView?.messages ?? []).slice().sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0))
  );
  const attachmentCount = $derived(
    messages.reduce((total, message) => total + (message.attachments?.length ?? 0), 0)
  );
  const availableTransferManagers = $derived(
    ticketManagers.filter((manager) => manager.object_id && manager.object_id !== ticketView?.handlerID)
  );
  const lastActorName = $derived.by(() => {
    const userId = ticketView?.lastActivityUserId;
    if (!userId || !ticketView) return null;
    if (userId === ticketView.initatiorID) return ticketView.initiatorName ?? 'Requester';
    if (ticketView.handlerID === userId && ticketView.handlerName) return ticketView.handlerName;
    if (ticketView.staff?.[userId]) return ticketView.staff[userId];
    if (ticketView.users?.[userId]) return ticketView.users[userId];
    const manager = ticketManagers.find((candidate) => candidate.object_id === userId);
    return manager?.object_name ?? `User ${userId}`;
  });
  const activityLabel = $derived(activitySideLabel(ticketView?.lastActivitySide));
  const activityTone = $derived(activitySideTone(ticketView?.lastActivitySide));
  const pendingLabel = $derived(actionLabel(saving));

  function cloneTicket(value: TicketItem | null): TicketItem | null {
    if (!value) return null;
    return {
      ...value,
      users: value.users ? { ...value.users } : {},
      staff: value.staff ? { ...value.staff } : {},
      messages: Array.isArray(value.messages) ? [...value.messages] : value.messages
    };
  }

  const STATUS_LABEL: Record<string, string> = {
    WAITING_FIRST_RESPONSE: 'Awaiting first message',
    WAITING_USER_RESPONSE: 'Waiting on user',
    WAITING_STAFF_RESPONSE: 'Waiting on staff',
    CLOSED: 'Closed'
  };

  const ACTION_LABEL: Record<string, string> = {
    take: 'Assigning ticket to you...',
    transfer: 'Transferring ticket...',
    involve: 'Adding user to the ticket...',
    remove: 'Removing user from the ticket...',
    close: 'Closing ticket...',
    'approve-application': 'Approving application...',
    'reject-application': 'Rejecting application...'
  };

  const ACTIVITY_SIDE_LABEL: Record<string, string> = {
    USER: 'Last reply from user',
    STAFF: 'Last reply from staff',
    SYSTEM: 'Last updated by system'
  };

  const ACTIVITY_SIDE_TONE: Record<string, string> = {
    USER: 'bg-warning/10 text-warning',
    STAFF: 'bg-success/10 text-success',
    SYSTEM: 'bg-muted text-muted-foreground'
  };

  function statusLabel(status: string | undefined): string {
    return (status && STATUS_LABEL[status]) || status || '-';
  }

  function actionLabel(kind: string | null | undefined): string | null {
    return (kind && ACTION_LABEL[kind]) || null;
  }

  function activitySideLabel(side: string | null | undefined): string {
    return (side && ACTIVITY_SIDE_LABEL[side]) || 'Activity tracked';
  }

  function activitySideTone(side: string | null | undefined): string {
    return (side && ACTIVITY_SIDE_TONE[side]) || 'bg-muted text-muted-foreground';
  }

  function formatDate(ms: number | null | undefined): string {
    if (!ms) return 'Unknown';
    return new Date(ms).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatRelativeTime(ms: number | null | undefined): string {
    if (!ms) return 'No activity yet';
    const diff = Math.max(0, Date.now() - ms);
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }

  function formatMessageDate(seconds: number | null | undefined): string {
    if (!seconds) return 'Unknown time';
    return new Date(seconds * 1000).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function isStale(ticketValue: TicketItem | null | undefined): boolean {
    return !!ticketValue?.lastActivityAt && Date.now() - ticketValue.lastActivityAt > 24 * 60 * 60 * 1000;
  }

  function authorName(message: TicketMessageItem): string {
    const currentTicket = ticketView;
    if (!currentTicket) return 'Unknown';
    const id = message.authorID;
    if (!id) return 'Unknown';
    if (currentTicket.initatiorID === id) return currentTicket.initiatorName ?? 'Requester';
    if (currentTicket.staff?.[id]) return currentTicket.staff[id];
    if (currentTicket.users?.[id]) return currentTicket.users[id];
    const manager = ticketManagers.find((candidate) => candidate.object_id === id);
    return manager?.object_name ?? `User ${id}`;
  }

  function authorRole(message: TicketMessageItem): string {
    const currentTicket = ticketView;
    if (!currentTicket || !message.authorID) return 'Participant';
    if (message.authorID === currentTicket.initatiorID) return 'Requester';
    if (currentTicket.staff?.[message.authorID]) return 'Staff';
    if (currentTicket.handlerID === message.authorID) return 'Handler';
    return 'Participant';
  }

  function messageClasses(message: TicketMessageItem): string {
    const currentTicket = ticketView;
    if (!currentTicket || !message.authorID) {
      return 'border-border bg-card';
    }
    if (message.authorID === currentTicket.initatiorID) {
      return 'border-warning/20 bg-warning/5';
    }
    if (currentTicket.staff?.[message.authorID] || currentTicket.handlerID === message.authorID) {
      return 'border-success/20 bg-success/5';
    }
    return 'border-border bg-card';
  }

  function normalizeUserId(input: string): string {
    return input.replace(/\D/g, '');
  }

  function managerName(userId: string): string {
    const manager = ticketManagers.find((candidate) => candidate.object_id === userId);
    return manager?.object_name ?? `User ${userId}`;
  }

  function attachmentName(url: string): string {
    try {
      const pathname = new URL(url).pathname;
      const segments = pathname.split('/').filter(Boolean);
      return segments[segments.length - 1] ?? url;
    } catch {
      return url.split('/').filter(Boolean).pop() ?? url;
    }
  }

  async function runAction(
    kind: string,
    runner: () => Promise<unknown>,
    successMessage: string,
    optimistic?: (draft: TicketItem) => void,
    afterSuccess?: () => void
  ) {
    error = null;
    saving = kind;

    const draft = cloneTicket(ticketView);
    if (draft && optimistic) {
      optimistic(draft);
      optimisticTicket = draft;
    }

    try {
      await runner();
      toast.success(successMessage);
      optimisticTicket = null;
      afterSuccess?.();
    } catch (err) {
      optimisticTicket = null;
      toast.fail(err, `Failed to ${kind}`);
    } finally {
      saving = null;
    }
  }

  async function takeTicket() {
    if (!serverId || !ticketId || !currentUserDiscordId) return;
    await runAction(
      'take',
      () => ticketsStore.takeTicket(serverId, ticketId),
      'Ticket assigned to you.',
      (draft) => {
        draft.handlerID = currentUserDiscordId;
        draft.handlerName = managerName(currentUserDiscordId);
        draft.lastActivityAt = Date.now();
        draft.lastActivitySide = 'STAFF';
        draft.lastActivityUserId = currentUserDiscordId;
      }
    );
  }

  async function transferTicket() {
    if (!serverId || !ticketId || !transferUserId) return;
    await runAction(
      'transfer',
      () => ticketsStore.transferTicket(serverId, ticketId, transferUserId),
      `Ticket transferred to ${managerName(transferUserId)}.`,
      (draft) => {
        draft.handlerID = transferUserId;
        draft.handlerName = managerName(transferUserId);
        draft.lastActivityAt = Date.now();
        draft.lastActivitySide = 'STAFF';
        draft.lastActivityUserId = currentUserDiscordId || transferUserId;
      },
      () => {
        transferUserId = '';
      }
    );
  }

  async function involveUser() {
    const userId = normalizeUserId(involveInput);
    if (!serverId || !ticketId || !userId) return;
    await runAction(
      'involve',
      () => ticketsStore.involveUser(serverId, ticketId, userId),
      'User added to ticket.',
      (draft) => {
        draft.users = {
          ...(draft.users ?? {}),
          [userId]: draft.users?.[userId] ?? `User ${userId}`
        };
        draft.lastActivityAt = Date.now();
        draft.lastActivitySide = 'STAFF';
        draft.lastActivityUserId = currentUserDiscordId || userId;
      },
      () => {
        involveInput = '';
      }
    );
  }

  async function removeUser(userId: string) {
    if (!serverId || !ticketId) return;
    await runAction(
      'remove',
      () => ticketsStore.removeUser(serverId, ticketId, userId),
      'User removed from ticket.',
      (draft) => {
        if (draft.users) {
          delete draft.users[userId];
        }
        draft.lastActivityAt = Date.now();
        draft.lastActivitySide = 'STAFF';
        draft.lastActivityUserId = currentUserDiscordId || userId;
      }
    );
  }

  async function closeTicket() {
    if (!serverId || !ticketId || !closeReasonInput.trim()) return;
    await runAction(
      'close',
      () => ticketsStore.closeTicket(serverId, ticketId, closeReasonInput.trim()),
      'Ticket closed.',
      (draft) => {
        draft.status = 'CLOSED';
        draft.closeReason = closeReasonInput.trim();
        draft.closedAt = Date.now();
        draft.lastActivityAt = Date.now();
        draft.lastActivitySide = 'STAFF';
        draft.lastActivityUserId = currentUserDiscordId || draft.handlerID || null;
      }
    );
  }

  async function approveApplication() {
    if (!serverId || !ticketId) return;
    const decisionNote = closeReasonInput.trim();
    await runAction(
      'approve-application',
      () => ticketsStore.approveApplication(serverId, ticketId, decisionNote || undefined),
      'Application approved.',
      (draft) => {
        draft.status = ticketView?.status;
      }
    );
  }

  async function rejectApplication() {
    if (!serverId || !ticketId) return;
    const decisionNote = closeReasonInput.trim();
    await runAction(
      'reject-application',
      () => ticketsStore.rejectApplication(serverId, ticketId, decisionNote || undefined),
      'Application rejected.',
      (draft) => {
        draft.status = ticketView?.status;
      }
    );
  }
</script>

<svelte:head>
  <title>Ticket detail</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Button variant="ghost" size="sm" onclick={() => goto(basePath)}>
      <ArrowLeft class="mr-2 h-4 w-4" />
      Tickets
    </Button>
    {#if ticketView}
      <span class="font-mono text-[0.8125rem] font-medium tabular-nums">#{ticketView.number}</span>
      <StatusBadge status={ticketView.status} label={statusLabel(ticketView.status)} />
      {#if isStale(ticketView)}
        <Badge variant="warning">Stale</Badge>
      {/if}
      <span class="text-sm text-muted-foreground">
        {ticketView.categoryName ?? ticketView.categorySlug ?? 'Uncategorized'}
      </span>
    {/if}
    {#snippet actions()}
      {#if pendingLabel}
        <span class="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 class="h-3.5 w-3.5 animate-spin" />
          {pendingLabel}
        </span>
      {/if}
      {#if ticketView}
        <div class={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${activityTone}`}>
          <Clock3 class="h-3.5 w-3.5" />
          {activityLabel}
        </div>
      {/if}
    {/snippet}
  </PageToolbar>

  {#if loading}
    <PageBody width="full" flush>
      <PageState variant="loading" skeleton="cards" />
    </PageBody>
  {:else if error && !ticketView}
    <PageBody width="full" flush>
      <PageState variant="error" title="Ticket unavailable" message={error} />
    </PageBody>
  {:else if ticketView}
    <PageBody width="wide">
      {#if error}
        <Callout variant="danger">{error}</Callout>
      {/if}

      <div class="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.95fr)]">
        <div class="min-w-0 space-y-6">
          <div class="grid gap-px overflow-hidden border-y border-border bg-border md:grid-cols-2">
            <div class="bg-card p-4">
              <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Requester</p>
              <div class="mt-3 flex flex-wrap items-center gap-2">
                <Badge variant="outline">{ticketView.initiatorName ?? 'Unknown'}</Badge>
                {#if ticketView.initatiorID}
                  <span class="font-mono text-[0.8125rem] text-muted-foreground">{ticketView.initatiorID}</span>
                {/if}
              </div>
            </div>

            <div class="bg-card p-4">
              <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Handler</p>
              <div class="mt-3 flex flex-wrap items-center gap-2">
                <Badge variant={ticketView.handlerID ? 'info' : 'muted'}>
                  {#if ticketView.handlerID}
                    <Shield class="mr-1 h-3.5 w-3.5" />
                  {:else}
                    <User class="mr-1 h-3.5 w-3.5" />
                  {/if}
                  {ticketView.handlerName ?? 'Unassigned'}
                </Badge>
                {#if ticketView.handlerID}
                  <span class="font-mono text-[0.8125rem] text-muted-foreground">{ticketView.handlerID}</span>
                {/if}
              </div>
            </div>

            <div class="bg-card p-4">
              <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Last activity</p>
              <p class="mt-3 text-sm font-medium tabular-nums">{formatRelativeTime(ticketView.lastActivityAt)}</p>
              <p class="mt-1 text-xs tabular-nums text-muted-foreground">
                {formatDate(ticketView.lastActivityAt)}
                {#if lastActorName}
                  by {lastActorName}
                {/if}
              </p>
            </div>

            <div class="bg-card p-4">
              <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Timeline</p>
              <p class="mt-3 text-sm">Opened in {ticketView.categoryName ?? ticketView.categorySlug ?? 'category queue'}</p>
              <p class="mt-1 text-xs tabular-nums text-muted-foreground">
                {ticketView.closedAt ? `Closed ${formatDate(ticketView.closedAt)}` : 'Still open'}
              </p>
            </div>
          </div>

          <div class="space-y-4">
            <div>
              <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Subject</p>
              {#if ticketView.subject}
                <DiscordMentionText content={ticketView.subject} tag="p" class="mt-2 text-sm" />
              {:else}
                <p class="mt-2 text-sm">No subject captured for this ticket.</p>
              {/if}
            </div>

            <div>
              <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Involved users</p>
              <div class="mt-2 flex flex-wrap gap-2">
                {#if involvedUsers.length === 0}
                  <span class="text-sm text-muted-foreground">No extra users on this ticket.</span>
                {:else}
                  {#each involvedUsers as [userId, name]}
                    <Badge variant="outline">{name} (<span class="font-mono text-[0.8125rem]">{userId}</span>)</Badge>
                  {/each}
                {/if}
              </div>
            </div>

            <div>
              <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">Close reason</p>
              {#if ticketView.closeReason}
                <DiscordMentionText content={ticketView.closeReason} tag="p" class="mt-2 text-sm" />
              {:else}
                <p class="mt-2 text-sm">Ticket is still open.</p>
              {/if}
            </div>
          </div>

          <Panel title="Conversation" bodyClass="space-y-4 p-4">
            {#snippet actions()}
              <span class="text-xs tabular-nums text-muted-foreground">
                {messages.length} message{messages.length === 1 ? '' : 's'} · {attachmentCount} attachment{attachmentCount === 1 ? '' : 's'}
              </span>
            {/snippet}
            {#if messages.length === 0}
              <p class="px-4 py-12 text-center text-sm text-muted-foreground">
                No messages captured for this ticket yet.
              </p>
            {:else}
              {#each messages as message (message.messageID ?? `${message.authorID}-${message.timestamp}`)}
                <div class={`rounded-lg border p-4 ${messageClasses(message)}`}>
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p class="font-medium">{authorName(message)}</p>
                      <p class="text-xs text-muted-foreground">{authorRole(message)}</p>
                    </div>
                    <p class="text-xs tabular-nums text-muted-foreground">{formatMessageDate(message.timestamp)}</p>
                  </div>

                  {#if message.content}
                    <DiscordMentionText content={message.content} tag="p" class="mt-4 whitespace-pre-wrap break-words text-sm leading-6" />
                  {/if}

                  {#if message.attachments && message.attachments.length > 0}
                    <div class="mt-4 space-y-2 rounded-lg border border-dashed border-border bg-background/60 p-3">
                      <p class="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        <Paperclip class="h-3.5 w-3.5" />
                        Attachments
                      </p>
                      <div class="flex flex-col gap-2">
                        {#each message.attachments as attachment}
                          <a
                            href={attachment}
                            target="_blank"
                            rel="noreferrer"
                            class="inline-flex items-center gap-2 text-sm text-primary hover:underline"
                          >
                            <Paperclip class="h-3.5 w-3.5" />
                            {attachmentName(attachment)}
                          </a>
                        {/each}
                      </div>
                    </div>
                  {/if}
                </div>
              {/each}
            {/if}
          </Panel>
        </div>

        {#if data?.canManageTickets}
          <div class="min-w-0 space-y-6">
            <Panel title="Manage ticket" bodyClass="space-y-6 p-4">
              <div class="space-y-3">
                <Label>Ownership</Label>
                <div class="flex flex-wrap gap-2">
                  <Button
                    onclick={takeTicket}
                    disabled={saving !== null || ticketView.handlerID === currentUserDiscordId || ticketView.status === 'CLOSED'}
                  >
                    <UserRoundCheck class="mr-2 h-4 w-4" />
                    {ticketView.handlerID === currentUserDiscordId ? 'Assigned to you' : 'Take ticket'}
                  </Button>
                </div>
              </div>

              <div class="space-y-3">
                <Label for="transfer-user">Transfer to manager</Label>
                <div class="grid gap-3">
                  <select
                    id="transfer-user"
                    bind:value={transferUserId}
                    class="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="">Select a manager</option>
                    {#each availableTransferManagers as manager}
                      <option value={manager.object_id}>{manager.object_name}</option>
                    {/each}
                  </select>
                  <Button
                    variant="outline"
                    onclick={transferTicket}
                    disabled={saving !== null || !transferUserId || ticketView.status === 'CLOSED'}
                  >
                    <ArrowRightLeft class="mr-2 h-4 w-4" />
                    Transfer
                  </Button>
                </div>
              </div>

              <div class="space-y-3">
                <Label for="involve-user">Add involved user</Label>
                <Input id="involve-user" bind:value={involveInput} mentionAutocomplete={{ serverId: data.serverId }} placeholder="Discord user ID or mention" />
                <Button
                  variant="outline"
                  onclick={involveUser}
                  disabled={saving !== null || !normalizeUserId(involveInput) || ticketView.status === 'CLOSED'}
                >
                  <UserPlus class="mr-2 h-4 w-4" />
                  Add user
                </Button>
              </div>

              <div class="space-y-3">
                <Label>Remove involved users</Label>
                {#if removableUsers.length === 0}
                  <p class="text-sm text-muted-foreground">No removable users on this ticket.</p>
                {:else}
                  <div class="flex flex-wrap gap-2">
                    {#each removableUsers as [userId, name]}
                      <Button
                        variant="outline"
                        size="sm"
                        onclick={() => removeUser(userId)}
                        disabled={saving !== null || ticketView.status === 'CLOSED'}
                      >
                        <UserRoundMinus class="mr-2 h-4 w-4" />
                        Remove {name}
                      </Button>
                    {/each}
                  </div>
                {/if}
              </div>

              {#if isApplicationTicket}
                <div class="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-4">
                  <Label for="close-reason">Application decision note</Label>
                  <Textarea
                    id="close-reason"
                    bind:value={closeReasonInput}
                    rows={4}
                    placeholder="Optional note for the approval or rejection."
                  />
                  <div class="flex flex-wrap gap-2">
                    <Button
                      onclick={approveApplication}
                      disabled={saving !== null || ticketView.status === 'CLOSED'}
                    >
                      <UserRoundCheck class="mr-2 h-4 w-4" />
                      Approve application
                    </Button>
                    <Button
                      variant="destructive"
                      onclick={rejectApplication}
                      disabled={saving !== null || ticketView.status === 'CLOSED'}
                    >
                      <XCircle class="mr-2 h-4 w-4" />
                      Reject application
                    </Button>
                  </div>
                  <p class="text-xs text-muted-foreground">
                    Application tickets cannot be closed directly. Use approve or reject instead.
                  </p>
                </div>
              {:else}
                <div class="space-y-3 rounded-lg border border-danger/20 bg-danger/5 p-4">
                  <Label for="close-reason">Close ticket</Label>
                  <Textarea
                    id="close-reason"
                    bind:value={closeReasonInput}
                    rows={4}
                    placeholder="Summarize why this ticket is being closed."
                  />
                  <Button
                    variant="destructive"
                    onclick={closeTicket}
                    disabled={saving !== null || ticketView.status === 'CLOSED' || !closeReasonInput.trim()}
                  >
                    <XCircle class="mr-2 h-4 w-4" />
                    Close ticket
                  </Button>
                </div>
              {/if}
            </Panel>
          </div>
        {/if}
      </div>
    </PageBody>
  {/if}
</Page>