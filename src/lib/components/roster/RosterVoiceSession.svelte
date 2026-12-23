<script lang="ts">
  import { onMount } from 'svelte';
  import { voiceRequest } from '$lib/client/voiceCoordination';
  import { observeVoice } from '$lib/client/voiceRealtime';
  import { Button } from '$lib/components/ui/button';
  import { Volume2, Square, Play } from 'lucide-svelte';
  import type { VoiceSession } from '$lib/types/voiceCoordination';
  let { guildId, rosterId, groups, channels, canManage = false }: { guildId:string;rosterId:string;groups:Record<string,{name:string}>;channels:Record<string,string>;canManage?:boolean } = $props();
  let session=$state<VoiceSession|null>(null),error=$state(''),busy=$state(false),stale=$state(false);
  const live=$derived(!!session&&['LIVE','DEGRADED','CONNECTING'].includes(session.state));
  const label=(id:string)=>Object.entries(channels??{}).find(([,ch])=>ch===id)?.[0];
  async function load(signal?:AbortSignal){try{session=(await voiceRequest<{session:VoiceSession}>(guildId,`/roster/${rosterId}`,'GET',undefined,signal)).session;stale=false;}catch(e){if(!signal?.aborted){stale=true;error=e instanceof Error?e.message:'Could not refresh voice state.';}}}
  onMount(()=>{if(!canManage)return;const abort=new AbortController();void load(abort.signal);const off=observeVoice(guildId,()=>void load(abort.signal),()=>stale=true);const timer=setInterval(()=>{if(!document.hidden)void load(abort.signal);},3000);return()=>{abort.abort();clearInterval(timer);off();};});
  async function toggle(){busy=true;error='';try{await voiceRequest(guildId,`/roster/${rosterId}/${live?'stop':'start'}`,'POST',{requestId:crypto.randomUUID(),expectedGeneration:session?.generation});await load();}catch(e){error=e instanceof Error?e.message:'Voice action failed.';}finally{busy=false;}}
</script>
{#if canManage}<section id="voice-coordination" class="space-y-4 border-y border-border py-5"><div class="flex flex-wrap items-center justify-between gap-3"><h2 class="flex items-center gap-2 text-base font-medium"><Volume2 class="size-4"/>Comms</h2><div class="flex items-center gap-3"><span class="text-xs text-muted-foreground">{stale?'State unavailable':session?.state??'Loading…'}</span><Button variant="outline" disabled={busy||stale||!session} onclick={toggle}>{#if live}<Square class="size-3"/>Stop relay{:else}<Play class="size-3"/>Start relay{/if}</Button></div></div>{#if error||session?.error}<p role="alert" class="text-sm text-destructive">{error||session?.error}</p>{/if}{#each session?.endpoints??[] as endpoint}<div class="flex justify-between gap-3 text-sm"><span>{groups[label(endpoint.channelId)??'']?.name??'Voice channel'}{endpoint.source?' →':''}</span><span class="text-xs text-muted-foreground">{endpoint.error||endpoint.state}</span></div>{/each}</section>{/if}
