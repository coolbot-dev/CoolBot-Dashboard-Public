<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '$lib/components/ui/button';
  import { Label } from '$lib/components/ui/label';
  import { Switch } from '$lib/components/ui/switch';
  import RosterShowcaseCard from '$lib/components/roster/RosterShowcaseCard.svelte';
  import type { RosterShowcaseCardData } from '$lib/components/roster/RosterShowcaseCard.svelte';
  import {
    ArrowLeft,
    ChevronLeft,
    Headphones,
    Megaphone,
    Mic,
    MicOff,
    Radio,
    Sparkles,
    UserX,
    Users
  } from 'lucide-svelte';
  import DiscordEntityPicker, { type DiscordEntityOption } from '$lib/components/ui/DiscordEntityPicker.svelte';
  import { opsLiveContextByGuild } from '$lib/stores/opsLiveContextStore';
  import * as opsRt from '$lib/client/opsRealtime';

  type RosterFilter = 'all' | 'draft' | 'linked';
  type RosterPhase = 'draft' | 'ready' | 'live' | 'ended';

  let {
    data,
    compact = false
  }: {
    data: any;
    compact?: boolean;
  } = $props();

  const backHref = $derived(`/u/${data.serverId}`);

  const serverDisplayName = $derived(
    String((data.server as { object_name?: string; name?: string } | null)?.object_name ??
      (data.server as { name?: string } | null)?.name ??
      'Server')
  );

  let liveGuildOps = $state<Record<string, unknown> | null>(null);
  $effect(() => {
    const sid = data.serverId;
    return opsLiveContextByGuild.subscribe((m) => {
      liveGuildOps = (m[sid] as Record<string, unknown>) ?? null;
    });
  });

  const opsContext = $derived(liveGuildOps ?? data.opsContext ?? null);
  const rawRosters = $derived(Array.isArray(opsContext?.rosters) ? opsContext.rosters : []);
  const rosters = $derived(rawRosters.filter((r: any) => !r?.template));
  const categories = $derived(Array.isArray(opsContext?.categories) ? opsContext.categories : []);
  const voiceChannels = $derived(Array.isArray(opsContext?.voiceChannels) ? opsContext.voiceChannels : []);
  const announcementChannels = $derived(
    Array.isArray(opsContext?.announcementChannels) ? opsContext.announcementChannels : []
  );
  const mentionRoles = $derived(Array.isArray(opsContext?.mentionRoles) ? opsContext.mentionRoles : []);
  const voiceParticipants = $derived(
    Array.isArray(opsContext?.voiceParticipants) ? opsContext.voiceParticipants : []
  );

  const linkedRosters = $derived(rosters.filter((roster: any) => !roster.draft));
  const draftRosters = $derived(rosters.filter((roster: any) => roster.draft));
  const activeRosters = $derived(linkedRosters.filter((roster: any) => roster.started && !roster.ended));
  const readyRosters = $derived(linkedRosters.filter((roster: any) => !roster.started && !roster.ended));

  let rosterFilter = $state<RosterFilter>('all');
  let activeRosterId = $state('');
  let listSelectId = $state('');

  const filteredPickerRosters = $derived.by(() => {
    if (rosterFilter === 'draft') return draftRosters;
    if (rosterFilter === 'linked') return linkedRosters;
    return rosters;
  });

  const activeRoster = $derived(
    rosters.find((roster: any) => String(roster.id) === String(activeRosterId)) ?? null
  );
  const activeRosterIsLinked = $derived(Boolean(activeRoster && !activeRoster.draft));
  const activeRosterIsDraft = $derived(Boolean(activeRoster && activeRoster.draft));

  const rosterPhase = $derived.by((): RosterPhase => {
    const r = activeRoster;
    if (!r) return 'draft';
    if (r.draft) return 'draft';
    if (r.ended) return 'ended';
    if (r.started) return 'live';
    return 'ready';
  });

  const phaseLabel = $derived.by(() => {
    switch (rosterPhase) {
      case 'draft':
        return 'Draft';
      case 'ready':
        return 'Ready';
      case 'live':
        return 'Live';
      case 'ended':
        return 'Ended';
      default:
        return '';
    }
  });

  const heroImageUrl = $derived.by(() => {
    const urls = activeRoster?.mediaUrls;
    if (Array.isArray(urls) && urls.length > 0 && typeof urls[0] === 'string') return urls[0] as string;
    return null;
  });

  function rosterToShowcaseCard(roster: any): RosterShowcaseCardData {
    const st = typeof roster.startTime === 'number' && roster.startTime > 0 ? roster.startTime : null;
    const urls = Array.isArray(roster.mediaUrls) ? roster.mediaUrls : null;
    return {
      rosterId: String(roster.id),
      name: roster.name ?? 'Roster',
      description: roster.description ?? null,
      mediaUrls: urls,
      startTime: st,
      showDate: st != null
    };
  }

  function openRoster(id: string) {
    activeRosterId = String(id);
    listSelectId = String(id);
  }

  function closeRosterDetail() {
    activeRosterId = '';
    listSelectId = '';
  }

  let announcementTitle = $state('');
  let announcementContent = $state('');
  let announceChannelId = $state('');
  let mentionRoleId = $state('');

  let startCategoryId = $state('');
  let startPttMode = $state('use_group_config');
  let endMoveChannelId = $state('');

  let voiceChannelId = $state('');
  /** 1–99 when not unlimited; backend 0 = no limit */
  let voiceLimitValue = $state(10);
  let voiceLimitUnlimited = $state(false);
  let actionBusy = $state(false);
  let actionFlash = $state<{ ok: boolean; text: string } | null>(null);
  /** When a participant avatar image fails to load, show initials instead. */
  let voiceAvatarErrored = $state<Record<string, true>>({});
  /** Avoid resetting limit controls on every ops context refresh; only when the selected channel changes. */
  let voiceLimitSyncedForChannelId = $state<string | null>(null);

  /** Clear per-roster form state when switching to another roster (avoid leaking fields across rosters). */
  let previousActiveRosterId = $state<string | null>(null);
  $effect(() => {
    const id = activeRosterId;
    if (id === previousActiveRosterId) return;
    previousActiveRosterId = id || null;
    if (!id) return;
    announcementTitle = '';
    announcementContent = '';
    announceChannelId = '';
    mentionRoleId = '';
    startCategoryId = '';
    startPttMode = 'use_group_config';
    endMoveChannelId = '';
    voiceChannelId = '';
    voiceLimitValue = 10;
    voiceLimitUnlimited = false;
  });

  const categoryPickerOptions = $derived(
    categories.map(
      (c: any): DiscordEntityOption => ({
        id: String(c.id),
        label: String(c.name ?? 'Category'),
        kind: 'category'
      })
    )
  );

  /** All guild voice channels (e.g. end-roster “move everyone to”). */
  const allGuildVoiceChannelPickerOptions = $derived(
    voiceChannels.map(
      (c: any): DiscordEntityOption => ({
        id: String(c.id),
        label: String(c.name ?? 'Channel'),
        subtitle: 'Voice',
        kind: 'channel'
      })
    )
  );

  /** IDs from ops context (`voiceChannelIds`) or WS roster payload (`voiceChannels` map values). */
  function rosterVoiceChannelIdsFromRoster(r: Record<string, unknown> | null): string[] {
    if (!r || typeof r !== 'object') return [];
    const direct = r.voiceChannelIds;
    if (Array.isArray(direct)) {
      const out = direct.map((x) => String(x)).filter(Boolean);
      if (out.length > 0) return out;
    }
    const vc = r.voiceChannels;
    if (vc && typeof vc === 'object' && !Array.isArray(vc)) {
      return Object.values(vc as Record<string, unknown>)
        .map((x) => (x != null ? String(x) : ''))
        .filter(Boolean);
    }
    return [];
  }

  /** Channels created for / tracked on the active roster run. */
  const rosterVoiceChannels = $derived.by(() => {
    const r = activeRoster as Record<string, unknown> | null;
    const ids = rosterVoiceChannelIdsFromRoster(r);
    if (ids.length === 0) return [];
    const idSet = new Set(ids);
    return voiceChannels.filter((ch: any) => idSet.has(String(ch.id)));
  });

  const rosterVoiceChannelPickerOptions = $derived(
    rosterVoiceChannels.map(
      (c: any): DiscordEntityOption => ({
        id: String(c.id),
        label: String(c.name ?? 'Channel'),
        subtitle: 'Voice',
        kind: 'channel'
      })
    )
  );

  /** Roster voice channel currently chosen in the single Voice channel picker. */
  const selectedVoiceChannel = $derived(
    rosterVoiceChannels.find((ch: any) => String(ch.id) === String(voiceChannelId)) ?? null
  );

  const announcementChannelPickerOptions = $derived(
    announcementChannels.map(
      (c: any): DiscordEntityOption => ({
        id: String(c.id),
        label: String(c.name ?? 'Channel'),
        subtitle: String(c.type ?? ''),
        kind: 'channel'
      })
    )
  );

  const rolePickerOptions = $derived(
    mentionRoles.map(
      (r: any): DiscordEntityOption => ({
        id: String(r.id),
        label: String(r.name ?? 'Role'),
        color: r.color ?? null,
        kind: 'role'
      })
    )
  );

  const pttModeChoices = [
    { id: 'use_group_config', label: 'Group default' },
    { id: 'force_on', label: 'Force on' },
    { id: 'force_off', label: 'Force off' }
  ] as const;

  /** When this roster has exactly one voice channel, select it for all voice controls + member list. */
  $effect(() => {
    const list = rosterVoiceChannels;
    if (list.length !== 1) return;
    const only = String(list[0].id);
    if (voiceChannelId !== only) voiceChannelId = only;
  });

  /** Clear selection if the channel no longer exists on this roster (e.g. after end roster). */
  $effect(() => {
    const id = String(voiceChannelId ?? '');
    if (!id) return;
    const ok = rosterVoiceChannels.some((c: any) => String(c.id) === id);
    if (!ok) voiceChannelId = '';
  });

  /** Initialize user limit controls from the selected channel when selection changes (not on every context poll). */
  $effect(() => {
    const id = String(voiceChannelId ?? '');
    if (!id) {
      voiceLimitSyncedForChannelId = null;
      return;
    }
    if (voiceLimitSyncedForChannelId === id) return;
    voiceLimitSyncedForChannelId = id;
    const ch = rosterVoiceChannels.find((c: any) => String(c.id) === id);
    if (!ch) return;
    const lim = Number(ch.userLimit ?? 0);
    voiceLimitUnlimited = lim === 0;
    voiceLimitValue = lim === 0 ? 10 : Math.min(99, Math.max(1, lim));
  });

  onMount(() => {
    void opsRt
      .opsContextGet(data.serverId)
      .then((r) => {
        if (r?.context) {
          opsLiveContextByGuild.update((m) => ({ ...m, [data.serverId]: r.context as Record<string, unknown> }));
        }
      })
      .catch(() => {
        /* initial WS snapshot optional */
      });
  });

  const voiceUsersInChannel = $derived.by(() => {
    if (!voiceChannelId) return [];
    return voiceParticipants.filter((p: any) => String(p.channelId) === String(voiceChannelId));
  });

  const VOICE_MEMBER_AVATAR_CDN_SIZE = 64;

  function discordDefaultEmbedAvatarUrl(userId: string): string {
    if (!/^\d+$/.test(userId)) return '';
    try {
      const id = BigInt(userId);
      const index = Number((id >> 22n) % 6n);
      return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
    } catch {
      return '';
    }
  }

  /** Resolves avatar URL from ops context (camelCase or snake_case) with Discord CDN size and user-id fallback. */
  function voiceParticipantAvatarSrc(p: any): string {
    const a = p?.avatarUrl;
    const b = p?.avatar_url;
    const raw = (typeof a === 'string' ? a : typeof b === 'string' ? b : '').trim();
    if (raw) {
      try {
        const u = new URL(raw);
        if (
          u.hostname === 'cdn.discordapp.com' ||
          u.hostname.endsWith('.discordapp.com') ||
          u.hostname === 'media.discordapp.net'
        ) {
          u.searchParams.set('size', String(VOICE_MEMBER_AVATAR_CDN_SIZE));
        }
        return u.toString();
      } catch {
        return raw;
      }
    }
    return discordDefaultEmbedAvatarUrl(String(p?.userId ?? ''));
  }

  function markVoiceAvatarFailed(userId: string) {
    voiceAvatarErrored = { ...voiceAvatarErrored, [userId]: true };
  }

  async function flash(ok: boolean, text: string) {
    actionFlash = { ok, text };
    setTimeout(() => {
      actionFlash = null;
    }, 6000);
  }

  async function runWs(label: string, fn: () => Promise<{ message?: string } | void>) {
    actionBusy = true;
    try {
      const r = await fn();
      await flash(true, r && typeof (r as any).message === 'string' ? (r as any).message : label);
      opsRt.scheduleOpsContextPullFromWs(data.serverId);
    } catch (e: any) {
      const msg = typeof e?.message === 'string' ? e.message : 'Request failed';
      await flash(false, msg);
    } finally {
      actionBusy = false;
    }
  }

  async function wsStartRoster() {
    await runWs('Roster started', () =>
      opsRt.opsRostersStart(data.serverId, {
        rosterId: activeRosterId,
        categoryId: startCategoryId,
        pttMode: startPttMode
      })
    );
  }

  async function wsEndRoster() {
    await runWs('Roster ended', () =>
      opsRt.opsRostersEnd(data.serverId, {
        rosterId: activeRosterId,
        moveToVoiceChannelId: endMoveChannelId
      })
    );
  }

  async function wsVoiceSetLimit() {
    if (!voiceChannelId) return;
    const lim = voiceLimitUnlimited ? 0 : Math.min(99, Math.max(1, Math.round(Number(voiceLimitValue))));
    await runWs('Limit updated', () =>
      opsRt.opsVoiceAction(data.serverId, {
        rosterId: activeRosterId,
        voiceAction: 'limit',
        channelId: voiceChannelId,
        limit: lim
      })
    );
  }

  async function wsPublish() {
    await runWs('Draft published', () => opsRt.opsRostersPublish(data.serverId, activeRosterId));
  }

  async function wsAnnounce() {
    await runWs('Announcement sent', () =>
      opsRt.opsAnnounce(data.serverId, {
        channelId: announceChannelId,
        title: announcementTitle,
        content: announcementContent,
        mentionRoleId: mentionRoleId || undefined,
        asEmbed: false
      })
    );
  }

  async function wsVoicePttToggle(channelId: string, pttRequired: boolean) {
    await runWs(pttRequired ? 'PTT enforced' : 'PTT relaxed', () =>
      opsRt.opsVoicePtt(data.serverId, { rosterId: activeRosterId, channelId, pttRequired })
    );
  }

  async function wsVoiceModerate(
    userId: string,
    mod: 'mute' | 'unmute' | 'deafen' | 'undeafen' | 'kick_voice'
  ) {
    const label =
      mod === 'mute'
        ? 'Muted'
        : mod === 'unmute'
          ? 'Unmuted'
          : mod === 'deafen'
            ? 'Deafened'
            : mod === 'undeafen'
              ? 'Undeafened'
              : 'Disconnected';
    await runWs(label, () =>
      opsRt.opsVoiceAction(data.serverId, {
        rosterId: activeRosterId,
        voiceAction: mod,
        channelId: voiceChannelId,
        userId
      })
    );
  }

  async function wsVoiceLockToggle(channelId: string, locked: boolean) {
    await runWs(locked ? 'Channel locked' : 'Channel unlocked', () =>
      opsRt.opsVoiceAction(data.serverId, {
        rosterId: activeRosterId,
        voiceAction: locked ? 'lock' : 'unlock',
        channelId
      })
    );
  }

  /** Only surface actions the backend can apply for this roster state. */
  const canPublish = $derived(activeRosterIsDraft);
  const canStart = $derived(activeRosterIsLinked && rosterPhase === 'ready');
  const canEnd = $derived(activeRosterIsLinked && rosterPhase === 'live');
  const canVoiceOps = $derived(activeRosterIsLinked && rosterPhase === 'live');
  const canAnnounce = $derived(activeRosterIsLinked && (rosterPhase === 'ready' || rosterPhase === 'live'));
  const showRuntimeShell = $derived(Boolean(activeRoster && activeRosterIsLinked));
  const hasManagedVoice = $derived(rosterVoiceChannels.length > 0);
