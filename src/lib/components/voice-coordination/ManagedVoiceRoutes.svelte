<script lang="ts">
  import { onMount } from 'svelte';
  import { voiceRequest } from '$lib/client/voiceCoordination';
  import { Switch } from '$lib/components/ui/switch';
  import { Button } from '$lib/components/ui/button';
  import type { VoiceOption } from '$lib/types/voiceCoordination';
  let { guildId, relayId, selected = [] }: { guildId: string; relayId: string; selected?: string[] } = $props();
  let routes=$state<VoiceOption[]>([]), choices=$state([...selected]), error=$state(''), busy=$state(false), notice=$state('');
  onMount(()=>{const abort=new AbortController();voiceRequest<{routes:VoiceOption[]}>(guildId,'/managed/routes','GET',undefined,abort.signal).then(d=>routes=d.routes).catch(e=>{if(!abort.signal.aborted)error=e.message;});return()=>abort.abort();});
  async function save(){busy=true;error='';try{await voiceRequest(guildId,`/${relayId}/managed-routes`,'POST',{routes:choices});notice='Routes saved.';}catch(e){error=e instanceof Error?e.message:'Could not save managed routes.';}finally{busy=false;}}
</script>
<section class="border-t border-border pt-5 text-sm"><h3 class="font-medium">Include managed voice channels</h3><div class="space-y-4 pt-4">{#if notice}<p role="status">{notice}</p>{/if}{#if error}<p role="alert" class="text-destructive">{error}</p>{/if}{#each routes as r}<label class="flex items-center gap-2"><Switch checked={choices.includes(r.id)} disabled={busy} onCheckedChange={checked=>choices=checked?[...choices,r.id]:choices.filter(id=>id!==r.id)} />{r.name}</label>{/each}<Button variant="outline" disabled={busy} onclick={save}>Save routes</Button><p class="text-xs text-muted-foreground">Only occupied channels whose owner opted in are included. Owners can use /coordination participate to opt in or out.</p></div></section>
