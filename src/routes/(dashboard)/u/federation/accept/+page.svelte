<script lang="ts">
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import type { PageData } from './$types';
  import { enhance } from '$app/forms';

  let { data, form }: { data: PageData; form: any } = $props();

  let guildId = $state(data.servers?.length === 1 ? String(data.servers[0].object_id) : '');

  const preview = $derived((data.invitePreview ?? null) as Record<string, unknown> | null);
  const hostGuildMeta = $derived((preview?.hostGuild ?? {}) as { name?: string; iconUrl?: string });
  const hostGuildId = $derived(String(preview?.hostGuildId ?? ''));
  const isVersusPreview = $derived(String(preview?.mode ?? '').toLowerCase() === 'versus');

  const capsMap = $derived(
    preview?.maxSignupsByGuildId && typeof preview.maxSignupsByGuildId === 'object'
      ? (preview.maxSignupsByGuildId as Record<string, unknown>)
      : {}
  );

  const hostCapNum = $derived.by(() => {
    const v = capsMap[hostGuildId];
    return typeof v === 'number' && Number.isFinite(v) && v >= 1 ? v : null;
  });

  const peerDefaultCap = $derived.by(() => {
    const v = preview?.defaultPeerMaxSignups;
    return typeof v === 'number' && Number.isFinite(v) && v >= 1 ? v : null;
  });

  const selectedGuildCap = $derived.by(() => {
    const gid = String(guildId ?? '').trim();
    if (!gid) return null;
    const v = capsMap[gid];
    return typeof v === 'number' && Number.isFinite(v) && v >= 1 ? v : null;
  });

  const hostDisplayName = $derived(
    String(hostGuildMeta.name?.trim() || (hostGuildId ? `Server ${hostGuildId}` : 'Host server'))
  );

  const hostIconUrl = $derived(String(hostGuildMeta.iconUrl ?? '').trim());

  function initialsFromName(name: string): string {
    const t = name.trim();
    if (!t) return '?';
    const parts = t.split(/\s+/).filter(Boolean);
    if (parts.length >= 2 && parts[0][0] && parts[1][0]) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return t.slice(0, 2).toUpperCase();
  }

  function capLabel(n: number | null): string {
    return n != null ? String(n) : 'No cap';
  }

  const opTitle = $derived(
    String(
      (preview?.title && String(preview.title).trim()) ||
        (preview?.id && String(preview.id)) ||
        'Federated operation'
    )
  );
</script>

<div class="mx-auto max-w-2xl space-y-6 p-4">
  {#if data.token}
    {#if data.invitePreviewError}
      <Card class="border-destructive/40">
        <CardHeader class="pb-2">
          <CardTitle class="text-base">Could not load invite</CardTitle>
          <CardDescription class="text-destructive">{data.invitePreviewError}</CardDescription>
        </CardHeader>
      </Card>
    {:else if preview}
      <Card class="overflow-hidden p-0">
        <div
          class="flex flex-wrap items-center gap-3 border-b border-border/80 bg-muted/20 px-4 py-3 sm:gap-4 sm:px-5"
        >
          <Avatar class="h-12 w-12 shrink-0 border border-border/60">
            {#if hostIconUrl}
              <AvatarImage src={hostIconUrl} alt="" />
            {/if}
            <AvatarFallback class="text-sm font-medium">{initialsFromName(hostDisplayName)}</AvatarFallback>
          </Avatar>
          <div class="min-w-0 flex-1">
            <p class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Host server</p>
            <p class="font-semibold leading-tight">{hostDisplayName}</p>
            {#if hostGuildId}
              <p class="font-mono text-xs text-muted-foreground tabular-nums">{hostGuildId}</p>
            {/if}
          </div>
        </div>
        <CardHeader class="space-y-2 px-4 pt-4 sm:px-5">
          <CardTitle class="text-lg leading-snug">{opTitle}</CardTitle>
          <div class="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" class="capitalize">{String(preview.mode ?? 'ΓÇö')}</Badge>
            <Badge variant="outline" class="capitalize">{String(preview.status ?? 'ΓÇö')}</Badge>
          </div>
          {#if isVersusPreview}
            <div
              class="mt-2 grid gap-2 rounded-md border border-border/70 bg-muted/25 px-3 py-2 text-sm sm:grid-cols-2"
            >
              <div>
                <p class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Host max signups</p>
                <p class="mt-0.5 font-medium tabular-nums">{capLabel(hostCapNum)}</p>
              </div>
              <div>
                <p class="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Other server max signups
                </p>
                <p class="mt-0.5 font-medium tabular-nums">
                  {#if data.servers.length > 1 && guildId && selectedGuildCap != null}
                    {capLabel(selectedGuildCap)}
                  {:else if peerDefaultCap != null}
                    {capLabel(peerDefaultCap)}
                    <span class="text-xs font-normal text-muted-foreground"> (applies when you join)</span>
                  {:else}
                    {capLabel(null)}
                  {/if}
                </p>
              </div>
            </div>
          {/if}
        </CardHeader>
      </Card>
    {/if}
  {/if}

  <Card>
    <CardHeader>
      <CardTitle>Accept federated operation invite</CardTitle>
      <CardDescription>
        Pick the Discord server that should <strong>join</strong> the operation. You need <strong>roster create or manage</strong>
        permission there (same as hosting roster ops). The token comes from your host.
      </CardDescription>
    </CardHeader>
    <CardContent>
      {#if data.servers.length === 0}
        <p class="text-sm text-muted-foreground">
          {#if data.totalServerCount === 0}
            No servers found for your account. Add the bot to the guild that should join, then try again.
          {:else}
            None of your servers show roster create or manage permission in the dashboard. You need one of those roles
            on the guild that will accept this invite.
          {/if}
        </p>
      {:else}
        <form method="POST" use:enhance class="space-y-4">
          <div>
            <Label for="guildId">Server joining the operation</Label>
            {#if data.servers.length === 1}
              <input type="hidden" name="guildId" value={data.servers[0].object_id} />
              <p class="mt-2 text-sm font-medium" id="guildId">
                {data.servers[0].object_name ?? data.servers[0].name ?? data.servers[0].object_id}
              </p>
            {:else}
              <select
                id="guildId"
                name="guildId"
                class="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                bind:value={guildId}
                required
              >
                <option value="" disabled selected>Select a serverΓÇª</option>
                {#each data.servers as s (s.object_id)}
                  <option value={s.object_id}>{s.object_name ?? s.name ?? s.object_id}</option>
                {/each}
              </select>
            {/if}
          </div>
          <div>
            <Label for="token">Invite token</Label>
            <Input id="token" name="token" value={data.token} class="mt-1 font-mono text-xs" required />
          </div>
          <Button type="submit">Accept for selected server</Button>
          {#if form?.success}
            <p class="text-sm text-green-600 dark:text-green-400">{form.message}</p>
          {:else if form?.message}
            <p class="text-sm text-destructive">{form.message}</p>
          {/if}
        </form>
      {/if}
    </CardContent>
  </Card>
</div>
