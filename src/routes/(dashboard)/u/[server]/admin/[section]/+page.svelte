<script lang="ts">
  import GuildAdministrationEditor from '$lib/components/server/GuildAdministrationEditor.svelte';
  let { data } = $props();
</script>
<GuildAdministrationEditor serverId={data.serverId} section={data.section} payload={data.payload} />
