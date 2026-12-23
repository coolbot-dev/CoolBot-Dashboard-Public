<script lang="ts">
  import FederationVoice from '$lib/components/voice-coordination/FederationVoice.svelte';
  import { page } from '$app/state';
  import { invalidateAll } from '$app/navigation';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import StatusBadge from '$lib/components/ui/status-badge.svelte';
  import { Callout, Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import * as Table from '$lib/components/ui/table';
  import WorkflowResourcePicker from '$lib/workflow/components/WorkflowResourcePicker.svelte';
  import type { PageData } from './$types';
  import { enhance } from '$app/forms';
  import { Copy, ArrowLeft } from 'lucide-svelte';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  let { data, form }: { data: PageData; form: any } = $props();

  function initialsFromName(name: string): string {
    const t = name.trim();
    if (!t) return '?';
    const parts = t.split(/\s+/).filter(Boolean);
    if (parts.length >= 2 && parts[0][0] && parts[1][0]) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return t.slice(0, 2).toUpperCase();
  }

  const d = $derived(data.detail ?? {});
  const serverId = $derived(data.serverId);
  const canManage = $derived(Boolean(data.canCreateOrManageRoster));
  const isHost = $derived(String(d?.hostGuildId ?? '') === String(serverId));
  const servers = $derived(Array.isArray(data.servers) ? data.servers : []);

  let linkRosterId = $state('');
  
  $effect(() => {
    if (form?.message) {
      if (form.success) toast.success(form.message);
      else toast.error(form.message);
    }
  });

  const isVersus = $derived(String(d?.mode ?? '').toLowerCase() === 'versus');

  const maxCapMap = $derived.by(() => {
    const raw = d?.maxSignupsByGuildId;
    if (!raw || typeof raw !== 'object') return {} as Record<string, number>;
    const o: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) o[k] = v;
    }
    return o;
  });

  function linkedRosterIdForCurrentServer(detail: Record<string, unknown>, viewerGuildId: string): string {
    const lr = detail?.linkedRosters as Record<string, unknown> | undefined;
    if (!lr || typeof lr !== 'object') return '';
    const raw = lr[viewerGuildId];
    if (typeof raw === 'string') return raw;
    if (raw && typeof raw === 'object' && 'rosterId' in raw && typeof (raw as { rosterId?: string }).rosterId === 'string') {
      return (raw as { rosterId: string }).rosterId;
    }
    return '';
  }

  $effect(() => {
    const detail = (data.detail ?? {}) as Record<string, unknown>;
    linkRosterId = linkedRosterIdForCurrentServer(detail, serverId);
  });

  const currentServerDisplayName = $derived.by(() => {
    const hit = servers.find((s: any) => String(s.object_id) === String(serverId));
    return String(hit?.object_name ?? hit?.name ?? 'This server');
  });

  const rosterPickerOptions = $derived.by(() => {
    const items = Array.isArray(data.linkableRosters) ? data.linkableRosters : [];
    return [...items]
      .sort((a: { startTime?: number }, b: { startTime?: number }) => (b.startTime ?? 0) - (a.startTime ?? 0))
      .map((r: any) => {
        const name = String(r?.name ?? 'Roster').trim() || 'Roster';
        const date = formatRosterDate(r?.startTime);
        return {
          object_id: String(r.snowflakeID),
          object_name: date ? `${name} — ${date}` : name,
          description: r?.draft ? 'Draft roster' : r?.template ? 'Template roster' : 'Linked roster',
          tags: [] as string[]
        };
      });
  });

  /** One link for every partner: they choose their guild on the accept page (Manage Server required). */
  const inviteUrl = $derived(
    d?.inviteToken
      ? `${page.url.origin}/u/federation/accept?token=${encodeURIComponent(String(d.inviteToken))}`
      : ''
  );

  const hostDisplayName = $derived.by(() => {
    const gid = String(d?.hostGuildId ?? '');
    if (!gid) return 'Unknown';
    const hit = servers.find((s: any) => String(s.object_id) === gid);
    if (hit) return String(hit.object_name ?? hit.name ?? gid);
    return gid === String(serverId) ? currentServerDisplayName : `Server ${gid}`;
  });

  /** Host guild row from mutual servers, or current `data.server` when this dashboard is the host. */
  const hostServerRecord = $derived.by(() => {
    const gid = String(d?.hostGuildId ?? '');
    if (!gid) return null as Record<string, unknown> | null;
    const fromList = servers.find((s: any) => String(s.object_id) === gid);
    if (fromList) return fromList as Record<string, unknown>;
    if (gid === String(serverId) && data.server) return data.server as Record<string, unknown>;
    return null;
  });

  const hostIconUrl = $derived(String(hostServerRecord?.icon_url ?? '').trim());

  const hostInitials = $derived(initialsFromName(hostDisplayName));

  const operationDisplayTitle = $derived(
    d?.title?.trim() ? String(d.title) : String(d?.id ?? 'Federated operation')
  );

  const serverNameForHead = $derived(
    String((data.server as Record<string, unknown> | undefined)?.object_name ?? 'Server')
  );

  const memberRows = $derived(
    Array.isArray(d?.memberGuilds) ? (d.memberGuilds as Array<{ guildId?: string; status?: string; joinedAt?: number }>) : []
  );

  const capGuildIds = $derived.by(() => {
    const host = String(d?.hostGuildId ?? '');
    const set = new Set<string>();
    if (host) set.add(host);
    for (const row of memberRows) {
      const gid = String(row.guildId ?? '');
      if (gid) set.add(gid);
    }
    return Array.from(set).sort();
  });

  let capDraft = $state<Record<string, string>>({});

  $effect(() => {
    const raw = d?.maxSignupsByGuildId;
    const ids = capGuildIds;
    const caps: Record<string, number> = {};
    if (raw && typeof raw === 'object') {
      for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) caps[k] = v;
      }
    }
    const next: Record<string, string> = {};
    for (const gid of ids) {
      next[gid] = caps[gid] != null ? String(caps[gid]) : '';
    }
    capDraft = next;
  });

  function formatRosterDate(startTime: number | undefined): string {
    if (startTime == null || startTime === 0) return '';
    const sec = startTime < 1e12 ? startTime : Math.floor(startTime / 1000);
    const d = new Date(sec * 1000);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function guildDisplayName(gid: string): string {
    const hit = servers.find((s: any) => String(s.object_id) === gid);
    if (hit) return String(hit.object_name ?? hit.name ?? gid);
    return gid;
  }

  function formatJoinedAt(ms: number | undefined): string {
    if (ms == null || !Number.isFinite(ms)) return '—';
    return new Date(ms).toLocaleString();
  }

  async function copyInviteUrl() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast.success('Copied to clipboard.');
    } catch {
      toast.error('Could not copy — select the link and copy manually.');
    }
  }

  async function copyInviteToken() {
    const t = d?.inviteToken ? String(d.inviteToken) : '';
    if (!t) return;
    try {
      await navigator.clipboard.writeText(t);
      toast.success('Copied.');
    } catch {
      toast.error('Could not copy.');
    }
  }

  function afterMutation() {
    return async ({ result }: { result: { type: string } }) => {
      if (result.type === 'success') await invalidateAll();
    };
  }
