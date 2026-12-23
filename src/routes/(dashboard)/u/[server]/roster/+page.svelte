<script lang="ts">
  import { goto } from '$app/navigation';
  import { browser } from '$app/environment';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  
  // Redirect to list page (client-side only)
  $effect(() => {
    if (browser && serverId) {
      goto(`/u/${serverId}/roster/list`, { replaceState: true });
    }
  });
</script>

