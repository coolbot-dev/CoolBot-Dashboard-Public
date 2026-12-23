<script lang="ts">
  import { onMount } from 'svelte';
  import { voiceRequest } from '$lib/client/voiceCoordination';
  import { Button } from '$lib/components/ui/button';
  let { guildId, relayId, revision, changed }: {guildId:string;relayId:string;revision:number;changed:()=>void|Promise<void>}=$props();
  interface Version {id:string;revision:number;name:string;createdAt:number;createdBy:string}
  let versions=$state<Version[]>([]),busy=$state(false),error=$state(''),notice=$state('');
  let loadedRevision=0;
  onMount(()=>{void load();});
  async function load(){busy=true;error='';try{loadedRevision=revision;versions=(await voiceRequest<{versions:Version[]}>(guildId,`/${relayId}/versions`)).versions;}catch(e){error=e instanceof Error?e.message:'Could not load saved versions.';}finally{busy=false;}}
  async function restore(id:string){busy=true;error='';notice='';try{await voiceRequest(guildId,`/${relayId}/restore`,'POST',{versionId:id,expectedRevision:loadedRevision});notice='Version restored as a saved setup. A live relay keeps its current audience until you review and apply.';await changed();await load();}catch(e){error=e instanceof Error?e.message:'Could not restore this version.';}finally{busy=false;}}
</script>
<section class="border-t border-border pt-5 text-sm"><h3 class="font-medium">Saved versions</h3><div class="space-y-4 pt-4">{#if error}<p role="alert" class="text-destructive">{error}</p>{/if}{#if notice}<p role="status">{notice}</p>{/if}{#each versions as version,i}<div class="flex flex-wrap items-center justify-between gap-3"><div>v{version.revision} · {version.name}<p class="text-xs text-muted-foreground">{new Date(version.createdAt).toLocaleString()}</p></div>{#if i===0}<span class="text-xs text-muted-foreground">Saved</span>{:else}<Button variant="outline" size="sm" disabled={busy} onclick={()=>restore(version.id)}>Restore</Button>{/if}</div>{/each}{#if !versions.length&&!busy}<p class="text-xs text-muted-foreground">Saved versions appear after the next setup change.</p>{/if}<button class="underline underline-offset-4" disabled={busy} onclick={load}>Reload</button></div></section>
