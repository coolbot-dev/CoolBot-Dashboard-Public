<script lang="ts">
  import { onMount } from 'svelte';
  import { Badge } from '$lib/components/ui/badge';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Button } from '$lib/components/ui/button';
  import { Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Input } from '$lib/components/ui/input';
  import { Popover, PopoverContent, PopoverTrigger } from '$lib/components/ui/popover';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { ScrollArea } from '$lib/components/ui/scroll-area';
  import * as Table from '$lib/components/ui/table';
  import { formatAuditMetadata, formatAuditChanges, formatAuditTimestamp } from '$lib/auditMetadataFormat';
  import { guildAuditState, guildAuditStore, type GuildAuditEntry } from '$lib/stores/guildAuditStore';
  import { ChevronDown, LoaderCircle, Search, X } from 'lucide-svelte';
  import type { PageData } from './$types';

  const ENTITY_OPTIONS = [
    '',
    'guild_config',
    'voice_coordination',
    'federation_voice',
    'roster',
    'roster_member',
    'roster_showcase_config',
    'roster_vote_slot',
    'poll',
    'poll_vote',
    'workflow',
    'global_variable',
    'api_key',
    'componentsv2',
    'guild_kb_article',
    'ticket_category',
    'ticket',
    'rsi_compare_member_action'
  ];

  const ACTION_OPTIONS = [
    '',
    'created',
    'updated',
    'deleted',
    'archived',
    'restored',
    'published',
    'closed',
    'transferred',
    'deactivated',
    'imported',
    'child_created',
    'joined',
    'left',
    'voted',
    'entered',
    'claimed',
    'drawn',
    'rerolled',
    'set_rank',
    'kick',
    'set_discord_role'
  ];

  const SOURCE_OPTIONS = ['', 'dashboard_api', 'discord', 'realtime', 'scheduler', 'api_key', 'system'];

  type MemberSearchOption = {
    id: string;
    displayName: string;
    username: string;
    avatarUrl?: string | null;
  };

  type ActorPresentation = {
    displayName: string;
    subtitle: string;
    avatarUrl?: string | null;
  };

  const COOLBOT_AVATAR_URL = '/coolbot.png';

  let { data }: { data: PageData } = $props();

  const auditState = guildAuditState(data.serverId);
  const entries = $derived($auditState.entries ?? []);
  const loading = $derived($auditState.loading ?? false);
  const hasMore = $derived($auditState.hasMore ?? false);
  const nextBefore = $derived($auditState.nextBefore ?? null);

  let search = $state('');
  let selectedEntityTypes = $state<Set<string>>(new Set(ENTITY_OPTIONS.filter(Boolean)));
  let selectedActions = $state<Set<string>>(new Set(ACTION_OPTIONS.filter(Boolean)));
  let selectedSources = $state<Set<string>>(new Set(SOURCE_OPTIONS.filter(Boolean)));
  let actorUserIdFilter = $state('');
  let errorMessage = $state('');
  let actorPopoverOpen = $state(false);
  let actorSearch = $state('');
  let actorLoading = $state(false);
  let actorOptions = $state<MemberSearchOption[]>([]);
  let selectedActor = $state<MemberSearchOption | null>(null);
  let actorSearchRequestId = 0;
  let actorDirectory = $state<Record<string, MemberSearchOption>>({});
  let detailsOpen = $state(false);
  let selectedDetailEntry = $state<GuildAuditEntry | null>(null);

  const entityChoices = $derived.by(() => {
    const values = new Set(ENTITY_OPTIONS.filter(Boolean));
    for (const entry of entries) {
      if (entry.entityType) {
        values.add(entry.entityType);
      }
    }
    return [...values].sort((left, right) => left.localeCompare(right));
  });

  const actionChoices = $derived.by(() => {
    const values = new Set(ACTION_OPTIONS.filter(Boolean));
    for (const entry of entries) {
      if (entry.action) {
        values.add(entry.action);
      }
    }
    return [...values].sort((left, right) => left.localeCompare(right));
  });

  const sourceChoices = $derived.by(() => {
    const values = new Set(SOURCE_OPTIONS.filter(Boolean));
    for (const entry of entries) {
      if (entry.source) {
        values.add(entry.source);
      }
    }
    return [...values].sort((left, right) => left.localeCompare(right));
  });

  const filteredEntries = $derived.by(() => {
    const needle = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (needle) {
        const haystack = [
          entry.entityType,
          entry.entityId,
          entry.entityLabel,
          entry.action,
          entry.actorUserId,
          entry.actorKind,
          entry.source,
          JSON.stringify(entry.metadata ?? {}),
          (entry.changes ?? []).map((change) => `${change.field} ${change.oldValue ?? ''} ${change.newValue ?? ''}`).join(' ')
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(needle)) {
          return false;
        }
      }

      if (!selectedEntityTypes.has(entry.entityType)) {
        return false;
      }
      if (!selectedActions.has(entry.action)) {
        return false;
      }
      if (!selectedSources.has(entry.source)) {
        return false;
      }
      if (actorUserIdFilter.trim() && (entry.actorUserId ?? '') !== actorUserIdFilter.trim()) {
        return false;
      }

      return true;
    });
  });

  onMount(() => {
    refresh();
  });

  $effect(() => {
    const query = actorSearch.trim();
    if (!actorPopoverOpen) {
      return;
    }

    if (query.length < 2) {
      actorLoading = false;
      actorOptions = selectedActor ? [selectedActor] : [];
      return;
    }

    const requestId = ++actorSearchRequestId;
    actorLoading = true;
    const timeoutId = setTimeout(async () => {
      try {
        const response = await fetch('/api/guild-member-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serverId: data.serverId,
            query,
            limit: 8
          })
        });

        const payload = await response.json();
        if (requestId !== actorSearchRequestId) {
          return;
        }

        if (!response.ok || payload?.success === false) {
          throw new Error(payload?.error || 'Failed to search members');
        }

        actorOptions = Array.isArray(payload.members) ? payload.members : [];
      } catch (error) {
        console.error('[audit] actor search failed', error);
        if (requestId === actorSearchRequestId) {
          actorOptions = selectedActor ? [selectedActor] : [];
        }
      } finally {
        if (requestId === actorSearchRequestId) {
          actorLoading = false;
        }
      }
    }, 200);

    return () => clearTimeout(timeoutId);
  });

  $effect(() => {
    const missingActorIds = [...new Set(
      entries
        .map((entry) => entry.actorUserId ?? '')
        .filter((value) => value && !actorDirectory[value])
    )];

    if (missingActorIds.length === 0) {
      return;
    }

    const timeoutId = setTimeout(async () => {
      try {
        const response = await fetch('/api/bulk-members', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serverId: data.serverId,
            memberIds: missingActorIds
          })
        });

        const payload = await response.json();
        if (!response.ok || payload?.success === false) {
          throw new Error(payload?.error || 'Failed to resolve actor names');
        }

        const membersMap = payload?.data ?? {};
        const nextDirectory = { ...actorDirectory };
        for (const [id, member] of Object.entries(membersMap)) {
          nextDirectory[id] = {
            id,
            displayName:
              String((member as any)?.object_name ?? (member as any)?.global_name ?? (member as any)?.user_name ?? id),
            username:
              String((member as any)?.user_name ?? (member as any)?.username ?? (member as any)?.object_name ?? id),
            avatarUrl: (member as any)?.avatar_url ? String((member as any).avatar_url) : null
          };
        }
        actorDirectory = nextDirectory;
      } catch (error) {
        console.error('[audit] actor hydration failed', error);
      }
    }, 100);

    return () => clearTimeout(timeoutId);
  });

  $effect(() => {
    const next = new Set(selectedEntityTypes);
    let changed = false;
    for (const value of entityChoices) {
      if (!ENTITY_OPTIONS.includes(value) && !next.has(value)) {
        next.add(value);
        changed = true;
      }
    }
    if (changed) {
      selectedEntityTypes = next;
    }
  });

  $effect(() => {
    const next = new Set(selectedActions);
    let changed = false;
    for (const value of actionChoices) {
      if (!ACTION_OPTIONS.includes(value) && !next.has(value)) {
        next.add(value);
        changed = true;
      }
    }
    if (changed) {
      selectedActions = next;
    }
  });

  $effect(() => {
    const next = new Set(selectedSources);
    let changed = false;
    for (const value of sourceChoices) {
      if (!SOURCE_OPTIONS.includes(value) && !next.has(value)) {
        next.add(value);
        changed = true;
      }
    }
    if (changed) {
      selectedSources = next;
    }
  });

  async function refresh() {
    guildAuditStore.setLoading(data.serverId, true);
    errorMessage = '';

    try {
      const params = buildParams();
      params.set('serverId', data.serverId);
      params.set('limit', '100');

      const response = await fetch(`/api/guild-audit?${params.toString()}`);
      const body = await response.json();

      if (!response.ok || body?.success === false) {
        throw new Error(body?.error || 'Failed to load audit log');
      }

      const payload = body?.data ?? {};
      guildAuditStore.setEntries(
        data.serverId,
        Array.isArray(payload.entries) ? payload.entries : [],
        Boolean(payload.hasMore),
        typeof payload.nextBefore === 'number' ? payload.nextBefore : null
      );
    } catch (error: any) {
      errorMessage = error?.message || 'Failed to load audit log';
      if (entries.length > 0) toast.error(errorMessage);
    } finally {
      guildAuditStore.setLoading(data.serverId, false);
    }
  }

  async function loadMore() {
    if (!nextBefore) {
      return;
    }

    guildAuditStore.setLoading(data.serverId, true);
    errorMessage = '';

    try {
      const params = buildParams();
      params.set('serverId', data.serverId);
      params.set('limit', '100');
      params.set('before', String(nextBefore));

      const response = await fetch(`/api/guild-audit?${params.toString()}`);
      const body = await response.json();

      if (!response.ok || body?.success === false) {
        throw new Error(body?.error || 'Failed to load more audit entries');
      }

      const payload = body?.data ?? {};
      guildAuditStore.appendOlder(
        data.serverId,
        Array.isArray(payload.entries) ? payload.entries : [],
        Boolean(payload.hasMore),
        typeof payload.nextBefore === 'number' ? payload.nextBefore : null
      );
    } catch (error: any) {
      errorMessage = error?.message || 'Failed to load more audit entries';
      toast.error(errorMessage);
    } finally {
      guildAuditStore.setLoading(data.serverId, false);
    }
  }

  function buildParams(): URLSearchParams {
    const params = new URLSearchParams();
    const entityFilters = [...selectedEntityTypes];
    const actionFilters = [...selectedActions];
    const sourceFilters = [...selectedSources];
    if (entityFilters.length === 1) params.set('entityType', entityFilters[0]);
    if (actionFilters.length === 1) params.set('action', actionFilters[0]);
    if (sourceFilters.length === 1) params.set('source', sourceFilters[0]);
    if (actorUserIdFilter.trim()) params.set('actorUserId', actorUserIdFilter.trim());
    return params;
  }

  function resetFilters() {
    search = '';
    selectedEntityTypes = new Set(entityChoices);
    selectedActions = new Set(actionChoices);
    selectedSources = new Set(sourceChoices);
    actorUserIdFilter = '';
    actorSearch = '';
    actorOptions = [];
    selectedActor = null;
    refresh();
  }

  function toggleSelection(current: Set<string>, value: string): Set<string> {
    const next = new Set(current);
    if (next.has(value)) {
      next.delete(value);
    } else {
      next.add(value);
    }
    return next;
  }

  function selectAllEntityTypes() {
    selectedEntityTypes = new Set(entityChoices);
  }

  function clearEntityTypes() {
    selectedEntityTypes = new Set();
  }

  function selectAllActions() {
    selectedActions = new Set(actionChoices);
  }

  function clearActions() {
    selectedActions = new Set();
  }

  function selectAllSources() {
    selectedSources = new Set(sourceChoices);
  }

  function clearSources() {
    selectedSources = new Set();
  }

  function toggleEntityType(value: string) {
    selectedEntityTypes = toggleSelection(selectedEntityTypes, value);
  }

  function toggleAction(value: string) {
    selectedActions = toggleSelection(selectedActions, value);
  }

  function toggleSource(value: string) {
    selectedSources = toggleSelection(selectedSources, value);
  }

  function summarizeSelection(selected: Set<string>, options: string[], plural: string): string {
    const available = options.filter(Boolean);
    if (available.length === 0) {
      return `No ${plural}`;
    }
    if (selected.size === available.length) {
      return `All ${plural}`;
    }
    if (selected.size === 0) {
      return `No ${plural}`;
    }
    return `${selected.size} of ${available.length} ${plural}`;
  }

  function selectActor(actor: MemberSearchOption) {
    actorDirectory = {
      ...actorDirectory,
      [actor.id]: actor
    };
    selectedActor = actor;
    actorUserIdFilter = actor.id;
    actorSearch = actor.displayName;
    actorOptions = [actor];
    actorPopoverOpen = false;
    refresh();
  }

  function clearActorFilter() {
    const hadActorFilter = Boolean(actorUserIdFilter || selectedActor);
    selectedActor = null;
    actorUserIdFilter = '';
    actorSearch = '';
    actorOptions = [];
    if (hadActorFilter) {
      refresh();
    }
  }

  function actorDisplay(entry: GuildAuditEntry): MemberSearchOption | null {
    if (!entry.actorUserId) {
      return null;
    }
    return actorDirectory[entry.actorUserId] ?? null;
  }

  function actorPresentation(entry: GuildAuditEntry): ActorPresentation {
    const actorKind = (entry.actorKind ?? '').toLowerCase();
    const source = (entry.source ?? '').toLowerCase();
    const actor = actorDisplay(entry);
    if (actor) {
      return {
        displayName: actor.displayName,
        subtitle: actor.username ? `@${actor.username}` : humanize(entry.actorKind ?? 'user'),
        avatarUrl: actor.avatarUrl ?? null
      };
    }

    if (!entry.actorUserId) {
      if (actorKind === 'system' || source === 'system') {
        return { displayName: 'System', subtitle: 'system', avatarUrl: COOLBOT_AVATAR_URL };
      }
      if (source === 'scheduler') {
        return { displayName: 'System', subtitle: 'scheduler', avatarUrl: COOLBOT_AVATAR_URL };
      }
      if (actorKind === 'api_key' || source === 'api_key') {
        return { displayName: 'API Key', subtitle: 'api key', avatarUrl: null };
      }
    }

    if (entry.actorUserId) {
      return {
        displayName: entry.actorUserId,
        subtitle: humanize(entry.actorKind ?? 'user'),
        avatarUrl: null
      };
    }

    return {
      displayName: 'Unknown',
      subtitle: humanize(entry.actorKind ?? 'system'),
      avatarUrl: null
    };
  }

  function initials(value: string | null | undefined): string {
    const source = String(value ?? '').trim();
    if (!source) {
      return 'SY';
    }
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }

  function humanize(value: string | null | undefined): string {
    if (!value) {
      return 'Unknown';
    }
    return value
      .replace(/_/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  function entityPrimaryLabel(entry: GuildAuditEntry): string {
    return String(entry.entityLabel ?? entry.entityId ?? 'Open');
  }

  function showEntityId(entry: GuildAuditEntry): boolean {
    if (!entry.entityId) {
      return false;
    }
    const label = String(entry.entityLabel ?? '').trim();
    const entityId = String(entry.entityId).trim();
    if (!label) {
      return false;
    }
    return label !== entityId;
  }

  function actionLabel(entry: GuildAuditEntry): string {
    if (entry.entityType === 'rsi_compare_member_action' && entry.action === 'updated') {
      return 'synced';
    }
    return entry.action;
  }

  function previewLines<T>(lines: T[], maxLines = 2): T[] {
    return lines.slice(0, maxLines);
  }

  function hasHiddenDetails(entry: GuildAuditEntry): boolean {
    const formattedChanges = formatAuditChanges(entry);
    const metaLines = formatAuditMetadata(entry);
    return (
      formattedChanges.length > 2 ||
      formattedChanges.some((change) => change.lines.length > 2) ||
      metaLines.length > 2
    );
  }

  function previewChangeSummaries(entry: GuildAuditEntry, maxItems = 2): string[] {
    return formatAuditChanges(entry)
      .slice(0, maxItems)
      .map(({ fieldLabel, lines }) => {
        const preview = lines[0]?.trim();
        return preview ? `${fieldLabel}: ${preview}` : fieldLabel;
      });
  }

  function openDetails(entry: GuildAuditEntry) {
    selectedDetailEntry = entry;
    detailsOpen = true;
  }

  function entityHref(entry: GuildAuditEntry): string | null {
    const serverId = data.serverId;
    switch (entry.entityType) {
      case 'voice_coordination':
        return entry.entityId?.startsWith('roster-') ? `/u/${serverId}/roster/${entry.entityId.slice(7)}#voice-coordination` : entry.entityId && entry.entityId !== 'server' ? `/u/${serverId}/comms/${entry.entityId}` : `/u/${serverId}/comms/relays`;
      case 'federation_voice':
        return `/u/${serverId}/roster/federation`;
      case 'guild_config':
        return `/u/${serverId}/edit`;
      case 'roster':
        return entry.entityId ? `/u/${serverId}/roster/${entry.entityId}` : `/u/${serverId}/roster/list`;
      case 'roster_showcase_config':
        return `/u/${serverId}/roster/showcase`;
      case 'roster_vote_config':
        return `/u/${serverId}/roster/vote/config`;
      case 'poll':
      case 'poll_vote':
        return entry.entityId ? `/u/${serverId}/poll/${entry.entityId}` : `/u/${serverId}/poll/list`;
      case 'workflow':
        return entry.entityId ? `/u/${serverId}/workflow/${entry.entityId}/edit` : `/u/${serverId}/workflow`;
      case 'global_variable':
        return `/u/${serverId}/workflow/variables`;
      case 'api_key':
        return `/u/${serverId}/apikeys`;
      case 'componentsv2':
        return `/u/${serverId}/components/list`;
      case 'guild_kb_article':
        return entry.entityId ? `/u/${serverId}/kb/${entry.entityId}` : `/u/${serverId}/kb`;
      case 'ticket_category':
        return `/u/${serverId}/tickets/categories`;
      case 'ticket':
        return entry.entityId ? `/u/${serverId}/tickets/${entry.entityId}` : `/u/${serverId}/tickets`;
      case 'rsi_compare_config':
        return `/u/${serverId}/compare/config`;
      case 'rsi_compare_report':
      case 'rsi_compare_member_action':
        return `/u/${serverId}/compare/reports`;
      default:
        return null;
    }
  }
</script>

<Page>
  <PageToolbar>
    <Input bind:value={search} class="h-8 w-56" placeholder="Search entries..." />

    <Popover>
      <PopoverTrigger class="inline-flex h-8 min-w-[10rem] items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
        {summarizeSelection(selectedEntityTypes, entityChoices, 'entities')}
        <ChevronDown class="h-4 w-4 opacity-50" />
      </PopoverTrigger>
      <PopoverContent class="w-[260px] p-0" align="start">
        <div class="flex items-center justify-between border-b px-3 py-2">
          <span class="text-sm font-medium">Show only</span>
          <div class="flex gap-1">
            <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllEntityTypes}>All</Button>
            <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={clearEntityTypes}>None</Button>
          </div>
        </div>
        <ScrollArea class="h-[240px] rounded-b-md border-t border-border/50">
          <div class="p-2 space-y-1">
            {#each entityChoices as option}
              <label class="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm cursor-pointer hover:bg-accent">
                <Checkbox checked={selectedEntityTypes.has(option)} onCheckedChange={() => toggleEntityType(option)} />
                <span>{humanize(option)}</span>
              </label>
            {/each}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>

    <Popover>
      <PopoverTrigger class="inline-flex h-8 min-w-[10rem] items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
        {summarizeSelection(selectedActions, actionChoices, 'actions')}
        <ChevronDown class="h-4 w-4 opacity-50" />
      </PopoverTrigger>
      <PopoverContent class="w-[240px] p-0" align="start">
        <div class="flex items-center justify-between border-b px-3 py-2">
          <span class="text-sm font-medium">Show only</span>
          <div class="flex gap-1">
            <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllActions}>All</Button>
            <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={clearActions}>None</Button>
          </div>
        </div>
        <ScrollArea class="h-[240px] rounded-b-md border-t border-border/50">
          <div class="p-2 space-y-1">
            {#each actionChoices as option}
              <label class="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm cursor-pointer hover:bg-accent">
                <Checkbox checked={selectedActions.has(option)} onCheckedChange={() => toggleAction(option)} />
                <span>{humanize(option)}</span>
              </label>
            {/each}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>

    <Popover>
      <PopoverTrigger class="inline-flex h-8 min-w-[10rem] items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
        {summarizeSelection(selectedSources, sourceChoices, 'sources')}
        <ChevronDown class="h-4 w-4 opacity-50" />
      </PopoverTrigger>
      <PopoverContent class="w-[220px] p-0" align="start">
        <div class="flex items-center justify-between border-b px-3 py-2">
          <span class="text-sm font-medium">Show only</span>
          <div class="flex gap-1">
            <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={selectAllSources}>All</Button>
            <Button variant="ghost" size="sm" class="h-7 text-xs" onclick={clearSources}>None</Button>
          </div>
        </div>
        <ScrollArea class="h-[220px] rounded-b-md border-t border-border/50">
          <div class="p-2 space-y-1">
            {#each sourceChoices as option}
              <label class="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm cursor-pointer hover:bg-accent">
                <Checkbox checked={selectedSources.has(option)} onCheckedChange={() => toggleSource(option)} />
                <span>{humanize(option)}</span>
              </label>
            {/each}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>

    <Popover bind:open={actorPopoverOpen}>
      <PopoverTrigger class="inline-flex h-8 min-w-[10rem] items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm hover:bg-accent hover:text-accent-foreground">
        <span class="truncate">{selectedActor ? selectedActor.displayName : 'All actors'}</span>
        <ChevronDown class="h-4 w-4 opacity-50" />
      </PopoverTrigger>
      <PopoverContent class="w-[320px] p-0" align="start">
        <div class="border-b px-3 py-3">
          <div class="relative">
            <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input bind:value={actorSearch} class="pl-9" placeholder="Search members by name..." />
          </div>
        </div>
        <ScrollArea class="h-[240px] rounded-b-md border-t border-border/50">
          <div class="p-2 space-y-1">
            <button class="flex w-full items-center justify-between rounded-sm px-2 py-2 text-left text-sm hover:bg-accent" onclick={clearActorFilter}>
              <span>All actors</span>
              {#if !selectedActor}
                <Badge variant="secondary">Current</Badge>
              {/if}
            </button>
            {#if actorLoading}
              <div class="flex items-center gap-2 px-2 py-2 text-sm text-muted-foreground">
                <LoaderCircle class="h-4 w-4 animate-spin" />
                Searching members...
              </div>
            {:else if actorSearch.trim().length >= 2 && actorOptions.length === 0}
              <div class="px-2 py-2 text-sm text-muted-foreground">No matching members.</div>
            {:else if actorSearch.trim().length < 2}
              <div class="px-2 py-2 text-sm text-muted-foreground">Type at least 2 characters to search.</div>
            {/if}
            {#each actorOptions as actor}
              <button class="flex w-full items-center justify-between rounded-sm px-2 py-2 text-left hover:bg-accent" onclick={() => selectActor(actor)}>
                <div class="flex min-w-0 items-center gap-3">
                  <Avatar class="h-8 w-8 shrink-0">
                    <AvatarImage src={actor.avatarUrl} alt={actor.displayName} />
                    <AvatarFallback>{initials(actor.displayName)}</AvatarFallback>
                  </Avatar>
                  <div class="min-w-0">
                    <div class="truncate text-sm font-medium">{actor.displayName}</div>
                    <div class="truncate text-xs text-muted-foreground">@{actor.username}</div>
                  </div>
                </div>
                {#if selectedActor?.id === actor.id}
                  <Badge variant="secondary">Selected</Badge>
                {/if}
              </button>
            {/each}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>

    {#snippet actions()}
      <span class="text-xs tabular-nums text-muted-foreground">{filteredEntries.length} visible</span>
      {#if selectedActor}
        <Button variant="ghost" size="sm" onclick={clearActorFilter} disabled={loading}>
          <X class="mr-2 h-4 w-4" />
          Clear Actor
        </Button>
      {/if}
      <Button variant="outline" size="sm" onclick={resetFilters} disabled={loading}>Reset</Button>
      <Button size="sm" onclick={refresh} disabled={loading}>Apply Filters</Button>
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if loading && entries.length === 0}
      <PageState variant="loading" skeleton="table" />
    {:else if errorMessage && entries.length === 0}
      <PageState variant="error" title="Failed to load audit log" message={errorMessage} onRetry={refresh} />
    {:else if filteredEntries.length === 0}
      <PageState variant="empty" title="No audit entries match the current filters" />
    {:else}
      <table class="w-full caption-bottom text-sm">
        <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
          <Table.Row>
            <Table.Head class="h-9">When</Table.Head>
            <Table.Head class="h-9">Action</Table.Head>
            <Table.Head class="h-9">Entity</Table.Head>
            <Table.Head class="h-9">Actor</Table.Head>
            <Table.Head class="h-9">Source</Table.Head>
            <Table.Head class="h-9">Changes</Table.Head>
            <Table.Head class="h-9">Metadata</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each filteredEntries as entry (entry.snowflakeID ?? `${entry.entityType}:${entry.entityId ?? ''}:${entry.action}:${entry.createdAt}`)}
            <Table.Row class="align-top">
              <Table.Cell class="min-w-40 font-mono text-[0.8125rem] tabular-nums text-muted-foreground">
                {formatAuditTimestamp(entry.createdAt)}
              </Table.Cell>
              <Table.Cell>
                <div class="space-y-2">
                  <Badge variant="secondary">{humanize(actionLabel(entry))}</Badge>
                  <div class="text-xs text-muted-foreground">{humanize(entry.actorKind ?? 'user')}</div>
                </div>
              </Table.Cell>
              <Table.Cell>
                <div class="space-y-2">
                  <Badge variant="outline">{humanize(entry.entityType)}</Badge>
                  {#if entityHref(entry)}
                    <a class="block max-w-[15rem] truncate text-sm font-medium text-primary underline-offset-4 hover:underline" href={entityHref(entry) ?? '#'}>
                      {entityPrimaryLabel(entry)}
                    </a>
                  {:else}
                    <div class="max-w-[15rem] truncate text-sm font-medium">{entityPrimaryLabel(entry)}</div>
                  {/if}
                  {#if showEntityId(entry)}
                    <div class="max-w-[15rem] truncate font-mono text-[0.8125rem] text-muted-foreground">{entry.entityId}</div>
                  {/if}
                </div>
              </Table.Cell>
              <Table.Cell class="text-sm">
                {@const actor = actorPresentation(entry)}
                <div class="flex min-w-0 items-center gap-3">
                  <Avatar class="h-8 w-8 shrink-0">
                    <AvatarImage src={actor.avatarUrl} alt={actor.displayName} />
                    <AvatarFallback>{initials(actor.displayName)}</AvatarFallback>
                  </Avatar>
                  <div class="min-w-0 space-y-1">
                    <div class="truncate">{actor.displayName}</div>
                    {#if actor.subtitle}
                      <div class="truncate text-xs text-muted-foreground">{actor.subtitle}</div>
                    {/if}
                  </div>
                </div>
              </Table.Cell>
              <Table.Cell>
                <Badge variant="muted">{humanize(entry.source)}</Badge>
              </Table.Cell>
              <Table.Cell class="min-w-56 max-w-sm">
                {@const showDetailsButton = hasHiddenDetails(entry)}
                {@const formattedChanges = formatAuditChanges(entry)}
                {#if formattedChanges.length > 0}
                  <div class="space-y-1 text-xs">
                    {#each previewChangeSummaries(entry, 2) as line}
                      <div class="overflow-hidden text-ellipsis leading-tight text-muted-foreground">{line}</div>
                    {/each}
                    {#if formattedChanges.length > 2}
                      <div class="text-[11px] text-muted-foreground">+{formattedChanges.length - 2} more changes</div>
                    {/if}
                  </div>
                {:else}
                  <span class="text-muted-foreground">—</span>
                {/if}
                {#if showDetailsButton}
                  <button class="text-[11px] font-medium leading-tight text-primary underline-offset-4 hover:underline" onclick={() => openDetails(entry)}>
                    Details
                  </button>
                {/if}
              </Table.Cell>
              <Table.Cell class="min-w-64 max-w-sm">
                {@const metaLines = formatAuditMetadata(entry)}
                {#if metaLines.length > 0}
                  <div class="space-y-1.5 text-xs text-muted-foreground">
                    {#each previewLines(metaLines, 2) as line, i}
                      <div class="overflow-hidden text-ellipsis leading-tight">{line}</div>
                    {/each}
                    {#if metaLines.length > 2}
                      <div class="text-[11px] text-muted-foreground">+{metaLines.length - 2} more lines</div>
                    {/if}
                  </div>
                {:else}
                  <span class="text-muted-foreground">—</span>
                {/if}
              </Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </table>

      {#if hasMore}
        <div class="flex justify-center border-t border-border p-4">
          <Button variant="outline" onclick={loadMore} disabled={loading}>Load More</Button>
        </div>
      {/if}
    {/if}
  </PageBody>
</Page>
<Dialog.Root bind:open={detailsOpen}>
  <Dialog.Content class="max-h-[85vh] overflow-hidden sm:max-w-3xl">
    <Dialog.Header>
      <Dialog.Title>{selectedDetailEntry ? humanize(actionLabel(selectedDetailEntry)) : 'Audit details'}</Dialog.Title>
      {#if selectedDetailEntry}
        <Dialog.Description>
          {humanize(selectedDetailEntry.entityType)} {entityPrimaryLabel(selectedDetailEntry)}
        </Dialog.Description>
      {/if}
    </Dialog.Header>

    {#if selectedDetailEntry}
      {@const actor = actorPresentation(selectedDetailEntry)}
      {@const detailChanges = formatAuditChanges(selectedDetailEntry)}
      {@const detailMetadata = formatAuditMetadata(selectedDetailEntry)}
      <div class="grid gap-4 overflow-y-auto pr-1 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Panel bodyClass="p-4"><div class="space-y-3">
            <div class="flex items-center gap-3">
              <Avatar class="h-10 w-10 shrink-0">
                <AvatarImage src={actor.avatarUrl} alt={actor.displayName} />
                <AvatarFallback>{initials(actor.displayName)}</AvatarFallback>
              </Avatar>
              <div class="min-w-0">
                <div class="truncate text-sm font-medium">{actor.displayName}</div>
                {#if actor.subtitle}
                  <div class="truncate text-xs text-muted-foreground">{actor.subtitle}</div>
                {/if}
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              <Badge variant="secondary">{humanize(actionLabel(selectedDetailEntry))}</Badge>
              <Badge variant="outline">{humanize(selectedDetailEntry.entityType)}</Badge>
              <Badge variant="outline">{humanize(selectedDetailEntry.source)}</Badge>
            </div>
            <div class="text-xs text-muted-foreground">{formatAuditTimestamp(selectedDetailEntry.createdAt)}</div>
          </div><div class="space-y-2 pt-3 text-sm">
            <div>
              <div class="text-xs uppercase tracking-wide text-muted-foreground">Entity</div>
              <div class="font-medium">{entityPrimaryLabel(selectedDetailEntry)}</div>
              {#if showEntityId(selectedDetailEntry)}
                <div class="break-all text-xs text-muted-foreground">{selectedDetailEntry.entityId}</div>
              {/if}
            </div>
            {#if entityHref(selectedDetailEntry)}
              <a class="text-sm font-medium text-primary underline-offset-4 hover:underline" href={entityHref(selectedDetailEntry) ?? '#'}>
                Open object
              </a>
            {/if}
          </div>
        </Panel>

        <div class="space-y-4">
          <Panel title="Changes">
              {#if detailChanges.length > 0}
                <div class="space-y-2 text-sm">
                  {#each detailChanges as { fieldLabel, lines }}
                    <div class="rounded-md border border-border/60 px-3 py-2">
                      <div class="font-medium text-foreground">{fieldLabel}</div>
                      {#each lines as line}
                        <div class="break-words leading-relaxed text-muted-foreground">{line}</div>
                      {/each}
                    </div>
                  {/each}
                </div>
              {:else}
                <div class="text-sm text-muted-foreground">No field-level changes captured.</div>
              {/if}
            </Panel>

          <Panel title="Metadata">
              {#if detailMetadata.length > 0}
                <div class="space-y-2 text-sm text-muted-foreground">
                  {#each detailMetadata as line}
                    <div class="break-words rounded-md border border-border/60 px-3 py-2">{line}</div>
                  {/each}
                </div>
              {:else}
                <div class="text-sm text-muted-foreground">No metadata captured.</div>
              {/if}
            </Panel>
        </div>
      </div>
    {/if}
  </Dialog.Content>
</Dialog.Root>
