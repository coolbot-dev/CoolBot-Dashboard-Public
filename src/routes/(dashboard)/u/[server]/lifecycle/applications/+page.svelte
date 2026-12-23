<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { Page, PageState } from '$lib/components/page';

  onMount(() => {
    const serverId = $page.params.server;
    if (serverId) goto(`/u/${serverId}/lifecycle/core`, { replaceState: true });
  });
</script>

<svelte:head>
  <title>Redirecting…</title>
</svelte:head>

<Page>
  <PageState variant="empty" title="Redirecting…" />
</Page>
