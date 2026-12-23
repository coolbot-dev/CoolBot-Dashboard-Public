<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { Page, PageState } from '$lib/components/page';

	// Client-side fallback if user lands here without server redirect
	onMount(() => {
		const serverId = $page.params.server;
		if (serverId) goto(`/u/${serverId}/compare/v2`, { replaceState: true });
	});
</script>

<svelte:head>
	<title>Redirecting…</title>
</svelte:head>

<Page>
	<PageState variant="empty" title="Redirecting to Compare…" />
</Page>
