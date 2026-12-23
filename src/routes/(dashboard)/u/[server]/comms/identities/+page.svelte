<script lang="ts">
  import {untrack} from 'svelte';
  import {page} from '$app/state';
  import {Page,PageToolbar,PageBody,PageState,Panel,Callout} from '$lib/components/page';
  import type {BadgeVariant} from '$lib/components/ui/badge/badge.svelte';
  import {Input} from '$lib/components/ui/input';
  import {Button} from '$lib/components/ui/button';
  import {Badge} from '$lib/components/ui/badge';
  import {RefreshCw,Search,Volume2,Plus} from 'lucide-svelte';
  import {Avatar,AvatarFallback,AvatarImage} from '$lib/components/ui/avatar';
  import {voiceRequest} from '$lib/client/voiceCoordination';
  import {observeVoice} from '$lib/client/voiceRealtime';
  interface Identity {avatarUrl?:string;inviteUrl?:string;id:string;name:string;installed:boolean;available:boolean;primary:boolean;gatewayStatus:string;usage:string;channelId:string;channelName:string}
  let identities=$state<Identity[]|null>(null),search=$state(''),busy=$state(false),error=$state('');
  let epoch=0;
  const filtered=$derived((identities??[]).filter(identity=>`${identity.name} ${identity.channelName} ${identity.id}`.toLowerCase().includes(search.toLowerCase())));
  const status=(identity:Identity)=>identity.gatewayStatus!=='CONNECTED'?'Offline':!identity.installed?'Not installed':identity.usage==='music'?'Music':identity.usage==='relay'?'Relaying':identity.usage==='federation'?'Federation':identity.available?'Available':identity.usage==='reserved'?'Reserved':'In use';
  const statusVariant=(identity:Identity):NonNullable<BadgeVariant>=>identity.gatewayStatus!=='CONNECTED'||!identity.installed?'muted':identity.available?'success':identity.usage==='reserved'?'muted':'warning';
  async function load(signal?:AbortSignal,guild=page.params.server!,stamp=epoch){if(busy)return;busy=true;try{const response=await voiceRequest<{identities:Identity[]}>(guild,'/identities','GET',undefined,signal);if(stamp!==epoch||signal?.aborted)return;identities=response.identities;error='';}catch(e){if(stamp===epoch&&!signal?.aborted)error=e instanceof Error?e.message:'Could not load the identity pool.';}finally{if(stamp===epoch)busy=false;}}
  $effect(()=>{const guild=page.params.server!,stamp=++epoch;identities=null;error='';busy=false;search='';const abort=new AbortController();void untrack(()=>load(abort.signal,guild,stamp));const off=untrack(()=>observeVoice(guild,()=>void load(abort.signal,guild,stamp),()=>{}));const timer=setInterval(()=>{if(!document.hidden)void load(abort.signal,guild,stamp);},5000);return()=>{abort.abort();off();clearInterval(timer);};});
</script>
<svelte:head><title>Identity pool · Comms · CoolBot</title></svelte:head>
<Page>
  <PageToolbar>
    <div class="relative w-full sm:w-64"><Search class="absolute left-2.5 top-2 size-4 text-muted-foreground"/><Input class="h-8 pl-8" aria-label="Search identities" placeholder="Search identities…" bind:value={search}/></div>
    <Button variant="outline" size="icon" class="size-8" disabled={busy} onclick={()=>load()} aria-label="Refresh identity pool"><RefreshCw class="size-4"/></Button>
    <div class="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm tabular-nums">
      <span class="flex items-center gap-2"><span class="size-2 rounded-full bg-success" aria-hidden="true"></span><strong class="font-semibold">{identities?.filter(identity=>identity.available).length??'—'}</strong> available</span>
      <span class="flex items-center gap-2"><span class="size-2 rounded-full bg-warning" aria-hidden="true"></span><strong class="font-semibold">{identities?.filter(identity=>identity.installed&&identity.gatewayStatus==='CONNECTED'&&!identity.available).length??'—'}</strong> in use</span>
      <span class="flex items-center gap-2 text-muted-foreground"><span class="size-2 rounded-full bg-muted-foreground" aria-hidden="true"></span><strong class="font-semibold">{identities?.filter(identity=>!identity.installed||identity.gatewayStatus!=='CONNECTED').length??'—'}</strong> offline</span>
    </div>
  </PageToolbar>
  <PageBody width="wide">
    {#if error&&identities}<Callout variant="danger">{error}</Callout>{/if}
    {#if !identities}
      {#if error}<PageState variant="error" title="Identity pool unavailable" message={error} onRetry={()=>load()}/>
      {:else}<PageState variant="loading" skeleton="cards"/>{/if}
    {:else if !filtered.length}<PageState variant="empty" title={search?'No matching identities':'No identities available'}/>
    {:else}<div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{#each filtered as identity (identity.id)}
      <Panel bodyClass="space-y-4 p-4">
        <div class="flex items-center justify-between gap-3"><div class="flex min-w-0 items-center gap-3"><Avatar class="size-10 shrink-0"><AvatarImage src={identity.avatarUrl??''} alt=""/><AvatarFallback>{identity.name.slice(0,2).toUpperCase()}</AvatarFallback></Avatar><span class="truncate text-sm font-medium">{identity.name}</span></div><Badge variant={statusVariant(identity)} class="shrink-0">{status(identity)}</Badge></div>
        {#if !identity.installed&&identity.inviteUrl}<div class="flex justify-end border-t border-border pt-4"><Button variant="outline" size="sm" href={identity.inviteUrl} target="_blank" rel="noopener noreferrer" aria-label={`Invite ${identity.name} to this server`}><Plus class="size-4"/>Invite</Button></div>{/if}
        {#if identity.channelName}<div class="flex min-w-0 items-center gap-2 border-t border-border pt-4 text-sm text-muted-foreground"><Volume2 class="size-4 shrink-0"/>{#if identity.channelId}<a class="truncate hover:text-foreground hover:underline underline-offset-4" href={`https://discord.com/channels/${page.params.server}/${identity.channelId}`} target="_blank" rel="noopener noreferrer">{identity.channelName}</a>{:else}<span class="truncate">{identity.channelName}</span>{/if}</div>{/if}
      </Panel>
    {/each}</div>{/if}
  </PageBody>
</Page>
