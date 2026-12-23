<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { preloadCode } from '$app/navigation';
  import { serverStore } from '$lib/stores/serverStore';
  import { getWSClient } from '$lib/client/wsClient';
  import { seedGuild, setCurrentGuildMentionServer } from '$lib/stores/discordMentionStore';

  let { data, children } = $props();


  $effect(() => {
    if (data.serverId) {
      setCurrentGuildMentionServer(data.serverId);
    }
    if (data.serverId && data.server) {
      seedGuild(data.serverId, data.server);
    }
  });

  onDestroy(() => {
    setCurrentGuildMentionServer('');
  });
  // Subscribe to this guild's WebSocket events (config, permissions) so sidebar updates without refresh
  onMount(() => {
    const apiBaseUrl = (data as any).apiBaseUrl;
    if (apiBaseUrl && data.serverId) {
      const wsClient = getWSClient(apiBaseUrl);
      if (wsClient.isConnected()) {
        wsClient.subscribe([data.serverId], true);
      } else {
        wsClient.onStateChange((state) => {
          if (state === 'connected') {
            wsClient.subscribe([data.serverId], true);
          }
        });
      }
    }
  });

  // Initialize server store with data from server
  onMount(() => {
    if (data.serverId && data.userId && data.server && data.permissions) {
      // Try to load from localStorage first for immediate display
      const cached = serverStore.loadFromStorage(data.serverId);
      
      // Initialize store with fresh data (will update if cached exists)
      serverStore.initialize({
        server: data.server,
        config: data.config || null,
        permissions: data.permissions,
        rosterPermissions: data.rosterPermissions,
        pollPermissions: data.pollPermissions,
        rosterShowcaseEnabled: data.rosterShowcaseEnabled,
        serverId: data.serverId,
        userId: data.userId,
        lastUpdated: Date.now()
      });
    }
  });
  
  // Prefetch all pages user has access to in background
  onMount(async () => {
    if (data.serverId && data.userId && data.permissions) {
      const prefetchKey = `server-prefetch-v1:${data.serverId}`;
      let shouldPrefetchData = true;

      try {
        shouldPrefetchData = sessionStorage.getItem(prefetchKey) !== '1';
      } catch {
        shouldPrefetchData = true;
      }

      if (shouldPrefetchData) {
        try {
          sessionStorage.setItem(prefetchKey, '1');
        } catch {
          // ignore storage errors
        }
      }
      
      // Preload only primary routes on mount to reduce serverless burst (others preload on sidebar hover)
      const basePath = `/u/${data.serverId}`;
      const prefetchPromises: Promise<any>[] = [];
      const permissions = data.permissions;

      if (permissions.rosters) {
        prefetchPromises.push(preloadCode(`${basePath}/roster/list`).catch(() => {}));
        prefetchPromises.push(preloadCode(`${basePath}/roster/calendar`).catch(() => {}));
      }
      if (permissions.lifecycle || permissions.activity) {
        prefetchPromises.push(preloadCode(`${basePath}/lifecycle`).catch(() => {}));
      }
      
      // Fire and forget
      void Promise.all(prefetchPromises);
    }
  });
</script>

{#if children}{@render children()}{/if}
