<script lang="ts">
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { Page, PageState } from '$lib/components/page';

  // Server load redirects to /kb/new/edit; client fallback if needed
  onMount(() => {
    const serverId = $page.params.server;
    if (serverId) {
      const query = $page.url.search.toString();
      goto(`/u/${serverId}/kb/new/edit${query ? `?${query}` : ''}`, { replaceState: true });
    }
  });
</script>

<svelte:head>
  <title>New article - Guild KB</title>
</svelte:head>

<Page>
  <PageState variant="empty" title="Redirecting…" />
</Page>
