<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';

  // Redirect to the guild-style editor (same UX as guild KB)
  onMount(() => {
    const query = $page.url.search.toString();
    goto(`/u/owner/kb/new/edit${query ? `?${query}` : ''}`, { replaceState: true });
  });
</script>

<svelte:head>
  <title>New article - KB - Owner</title>
</svelte:head>

<div class="container max-w-4xl py-6 text-muted-foreground text-sm">Redirecting…</div>
