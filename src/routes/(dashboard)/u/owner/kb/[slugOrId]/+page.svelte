<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';

  // Redirect to the guild-style editor (same UX as guild KB)
  onMount(() => {
    const slugOrId = $page.params.slugOrId;
    if (slugOrId) {
      const query = $page.url.search.toString();
      goto(`/u/owner/kb/${encodeURIComponent(slugOrId)}/edit${query ? `?${query}` : ''}`, { replaceState: true });
    }
  });
</script>

<svelte:head>
  <title>KB - Owner</title>
</svelte:head>

<div class="container max-w-4xl py-6 text-muted-foreground text-sm">Redirecting to editor…</div>
