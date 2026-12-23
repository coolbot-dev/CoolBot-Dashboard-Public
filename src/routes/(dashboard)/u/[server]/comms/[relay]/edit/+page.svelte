<script lang="ts">import { page } from '$app/state';import CommsWorkspace from '$lib/components/voice-coordination/CommsWorkspace.svelte';</script>
<CommsWorkspace mode="editor" relayId={page.params.relay==='new'?'':page.params.relay!}/>
