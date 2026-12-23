<script lang="ts">
  import { page } from '$app/stores';
  import RosterAutomationWorkspace from '$lib/components/roster/RosterAutomationWorkspace.svelte';
</script>

<svelte:head><title>Roster workflows</title></svelte:head>
{#key `${$page.params.server}/${$page.params.rosterid}`}
  <RosterAutomationWorkspace serverId={$page.params.server ?? ''} initialRosterId={$page.params.rosterid ?? ''} />
{/key}
