<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { getWSClient } from '$lib/client/wsClient';
  import { collabActiveUsers, collabCursors } from '$lib/stores/collaborationStore';
  import { colorFromId } from '$lib/utils/collabColors';
  import { Users } from 'lucide-svelte';
  import { Avatar, AvatarImage, AvatarFallback } from '$lib/components/ui/avatar';

  const ENTITY_TYPE = 'roster';
  const FIELD_LABELS: Record<string, string> = {
    title: 'Name',
    description: 'Description',
    location: 'Location',
    tags: 'Tags',
    vcGroups: 'VC Groups',
    mediaUrls: 'Media',
    startTime: 'Start time',
    readyTimeOffset: 'Ready offset',
    recurrence: 'Recurrence'
  };

  export type MemberProfile = { avatar_url?: string; user_name?: string };

  interface Props {
    rosterId: string;
    apiBaseUrl: string;
    /** Current user's Discord ID - excluded from "others" count */
    currentUserId?: string | null;
    /** Optional map of userId -> profile (avatar_url, user_name) from bulk-members */
    memberProfiles?: Record<string, MemberProfile> | null;
  }

  let { rosterId, apiBaseUrl, currentUserId = null, memberProfiles = null }: Props = $props();

  const activeUsers = collabActiveUsers(ENTITY_TYPE, rosterId);
  const cursorsStore = collabCursors(ENTITY_TYPE, rosterId);

  let othersCount = $derived.by(() => {
    const users = $activeUsers;
    if (!users || users.size === 0) return 0;
    if (currentUserId && users.has(currentUserId)) {
      return users.size - 1;
    }
    return users.size;
  });

  /** Other users with their current field (from cursor) for display */
  let othersWithFields = $derived.by(() => {
    const users = $activeUsers;
    const cursors = $cursorsStore;
    if (!users || users.size === 0) return [];
    const list: Array<{ userId: string; fieldLabel: string }> = [];
    users.forEach((_, userId) => {
      if (currentUserId && userId === currentUserId) return;
      const entries = cursors?.get(userId) ?? [];
      const field = entries.length > 0 ? entries[0].field : null;
      list.push({
        userId,
        fieldLabel: field ? (FIELD_LABELS[field] ?? field) : 'Viewing'
      });
    });
    return list;
  });

  function displayLabel(userId: string): string {
    const p = memberProfiles?.[userId];
    if (p?.user_name) return p.user_name;
    if (!userId || userId.length < 2) return '?';
    return 'User ' + userId.slice(-4);
  }

  let visibilityHandler: (() => void) | null = null;
  let presenceIntervalId: ReturnType<typeof setInterval> | null = null;
  let unsubscribeState: (() => void) | null = null;

  function setupCollab(wsClient: import('$lib/client/wsClient').WebSocketClient) {
    const targets = [{ entityType: ENTITY_TYPE, entityId: rosterId }];
    wsClient.collabSubscribe(targets);
    wsClient.updatePresence(ENTITY_TYPE, rosterId, 'active');

    const updatePresenceFromVisibility = () => {
      if (!wsClient.isConnected()) return;
      const status = document.visibilityState === 'visible' ? 'active' : 'idle';
      wsClient.updatePresence(ENTITY_TYPE, rosterId, status);
    };
    visibilityHandler = updatePresenceFromVisibility;
    document.addEventListener('visibilitychange', updatePresenceFromVisibility);
    presenceIntervalId = setInterval(updatePresenceFromVisibility, 30_000);
  }

  onMount(() => {
    if (!rosterId || !apiBaseUrl) return;

    const wsClient = getWSClient(apiBaseUrl);
    if (wsClient.isConnected()) {
      setupCollab(wsClient);
      return;
    }

    unsubscribeState = wsClient.onStateChange((state) => {
      if (state === 'connected') {
        unsubscribeState?.();
        unsubscribeState = null;
        setupCollab(wsClient);
      }
    });
  });

  onDestroy(() => {
    unsubscribeState?.();
    unsubscribeState = null;
    if (visibilityHandler) {
      document.removeEventListener('visibilitychange', visibilityHandler);
      visibilityHandler = null;
    }
    if (presenceIntervalId !== null) {
      clearInterval(presenceIntervalId);
      presenceIntervalId = null;
    }
    if (!rosterId || !apiBaseUrl) return;

    try {
      const wsClient = getWSClient(apiBaseUrl);
      if (wsClient.isConnected()) {
        wsClient.collabUnsubscribe([{ entityType: ENTITY_TYPE, entityId: rosterId }]);
      }
    } catch (_) {
      // ignore if client torn down
    }
  });
</script>

<div
  class="inline-flex items-center gap-2 px-2 py-1.5 rounded-md text-xs bg-muted/60 text-muted-foreground"
  title={othersCount > 0 ? `${othersCount} other${othersCount === 1 ? '' : 's'} viewing this roster` : 'Collaboration'}
>
  <Users class="h-3.5 w-3.5 shrink-0" />
  {#if othersCount > 0}
    <span class="sr-only">{othersCount} other{othersCount === 1 ? '' : 's'} viewing</span>
    <div class="flex items-center gap-1.5" aria-hidden="true">
      {#each othersWithFields as { userId, fieldLabel }}
        {@const profile = memberProfiles?.[userId]}
        <div
          class="flex items-center gap-1.5 rounded-full border-2 border-background pl-0.5 pr-2 py-0.5 shadow-sm text-white text-[10px] font-medium"
          style="background-color: {colorFromId(userId)};"
          title="{displayLabel(userId)} – {fieldLabel}"
        >
          {#if profile?.avatar_url}
            <Avatar class="size-5 rounded-full ring-1 ring-white/50 shrink-0">
              <AvatarImage src={profile.avatar_url} alt={profile.user_name} />
              <AvatarFallback class="text-[9px] bg-white/30">{displayLabel(userId).slice(0, 2)}</AvatarFallback>
            </Avatar>
          {:else}
            <span class="flex size-5 shrink-0 items-center justify-center rounded-full bg-white/30 text-[9px]">{displayLabel(userId).slice(0, 2)}</span>
          {/if}
          <span class="max-w-[72px] truncate">{fieldLabel}</span>
        </div>
      {/each}
    </div>
  {:else}
    <span>Only you</span>
  {/if}
</div>