</script>

<svelte:head>
  <title>Ops — {serverDisplayName}</title>
</svelte:head>

<div
  class="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col bg-background text-sm text-foreground"
>
  <header
    class="sticky top-0 z-30 flex shrink-0 items-center gap-2 border-b border-border bg-card/85 px-2 py-2 backdrop-blur-md supports-[backdrop-filter]:bg-card/70 sm:px-3"
  >
    <a
      href={backHref}
      class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-foreground transition hover:bg-accent hover:text-accent-foreground active:scale-[0.98]"
      aria-label="Back to server"
      data-sveltekit-preload-code="hover"
    >
      <ChevronLeft class="h-7 w-7" strokeWidth={2.25} />
    </a>
    <div class="min-w-0 flex-1">
      <div class="flex flex-col gap-0.5 sm:gap-1">
        <div
          class="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center sm:flex-nowrap sm:justify-start sm:text-left"
        >
          <span class="text-sm font-semibold tracking-tight text-foreground">Cool Bot</span>
          <span class="text-muted-foreground" aria-hidden="true">×</span>
          <span class="min-w-0 max-w-[min(100%,14rem)] truncate text-sm font-medium text-foreground sm:max-w-[18rem]">
            {serverDisplayName}
          </span>
        </div>
        <p class="text-center text-xs text-muted-foreground sm:text-left">
          {#if activeRoster}
            Ops · {activeRoster.name}
          {:else}
            Ops
          {/if}
        </p>
      </div>
    </div>
  </header>

  {#if actionFlash}
    <div
      class="sticky top-[3.25rem] z-20 mx-3 mt-2 rounded-2xl border px-4 py-3 text-xs font-medium shadow-sm sm:top-14 {actionFlash.ok
        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-50'
        : 'border-destructive/40 bg-destructive/10 text-destructive'}"
      role="status"
    >
      {actionFlash.text}
    </div>
  {/if}

  <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pb-28 pt-4 sm:px-4 md:pb-12">
    {#if data.loadError}
      <section class="rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
        <h2 class="text-sm font-semibold text-destructive">Could not load Ops</h2>
        <p class="mt-1 text-xs text-muted-foreground">{data.loadError}</p>
      </section>
    {:else if !activeRoster}
      <!-- Picker -->
      <section class="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Quick stats">
        {#each [{ k: 'Linked', n: linkedRosters.length }, { k: 'Draft', n: draftRosters.length }, { k: 'Live', n: activeRosters.length }, { k: 'Voice', n: voiceChannels.length }, { k: 'Ready', n: readyRosters.length }] as s (s.k)}
          <div
            class="min-w-[5.5rem] shrink-0 rounded-2xl border border-border bg-muted/40 px-3 py-3 text-center"
          >
            <div class="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">{s.k}</div>
            <div class="mt-1 text-sm font-bold tabular-nums text-foreground">{s.n}</div>
          </div>
        {/each}
      </section>

      <div class="flex rounded-2xl border border-border bg-muted/30 p-1">
        {#each [{ id: 'all' as const, label: 'All' }, { id: 'draft' as const, label: 'Drafts' }, { id: 'linked' as const, label: 'Linked' }] as seg (seg.id)}
          <button
            type="button"
            class="min-h-12 flex-1 rounded-xl text-sm font-semibold transition {rosterFilter === seg.id
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-accent/60'}"
            onclick={() => (rosterFilter = seg.id)}
          >
            {seg.label}
          </button>
        {/each}
      </div>

      <section class="space-y-3">
        <h2 class="px-1 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Choose roster</h2>
        {#if filteredPickerRosters.length === 0}
          <p class="px-1 text-xs text-muted-foreground">Nothing matches this filter.</p>
        {:else}
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
            {#each filteredPickerRosters as roster (roster.id)}
              <button
                type="button"
                  class="touch-manipulation rounded-2xl text-left ring-offset-background transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.99]"
                onclick={() => openRoster(roster.id)}
              >
                <div class="relative h-full overflow-hidden rounded-2xl ring-1 ring-border">
                  <RosterShowcaseCard card={rosterToShowcaseCard(roster)} class="h-full text-sm shadow-none" />
                  <div class="pointer-events-none absolute left-2 top-2 flex flex-wrap gap-1">
                    <span
                      class="rounded-full px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide {roster.draft
                        ? 'bg-amber-500/90 text-[#1a0f00]'
                        : 'bg-emerald-500/90 text-[#03150c]'}"
                    >
                      {roster.draft ? 'Draft' : 'Linked'}
                    </span>
                    {#if roster.started && !roster.ended}
                      <span class="rounded-full bg-destructive px-2 py-0.5 text-[0.65rem] font-bold text-destructive-foreground">
                        Live
                      </span>
                    {/if}
                  </div>
                </div>
              </button>
            {/each}
          </div>
        {/if}

        <div class="space-y-2 pt-2">
          <Label for="ops-roster-picker" class="text-xs uppercase tracking-wider text-muted-foreground">Or select</Label>
          <select
            id="ops-roster-picker"
            class="ops-select w-full"
            disabled={actionBusy}
            bind:value={listSelectId}
            onchange={() => {
              if (listSelectId) openRoster(listSelectId);
            }}
          >
            <option value="">Pick a roster…</option>
            {#each filteredPickerRosters as roster (roster.id)}
              <option value={String(roster.id)}>
                {roster.name}{roster.draft ? ' · Draft' : ' · Linked'}
              </option>
            {/each}
          </select>
        </div>
      </section>
    {:else}
      <!-- Detail: mobile app sheet -->
      <div class="space-y-5 {compact ? '' : 'max-w-3xl lg:mx-auto'}">
        <!-- Hero -->
        <section class="overflow-hidden rounded-3xl border border-border bg-card shadow-md">
          <div class="relative h-36 sm:h-44">
            {#if heroImageUrl}
              <img src={heroImageUrl} alt="" class="h-full w-full object-cover opacity-90" />
            {:else}
              <div class="h-full w-full bg-muted"></div>
            {/if}
            <div class="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-transparent"></div>
            <div class="absolute bottom-0 left-0 right-0 p-4">
              <div class="flex items-end justify-between gap-2">
                <div class="min-w-0">
                  <h2 class="truncate text-sm font-bold leading-tight text-foreground">{activeRoster.name}</h2>
                </div>
                <button
                  type="button"
                  class="flex h-11 shrink-0 items-center gap-1 rounded-full border border-border bg-background/80 px-3 text-sm font-medium text-foreground backdrop-blur-sm"
                  onclick={closeRosterDetail}
                >
                  <ArrowLeft class="h-4 w-4" />
                  All
                </button>
              </div>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 px-4 pb-4 pt-1">
            <span
              class="rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wide {rosterPhase === 'draft'
                ? 'bg-amber-500/20 text-amber-900 ring-1 ring-amber-500/40 dark:text-amber-100'
                : rosterPhase === 'live'
                  ? 'bg-destructive/20 text-destructive ring-1 ring-destructive/40'
                  : rosterPhase === 'ended'
                    ? 'bg-muted text-muted-foreground ring-1 ring-border'
                    : 'bg-emerald-500/15 text-emerald-900 ring-1 ring-emerald-500/35 dark:text-emerald-100'}"
            >
              {phaseLabel}
            </span>
          </div>
        </section>

        {#if canPublish}
          <section class="rounded-2xl border border-border bg-card/80 p-4 shadow-sm">
            <div class="flex items-center gap-2 text-primary">
              <Sparkles class="h-5 w-5" />
              <h3 class="text-sm font-bold">Publish draft</h3>
            </div>
            <p class="text-xs text-muted-foreground">Links this roster in Discord so Ops actions apply.</p>
            <Button
              type="button"
              class="h-14 w-full rounded-2xl text-sm font-bold shadow-sm"
              disabled={actionBusy}
              onclick={() => wsPublish()}
            >
              Publish draft
            </Button>
          </section>
        {/if}

        {#if showRuntimeShell}
          <section class="rounded-2xl border border-border bg-card/80 p-4 shadow-sm">
            <div class="flex items-center gap-2">
              <Users class="h-5 w-5 text-primary" />
              <h3 class="text-sm font-bold">Runtime</h3>
            </div>
            {#if rosterPhase === 'ended'}
              <p class="text-xs text-muted-foreground">This run is finished — start and end are no longer available.</p>
            {/if}

            {#if canStart || canEnd}
            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
              {#if canStart}
                <div class="space-y-3 rounded-2xl border border-border bg-muted/30 p-3">
                  <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Start</p>
                  <Label for="start-category" class="text-xs text-muted-foreground">Category</Label>
                  <DiscordEntityPicker
                    id="start-category"
                    kind="category"
                    class="!min-h-12 min-h-12 text-sm"
                    options={categoryPickerOptions}
                    bind:value={startCategoryId}
                    disabled={actionBusy}
                    placeholder="Select category"
                    emptyLabel="No categories"
                    searchPlaceholder="Search categories…"
                  />
                  <p class="text-xs font-medium text-muted-foreground">PTT</p>
                  <div class="flex flex-wrap gap-2">
                    {#each pttModeChoices as pm (pm.id)}
                      <Button
                        type="button"
                        variant={startPttMode === pm.id ? 'default' : 'outline'}
                        size="sm"
                        class="min-h-11 touch-manipulation"
                        disabled={actionBusy}
                        onclick={() => (startPttMode = pm.id)}
                      >
                        {pm.label}
                      </Button>
                    {/each}
                  </div>
                  <Button
                    type="button"
                    class="h-14 w-full rounded-2xl text-sm font-bold shadow-sm"
                    disabled={actionBusy || !startCategoryId}
                    onclick={() => wsStartRoster()}
                  >
                    Start roster
                  </Button>
                </div>
              {/if}

              {#if canEnd}
                <div class="space-y-3 rounded-2xl border border-border bg-muted/30 p-3">
                  <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">End</p>
                  <Label for="move-to" class="text-xs text-muted-foreground">Move everyone to</Label>
                  <DiscordEntityPicker
                    id="move-to"
                    kind="channel"
                    class="!min-h-12 min-h-12 text-sm"
                    options={allGuildVoiceChannelPickerOptions}
                    bind:value={endMoveChannelId}
                    disabled={actionBusy}
                    placeholder="Select voice channel"
                    emptyLabel="No voice channels"
                    searchPlaceholder="Search channels…"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    class="h-14 w-full rounded-2xl text-sm font-bold shadow-sm"
                    disabled={actionBusy || !endMoveChannelId}
                    onclick={() => wsEndRoster()}
                  >
                    End roster
                  </Button>
                </div>
              {/if}
            </div>
            {/if}
          </section>
        {/if}

        {#if canVoiceOps}
          <section class="rounded-2xl border border-border bg-card/80 p-4 shadow-sm">
            <div class="flex items-center gap-2">
              <Radio class="h-5 w-5 text-primary" />
              <h3 class="text-sm font-bold">Voice</h3>
            </div>
            {#if !hasManagedVoice}
              <p class="text-xs text-muted-foreground">
                No voice channels for this roster yet. Start the roster to create its channels.
              </p>
            {:else}
              <div class="mt-3 space-y-2">
                <Label for="voice-channel" class="text-xs text-muted-foreground">Channel</Label>
                <DiscordEntityPicker
                  id="voice-channel"
                  kind="channel"
                  class="!min-h-12 min-h-12 text-sm"
                  options={rosterVoiceChannelPickerOptions}
                  bind:value={voiceChannelId}
                  disabled={actionBusy}
                  placeholder="Select voice channel"
                  emptyLabel="No roster voice channels (start roster first)"
                  searchPlaceholder="Search channels…"
                />
              </div>

              {#if !voiceChannelId}
                <p class="mt-3 text-xs text-muted-foreground">
                  Select a channel to manage lock, PTT, user limit, and members.
                </p>
              {:else if selectedVoiceChannel}
                {@const ch = selectedVoiceChannel}
                <div
                  class="mt-4 flex flex-col gap-3 rounded-2xl border border-border bg-muted/25 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div class="min-w-0">
                    <div class="text-sm font-semibold text-foreground">{ch.name}</div>
                    <div class="mt-1 text-xs text-muted-foreground">
                      Cap {ch.userLimit ?? 0}
                      {#if ch.locked}· <span class="text-amber-600 dark:text-amber-300">Locked</span>{/if}
                      {#if ch.pttEnforced}· <span class="text-sky-600 dark:text-sky-300">PTT</span>{/if}
                    </div>
                  </div>
                  <div class="grid w-full grid-cols-2 gap-2 sm:max-w-md sm:flex-1">
                    <button
                      type="button"
                      class="min-h-14 rounded-2xl text-sm font-bold transition active:scale-[0.99] {ch.locked
                        ? 'bg-amber-500/20 text-amber-900 ring-2 ring-amber-500/40 dark:text-amber-50'
                        : 'bg-muted text-foreground hover:bg-muted/80'}"
                      disabled={actionBusy}
                      onclick={() => wsVoiceLockToggle(ch.id, !ch.locked)}
                    >
                      {ch.locked ? 'Locked' : 'Lock'}
                    </button>
                    <button
                      type="button"
                      class="min-h-14 rounded-2xl text-sm font-bold transition active:scale-[0.99] {ch.pttEnforced
                        ? 'bg-sky-500/20 text-sky-900 ring-2 ring-sky-500/40 dark:text-sky-50'
                        : 'bg-muted text-foreground hover:bg-muted/80'}"
                      disabled={actionBusy}
                      onclick={() => wsVoicePttToggle(ch.id, !ch.pttEnforced)}
                    >
                      PTT {ch.pttEnforced ? 'on' : 'off'}
                    </button>
                  </div>
                </div>

                <div class="mt-4 space-y-3 rounded-2xl border border-dashed border-border bg-muted/20 p-4">
                  <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">User limit</p>
                  <div class="space-y-3">
                    <div class="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-border bg-muted/30 px-4">
                      <span class="text-xs font-medium text-foreground">No user limit (0)</span>
                      <Switch bind:checked={voiceLimitUnlimited} disabled={actionBusy} />
                    </div>
                    {#if !voiceLimitUnlimited}
                      <div class="space-y-2">
                        <Label for="voice-limit-range" class="text-xs text-muted-foreground">User limit (1–99)</Label>
                        <input
                          id="voice-limit-range"
                          type="range"
                          min="1"
                          max="99"
                          class="h-3 w-full cursor-pointer accent-primary disabled:opacity-50"
                          bind:value={voiceLimitValue}
                          disabled={actionBusy}
                        />
                        <input
                          id="voice-limit-num"
                          type="number"
                          min="1"
                          max="99"
                          class="ops-select w-full"
                          bind:value={voiceLimitValue}
                          disabled={actionBusy}
                        />
                      </div>
                    {/if}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    class="h-14 w-full rounded-2xl text-sm font-semibold shadow-sm"
                    disabled={actionBusy ||
                      (!voiceLimitUnlimited && (voiceLimitValue < 1 || voiceLimitValue > 99))}
                    onclick={() => wsVoiceSetLimit()}
                  >
                    Set limit
                  </Button>
                </div>

                <div class="mt-4 space-y-2 border-t border-border pt-4">
                  <p class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Members</p>
                  {#if voiceUsersInChannel.length === 0}
                    <p class="text-xs text-muted-foreground">No members in this channel.</p>
                  {:else}
                    <ul class="space-y-2">
                      {#each voiceUsersInChannel as p (p.userId)}
                        {@const uid = String(p.userId)}
                        {@const serverMuted = Boolean((p as { serverMuted?: boolean }).serverMuted)}
                        {@const serverDeafened = Boolean((p as { serverDeafened?: boolean }).serverDeafened)}
                        {@const avatarSrc = voiceParticipantAvatarSrc(p)}
                        <li
                          class="flex flex-col gap-3 rounded-2xl border border-border bg-background/80 p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div class="flex min-w-0 items-center gap-3">
                            {#if avatarSrc && !voiceAvatarErrored[uid]}
                              <img
                                src={avatarSrc}
                                alt=""
                                width="32"
                                height="32"
                                loading="lazy"
                                decoding="async"
                                class="h-8 w-8 shrink-0 rounded-full bg-muted object-cover"
                                onerror={() => markVoiceAvatarFailed(uid)}
                              />
                            {:else}
                              <div
                                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-bold leading-none text-muted-foreground"
                              >
                                {String(p.displayName ?? '?')
                                  .trim()
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </div>
                            {/if}
                            <div class="min-w-0">
                              <div class="truncate text-sm font-medium text-foreground">{p.displayName}</div>
                            </div>
                          </div>
                          <div class="flex shrink-0 flex-wrap justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              class="min-h-11 min-w-[6.5rem] {serverMuted
                                ? 'border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-50'
                                : ''}"
                              disabled={actionBusy}
                              onclick={() => wsVoiceModerate(String(p.userId), serverMuted ? 'unmute' : 'mute')}
                            >
                              {#if serverMuted}
                                <Mic class="mr-1.5 h-3.5 w-3.5" />
                                Unmute
                              {:else}
                                <MicOff class="mr-1.5 h-3.5 w-3.5" />
                                Mute
                              {/if}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              class="min-h-11 min-w-[6.5rem] {serverDeafened
                                ? 'border-sky-500/40 bg-sky-500/10 text-sky-950 dark:text-sky-50'
                                : ''}"
                              disabled={actionBusy}
                              onclick={() =>
                                wsVoiceModerate(String(p.userId), serverDeafened ? 'undeafen' : 'deafen')}
                            >
                              <Headphones class="mr-1.5 h-3.5 w-3.5" />
                              {serverDeafened ? 'Undeafen' : 'Deafen'}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              class="min-h-11 min-w-[5.25rem]"
                              disabled={actionBusy}
                              onclick={() => wsVoiceModerate(String(p.userId), 'kick_voice')}
                            >
                              <UserX class="mr-1.5 h-3.5 w-3.5" />
                              Kick
                            </Button>
                          </div>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                </div>
              {:else}
                <p class="mt-3 text-xs text-muted-foreground">Loading channel…</p>
              {/if}
            {/if}
          </section>
        {/if}

        {#if canAnnounce}
          <section class="rounded-2xl border border-border bg-card/80 p-4 shadow-sm">
            <div class="flex items-center gap-2">
              <Megaphone class="h-5 w-5 text-primary" />
              <h3 class="text-sm font-bold">Announce</h3>
            </div>
            <div class="space-y-3">
              <Label for="announcement-channel" class="text-xs text-muted-foreground">Channel</Label>
              <DiscordEntityPicker
                id="announcement-channel"
                kind="channel"
                class="!min-h-12 min-h-12 text-sm"
                options={announcementChannelPickerOptions}
                bind:value={announceChannelId}
                disabled={actionBusy}
                placeholder="Select channel"
                emptyLabel="No channels"
                searchPlaceholder="Search channels…"
              />

              <Label for="announcement-title" class="text-xs text-muted-foreground">Title</Label>
              <textarea
                id="announcement-title"
                bind:value={announcementTitle}
                rows="2"
                placeholder="Headline"
                class="ops-textarea min-h-[3rem]"
              ></textarea>
              <Label for="announcement-content" class="text-xs text-muted-foreground">Message</Label>
              <textarea
                id="announcement-content"
                bind:value={announcementContent}
                rows="5"
                placeholder="What should your server hear?"
                class="ops-textarea"
              ></textarea>

              <div>
                <Label for="mention-role" class="text-xs text-muted-foreground">Ping role</Label>
                <DiscordEntityPicker
                  id="mention-role"
                  kind="role"
                  class="!min-h-12 min-h-12 text-sm mt-1"
                  options={rolePickerOptions}
                  bind:value={mentionRoleId}
                  disabled={actionBusy}
                  placeholder="No role ping"
                  emptyLabel="No roles"
                  searchPlaceholder="Search roles…"
                />
              </div>

              <Button
                type="button"
                class="h-14 w-full rounded-2xl text-sm font-bold shadow-sm"
                disabled={actionBusy || !announceChannelId || !announcementTitle.trim() || !announcementContent.trim()}
                onclick={() => wsAnnounce()}
              >
                Send announcement
              </Button>
            </div>
          </section>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .ops-select {
    min-height: 3rem;
    border-radius: 0.75rem;
    border: 1px solid hsl(var(--input));
    background: hsl(var(--background));
    padding: 0.5rem 0.75rem;
    font-size: 0.875rem;
    line-height: 1.4;
    color: hsl(var(--foreground));
  }

  .ops-select:focus-visible {
    outline: 2px solid hsl(var(--ring));
    outline-offset: 1px;
  }

  .ops-select:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .ops-textarea {
    width: 100%;
    border-radius: 1rem;
    border: 1px solid hsl(var(--input));
    background: hsl(var(--background));
    padding: 0.75rem 1rem;
    font-size: 0.875rem;
    line-height: 1.45;
    color: hsl(var(--foreground));
  }

  .ops-textarea:focus-visible {
    outline: 2px solid hsl(var(--ring));
    outline-offset: 1px;
  }
</style>
