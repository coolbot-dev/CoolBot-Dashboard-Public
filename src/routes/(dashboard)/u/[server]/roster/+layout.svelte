<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { beforeNavigate, preloadCode } from '$app/navigation';
  import { rosterStore } from '$lib/stores/rosterStore';
  import { wsStore } from '$lib/stores/wsStore';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import { destroyRosterTour } from '$lib/roster/rosterTourEngine';
  import type { PageData } from './$types';

  beforeNavigate(() => {
    destroyRosterTour();
  });

  let { data, children } = $props<{ data: PageData; children?: import('svelte').Snippet }>();

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const hasCreateOrManage = $derived(Boolean(data.canCreateRoster || data.canManageRoster));

  let showRevalidating = $state(false);
  let revalidatingTimer: ReturnType<typeof setTimeout> | null = null;
  let prevWsState = $state<'connecting' | 'connected' | 'disconnected' | 'error'>('disconnected');
  let wsReconnectInitialized = $state(false);

  $effect(() => {
    if ($rosterStore.revalidating) {
      if (!revalidatingTimer) {
        revalidatingTimer = setTimeout(() => {
          showRevalidating = true;
          revalidatingTimer = null;
        }, 500);
      }
    } else {
      if (revalidatingTimer) {
        clearTimeout(revalidatingTimer);
        revalidatingTimer = null;
      }
      showRevalidating = false;
    }
  });

  // Refetch rosters when WS reconnects (skip first run so we don't double-fetch on initial load)
  $effect(() => {
    const wsState = $wsStore.state;
    if (!wsReconnectInitialized) {
      prevWsState = wsState;
      wsReconnectInitialized = true;
      return;
    }
    const shouldRevalidate = (prevWsState !== 'connected' && wsState === 'connected') && Boolean(serverId);
    prevWsState = wsState;
    if (shouldRevalidate) {
      void rosterStore.revalidateRosters(serverId!, hasCreateOrManage, false);
    }
  });

  onMount(() => {
    if (!serverId) return;

    void Promise.all([
      preloadCode(`/u/${serverId}/roster/list`),
      preloadCode(`/u/${serverId}/roster/calendar`)
    ]);
  });

  $effect(() => {
    if (!serverId) return;
    void rosterStore.loadRosters(serverId, hasCreateOrManage);
  });

  onDestroy(() => {
    if (revalidatingTimer) {
      clearTimeout(revalidatingTimer);
      revalidatingTimer = null;
    }
  });
</script>

<div class="relative flex h-full min-h-0 flex-col">
  {#if showRevalidating}
    <div
      class="pointer-events-none absolute right-3 bottom-3 z-20 flex items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground"
      role="status"
    >
      <LoadingSpinner size="small" />
      <span>Updating roster data...</span>
    </div>
  {/if}
  <div class="min-h-0 flex-1">
    {@render children?.()}
  </div>
</div>