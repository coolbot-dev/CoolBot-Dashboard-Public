<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { browser } from '$app/environment';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const embedId = $derived(page.params.embedid);
  
  // Redirect to new edit page with query param
  $effect(() => {
    if (browser && serverId && embedId) {
      goto(`/u/${serverId}/embeds/edit?id=${embedId}`, { replaceState: true });
    }
  });
</script>