</script>

<svelte:head>
  <title>{operationDisplayTitle} - Federated operation - {serverNameForHead}</title>
</svelte:head>

<Page>
  <PageToolbar>
    <Button variant="ghost" size="icon" class="h-8 w-8" href="/u/{serverId}/roster/federation" title="Federated operations" aria-label="Back to federated operations">
      <ArrowLeft class="h-4 w-4" aria-hidden="true" />
    </Button>
    {#if data.detail && !data.loadError}
      <span class="min-w-0 truncate text-sm font-medium">{d.title?.trim() ? d.title : d.id}</span>
      <StatusBadge status={d.status} />
      <Badge variant="muted" class="capitalize">{d.mode}</Badge>
      {#if isHost}
        <Badge variant="info">Host view</Badge>
      {:else}
        <Badge variant="muted">Participant</Badge>
      {/if}
      {#if d.relayDegraded}
        <Badge variant="warning">Relay degraded</Badge>
      {/if}
    {/if}
  </PageToolbar>

  {#if data.loadError || !data.detail}
    <PageBody>
      <PageState variant="error" title="Unable to load" message={data.loadError ?? 'No data'} />
    </PageBody>
  {:else}
    <!-- Host bar -->
    <div
      class="flex shrink-0 flex-wrap items-center gap-3 border-b border-border bg-muted/35 px-4 py-3 sm:gap-4"
      role="region"
      aria-label="Host server"
    >
      <Avatar class="h-10 w-10 shrink-0 border border-border/60">
        {#if hostIconUrl}
          <AvatarImage src={hostIconUrl} alt="" />
        {/if}
        <AvatarFallback class="text-xs font-medium">{hostInitials}</AvatarFallback>
      </Avatar>
      <div class="min-w-0 flex-1">
        <p class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Host server</p>
        <div class="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span class="font-semibold leading-tight">{hostDisplayName}</span>
          <span class="font-mono text-[0.8125rem] text-muted-foreground tabular-nums">{d.hostGuildId}</span>
        </div>
      </div>
      {#if hostServerRecord && String(d.hostGuildId) !== String(serverId)}
        <Button variant="outline" size="sm" class="shrink-0" href="/u/{d.hostGuildId}/roster/federation/{d.id}">
          Open as host
        </Button>
      {/if}
    </div>

    <PageBody>
      {#if !isHost}
        <Callout variant="info">
          You are viewing from <strong>{currentServerDisplayName}</strong>. Lifecycle and invite
          changes must be done on the host server’s dashboard.
        </Callout>
      {/if}

      <Panel title="Member servers" bodyClass="p-0">
        {#if memberRows.length === 0}
          <p class="px-6 py-10 text-center text-sm text-muted-foreground">No members recorded.</p>
        {:else}
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Server</Table.Head>
                {#if isVersus}
                  <Table.Head class="w-[100px]">Versus cap</Table.Head>
                {/if}
                <Table.Head>Status</Table.Head>
                <Table.Head>Joined</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each memberRows as row (row.guildId)}
                <Table.Row>
                  <Table.Cell>
                    <div class="font-medium">{guildDisplayName(String(row.guildId ?? ''))}</div>
                    <div class="font-mono text-[0.8125rem] text-muted-foreground">{row.guildId}</div>
                  </Table.Cell>
                  {#if isVersus}
                    <Table.Cell class="text-muted-foreground tabular-nums">
                      {#if maxCapMap[String(row.guildId ?? '')] != null}
                        {maxCapMap[String(row.guildId ?? '')]}
                      {:else}
                        —
                      {/if}
                    </Table.Cell>
                  {/if}
                  <Table.Cell><StatusBadge status={row.status} /></Table.Cell>
                  <Table.Cell class="text-muted-foreground tabular-nums">{formatJoinedAt(row.joinedAt)}</Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        {/if}
      </Panel>

      {#if isVersus && isHost && canManage}
        <Panel title="Versus signup caps">
          <form method="POST" action="?/updateSignupCaps" class="space-y-4" use:enhance={afterMutation}>
            <p class="text-xs text-muted-foreground">Per-guild signup limits for versus mode. Leave blank for no cap.</p>
            <div class="grid gap-4 sm:grid-cols-2">
              {#each capGuildIds as gid (gid)}
                <div class="space-y-1.5">
                  <Label for="cap-{gid}">{guildDisplayName(gid)}</Label>
                  <Input
                    id="cap-{gid}"
                    type="text"
                    inputmode="numeric"
                    name={`cap_${gid}`}
                    placeholder="No cap"
                    bind:value={capDraft[gid]}
                  />
                  <p class="font-mono text-[11px] text-muted-foreground">{gid}</p>
                </div>
              {/each}
            </div>
            <Button type="submit" size="sm" variant="outline">Save caps</Button>
          </form>
        </Panel>
      {/if}

      {#if isHost}
        <Panel title="Invite & lifecycle">
          <div class="space-y-4">
            {#if canManage}
              <div class="flex flex-wrap gap-2">
                {#if d.status === 'draft'}
                  <form method="POST" action="?/publishInvite" use:enhance={afterMutation}>
                    <Button type="submit" size="sm">Publish invite</Button>
                  </form>
                {/if}
                {#if d.status === 'inviting' || d.status === 'draft'}
                  <form method="POST" action="?/revokeInvite" use:enhance={afterMutation}>
                    <Button type="submit" variant="outline" size="sm">Revoke invite token</Button>
                  </form>
                {/if}
                {#if d.status === 'inviting' || d.status === 'draft'}
                  <form method="POST" action="?/activate" use:enhance={afterMutation}>
                    <Button type="submit" variant="default" size="sm">Activate</Button>
                  </form>
                {/if}
                {#if d.status === 'active' || d.status === 'read_only' || d.status === 'inviting'}
                  <form method="POST" action="?/complete" use:enhance={afterMutation}>
                    <Button type="submit" variant="secondary" size="sm">Complete</Button>
                  </form>
                {/if}
              </div>
            {:else}
              <p class="text-sm text-muted-foreground">
                Roster create or manage permission is required to publish invites or change status.
              </p>
            {/if}

            <div class="space-y-4 border-t border-border pt-4">
              <div class="space-y-2">
                <Label for="fed-invite-token">Invite token</Label>
                <div class="flex max-w-2xl flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    id="fed-invite-token"
                    class="font-mono text-[0.8125rem]"
                    readonly
                    value={d.inviteToken ? String(d.inviteToken) : ''}
                    placeholder="None — publish an invite to generate a token"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    class="shrink-0 gap-1.5"
                    disabled={!d.inviteToken}
                    onclick={copyInviteToken}
                  >
                    <Copy class="h-3.5 w-3.5" />
                    Copy token
                  </Button>
                </div>
              </div>
              <div class="space-y-2">
                <Label for="fed-accept-url">Accept URL</Label>
                <div class="flex max-w-2xl flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    id="fed-accept-url"
                    class="font-mono text-[0.8125rem]"
                    readonly
                    value={inviteUrl}
                    placeholder="Available when an invite token exists"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    class="shrink-0 gap-1.5"
                    disabled={!inviteUrl}
                    onclick={copyInviteUrl}
                  >
                    <Copy class="h-3.5 w-3.5" />
                    Copy URL
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </Panel>
      {:else}
        <Callout variant="info">
          Open this operation from the host server’s dashboard to view the invite token and accept link.
        </Callout>
      {/if}

      {#if canManage}
        <Panel title="Roster for this server">
          <div class="space-y-3">
            <p class="text-xs text-muted-foreground">
              Linked roster for <strong>{currentServerDisplayName}</strong>. Rosters must be published (not draft) before
              you can activate.
            </p>
            <form method="POST" action="?/linkRoster" class="max-w-xl space-y-3" use:enhance={afterMutation}>
              <input type="hidden" name="rosterId" value={linkRosterId} />
              <div class="space-y-2">
                <Label>Roster</Label>
                <WorkflowResourcePicker
                  options={rosterPickerOptions}
                  bind:value={linkRosterId}
                  placeholder="Select a roster"
                  emptyLabel="No rosters loaded — create or link a roster first"
                  searchPlaceholder="Search rosters..."
                  class="h-10 w-full min-w-0 rounded-md border border-border/70 bg-muted/45 px-1"
                />
              </div>
              <Button type="submit" size="sm" variant="outline">Save roster link</Button>
            </form>
            {#if linkRosterId}
              <p class="text-xs text-muted-foreground">
                Open roster:
                <a class="text-primary hover:underline font-mono text-[0.8125rem]" href="/u/{serverId}/roster/{linkRosterId}">/u/{serverId}/roster/{linkRosterId}</a>
              </p>
            {/if}
          </div>
        </Panel>
      {/if}

      {#if data.permissions?.manage && !isVersus}
        <FederationVoice guildId={serverId} federationId={page.params.fedid ?? ''} />
      {/if}
    </PageBody>
  {/if}
</Page>
