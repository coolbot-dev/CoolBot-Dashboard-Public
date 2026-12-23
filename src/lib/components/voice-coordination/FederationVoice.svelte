<script lang="ts">
  import { onMount } from 'svelte';
  import { voiceRequest } from '$lib/client/voiceCoordination';
  import { Switch } from '$lib/components/ui/switch';
  import { Button } from '$lib/components/ui/button';
  import type { VoiceConfig, VoiceOption } from '$lib/types/voiceCoordination';
  let { guildId, relayId = '', federationId = '' }: { guildId: string; relayId?: string; federationId?: string } = $props();
  interface Grant { id: string; federationId: string; sourceGuild: string; targetGuild: string; relayId: string; status: string; expiresAt: number; team: string;runtimeState:string;runtimeError:string }
  interface Federation { id: string; name: string; guilds: VoiceOption[] }
  let grants = $state<Grant[]>([]), federations = $state<Federation[]>([]), channels = $state<VoiceOption[]>([]), relays = $state<VoiceConfig[]>([]), selected = $state<Record<string,string[]>>({}), federation = $state(federationId), peer = $state(''), source = $state(relayId), team = $state(''), error = $state(''), busy = $state(false);
  const teams = $derived(relays.find(r=>r.id===source)?.policy.teams??[]);
  async function load(signal?: AbortSignal) { try { const [links,voice]=await Promise.all([voiceRequest<{requests:Grant[];federations:Federation[];rosterRelays:VoiceConfig[]}>(guildId,'/federation/requests','GET',undefined,signal),voiceRequest<{items:VoiceConfig[];channels:VoiceOption[]}>(guildId,'','GET',undefined,signal)]);grants=links.requests;federations=links.federations;channels=voice.channels;relays=[...voice.items,...links.rosterRelays]; }catch(e){if(!signal?.aborted)error=e instanceof Error?e.message:'Could not load federation voice.';} }
  onMount(()=>{const abort=new AbortController();void load(abort.signal);const timer=setInterval(()=>{if(!document.hidden)void load(abort.signal);},5000);return()=>{abort.abort();clearInterval(timer);};});
  async function act(path:string,body:unknown) { busy=true;error='';try{await voiceRequest(guildId,path,'POST',body);await load();}catch(e){error=e instanceof Error?e.message:'Voice request failed.';}finally{busy=false;} }
</script>
<section class="border-t border-border pt-5 text-sm"><h3 class="font-medium">Connect another server</h3><div class="space-y-5 pt-5">
  {#if error}<p role="alert" class="text-destructive">{error}</p>{/if}
  {#each grants.filter(g=>!federationId||federationId===g.federationId) as grant}
    <div class="space-y-3 border-b border-border pb-5"><div class="flex flex-wrap justify-between gap-3"><span>{grant.sourceGuild===guildId?'Outgoing':'Incoming'} voice relay</span><span class="text-xs text-muted-foreground">{grant.status==='APPROVED'?grant.runtimeState==='LIVE'?'Live':grant.runtimeState==='CONNECTING'?'Connecting…':'Waiting for source':grant.status.toLowerCase()}</span></div>{#if grant.runtimeError}<p role="status" class="text-sm text-destructive">{grant.runtimeError}</p>{/if}
      {#if grant.targetGuild===guildId&&grant.status==='PENDING'}<p class="text-xs text-muted-foreground">Choose the channels that may hear this caller. This request expires {new Date(grant.expiresAt).toLocaleString()}.</p>{#each channels as ch}<label class="flex items-center gap-2"><Switch checked={(selected[grant.id]??[]).includes(ch.id)} disabled={busy} onCheckedChange={checked=>selected[grant.id]=checked?[...(selected[grant.id]??[]),ch.id]:(selected[grant.id]??[]).filter(id=>id!==ch.id)} />{ch.name}</label>{/each}<Button variant="outline" disabled={busy||!(selected[grant.id]?.length)} onclick={()=>act(`/federation/${grant.id}/approve`,{channels:selected[grant.id]})}>Approve audience</Button>{/if}
      {#if grant.status!=='REVOKED'}<Button variant="ghost" disabled={busy} onclick={()=>act(`/federation/${grant.id}/revoke`,{})}>Revoke</Button>{/if}
    </div>
  {/each}
  <form class="space-y-4" onsubmit={e=>{e.preventDefault();void act('/federation/requests',{federationId:federation,targetGuild:peer,relayId:source,team});}}>
    <label class="block space-y-2"><span>Federation</span><select class="field" bind:value={federation} required onchange={()=>peer=''}><option value="" disabled>Choose federation</option>{#each federations as f}<option value={f.id}>{f.name}</option>{/each}</select></label>
    <label class="block space-y-2"><span>Server</span><select class="field" bind:value={peer} required><option value="" disabled>Choose server</option>{#each federations.find(f=>f.id===federation)?.guilds??[] as g}<option value={g.id}>{g.name}</option>{/each}</select></label>
    <label class="block space-y-2"><span>Source relay</span><select class="field" bind:value={source} required><option value="" disabled>Choose relay</option>{#each relays as r}<option value={r.id}>{r.name}</option>{/each}</select></label>
    {#if teams.length}<label class="block space-y-2"><span>Team</span><select class="field" bind:value={team} required><option value="" disabled>Choose team</option>{#each teams as t}<option>{t.name}</option>{/each}</select></label>{/if}
    <Button type="submit" variant="outline" disabled={busy||!federation||!peer||!source}>Request voice connection</Button><p class="text-xs text-muted-foreground">The other server must approve its audience. Either server can revoke. Voice never follows a text federation automatically.</p>
  </form>
</div></section>
<style>.field{display:block;width:100%;border:1px solid hsl(var(--border));background:hsl(var(--background));border-radius:.375rem;padding:.6rem .75rem;font:inherit}</style>
