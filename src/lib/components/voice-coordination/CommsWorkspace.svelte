<script module lang="ts">
  const createdRelayFeedback = new Map<string, number>();
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Badge } from '$lib/components/ui/badge';
  import type { BadgeVariant } from '$lib/components/ui/badge/badge.svelte';
  import { Page,PageToolbar,PageBody,PageFooter,PageSection,PageState,Panel,Callout } from '$lib/components/page';
  import * as Table from '$lib/components/ui/table';
  import { Plus,Play,Square,ArrowUpRight,ArrowLeft,Search,Pencil,Trash2,RefreshCw,Volume2,CheckCircle2,Loader2,AlertCircle,Save } from 'lucide-svelte';
  import VoicePolicyFields from './VoicePolicyFields.svelte';
  import VoiceCapacity from './VoiceCapacity.svelte';
  import VoiceHistory from './VoiceHistory.svelte';
  import ManagedVoiceRoutes from './ManagedVoiceRoutes.svelte';
  import FederationVoice from './FederationVoice.svelte';
  import { voiceRequest } from '$lib/client/voiceCoordination';
  import { observeVoice } from '$lib/client/voiceRealtime';
  import { emptyVoicePolicy,type VoiceData,type VoiceConfig,type VoiceReview,type VoicePolicy } from '$lib/types/voiceCoordination';
  let {mode='list',relayId=''}:{mode?:'list'|'detail'|'editor';relayId?:string}=$props();
  let data=$state<VoiceData|null>(null),error=$state(''),stale=$state(false),search=$state(''),pending=$state<Record<string,boolean>>({});
  let name=$state(''),draft=$state<VoicePolicy>(emptyVoicePolicy()),saving=$state(false),initialized=$state(false),editRevision=0;
  let savedBaseline=$state(''),hasSaved=$state(false),createdId=$state('');
  const effectiveId=$derived(relayId||createdId);
  const snapshot=(relayName:string,policy:VoicePolicy)=>JSON.stringify({name:relayName.trim(),policy});
  const hasChanges=$derived(initialized&&snapshot(name,draft)!==savedBaseline);
  const saveStatus=$derived(saving?'saving':!initialized?null:hasChanges?'not-saved':hasSaved?'saved':'no-changes');
  let review=$state<VoiceReview|null>(null),reviewBusy=$state(false);
  let epoch=0,loading=false;
  const base=$derived(`/u/${page.params.server}/comms`);
  const current=$derived(data?.items.find(item=>item.id===effectiveId));
  const items=$derived((data?.items??[]).filter(item=>`${item.name} ${label(item.policy.sourceId)}`.toLowerCase().includes(search.toLowerCase())));
  const active=(item:VoiceConfig)=>['CONNECTING','LIVE','DEGRADED'].includes(item.session.state);
  const label=(id:string)=>data?.channels.find(channel=>channel.id===id)?.name??'Unavailable channel';
  const status=(item:VoiceConfig)=>pending[item.id]?(item.session.state==='STOPPED'?'Stopping…':'Starting…'):stale?'State unavailable':({LIVE:'Live',CONNECTING:'Connecting…',DEGRADED:'Needs attention',FAILED:'Failed',STOPPED:'Stopped'}[item.session.state]);
  const audiences=(item:VoiceConfig)=>[...new Set([...(item.session.policy??item.policy).destinationIds,...item.session.endpoints.filter(endpoint=>!endpoint.source).map(endpoint=>endpoint.channelId)])];
  const statusVariant=(item:VoiceConfig):NonNullable<BadgeVariant>=>pending[item.id]?'info':stale?'muted':({LIVE:'success',CONNECTING:'info',DEGRADED:'warning',FAILED:'danger',STOPPED:'muted'} as const)[item.session.state];
  function replace(item:VoiceConfig){if(data)data={...data,items:data.items.map(row=>row.id===item.id?item:row)};}
  async function refresh(signal?:AbortSignal,guild=page.params.server!,stamp=epoch){
    if(loading||saving||Object.values(pending).some(Boolean))return;loading=true;
    try{const result=await voiceRequest<VoiceData>(guild,'','GET',undefined,signal);if(stamp!==epoch||signal?.aborted)return;data=result;stale=false;}
    catch(e){if(stamp===epoch&&!signal?.aborted){stale=true;error=e instanceof Error?e.message:'Could not refresh Comms.';}}
    finally{if(stamp===epoch)loading=false;}
  }
  $effect(()=>{
    const guild=page.params.server!,routeMode=mode,id=relayId;const stamp=++epoch;
    data=null;error='';stale=false;pending={};search='';initialized=false;name='';draft=emptyVoicePolicy();review=null;saving=false;loading=false;savedBaseline='';hasSaved=false;createdId='';
    const abort=new AbortController();void untrack(()=>refresh(abort.signal,guild,stamp));
    const off=untrack(()=>observeVoice(guild,()=>void refresh(abort.signal,guild,stamp),()=>{if(stamp===epoch)stale=true;}));
    const timer=setInterval(()=>{if(!document.hidden)void refresh(abort.signal,guild,stamp);},3000);
    return()=>{abort.abort();off();clearInterval(timer);};
  });
  $effect(()=>{
    if(mode!=='editor'||initialized||!data)return;
    if(relayId&&!current)return;
    name=current?.name??'';draft=structuredClone($state.snapshot(current?.policy??emptyVoicePolicy()));editRevision=current?.revision??0;
    savedBaseline=snapshot(name,draft);const key=`${page.params.server}:${relayId}`;const savedAt=createdRelayFeedback.get(key);hasSaved=savedAt!==undefined&&Date.now()-savedAt<15_000;createdRelayFeedback.delete(key);initialized=true;
  });
  async function toggle(item:VoiceConfig){
    const stamp=epoch,guild=page.params.server!,before=structuredClone($state.snapshot(item)),stop=active(item);
    pending={...pending,[item.id]:true};error='';
    replace({...item,session:{...item.session,state:stop?'STOPPED':'CONNECTING',error:'',...(stop?{endpoints:[]}: {})}});
    try{
      if(!stop){const check=await voiceRequest<{ready:boolean}>(guild,`/${item.id}/preflight`,'POST',{});if(!check.ready)throw new Error('The configured identity pool cannot cover these channels with its current permissions and reservations.');}
      if(stamp!==epoch)return;
      await voiceRequest(guild,`/${item.id}/${stop?'stop':'start'}`,'POST',{requestId:crypto.randomUUID(),expectedGeneration:before.session.generation});
    }catch(e){if(stamp===epoch){replace(before);error=e instanceof Error?e.message:'Could not update the relay.';}}
    finally{if(stamp===epoch){pending={...pending,[item.id]:false};await refresh(undefined,guild,stamp);}}
  }
  async function save(){
    if(saving||!hasChanges)return;
    if(!data?.canConfigure||!name.trim()||!draft.sourceId){error='Enter a name and select a Command channel.';return;}
    const guild=page.params.server!,stamp=epoch,id=effectiveId,previous=data,body={name:name.trim(),revision:editRevision,policy:structuredClone($state.snapshot(draft))};
    saving=true;error='';
    if(current)replace({...current,name:body.name,policy:body.policy,revision:editRevision+1});
    try{
      const saved=await voiceRequest<VoiceConfig>(guild,id?`/${id}`:'',id?'PUT':'POST',body);if(stamp!==epoch)return;
      if(data)data={...data,items:data.items.some(item=>item.id===saved.id)?data.items.map(item=>item.id===saved.id?saved:item):[...data.items,saved]};
      createdId=saved.id;name=saved.name;draft=structuredClone(saved.policy);editRevision=saved.revision;savedBaseline=snapshot(name,draft);hasSaved=true;
      if(!id){createdRelayFeedback.set(`${guild}:${saved.id}`,Date.now());void goto(`/u/${guild}/comms/${saved.id}/edit`,{replaceState:true}).catch(()=>{if(stamp===epoch)error='Relay saved. Could not open its editor.';});}
    }
    catch(e){if(stamp===epoch){data=previous;error=e instanceof Error?e.message:'Could not save the relay.';}}
    finally{if(stamp===epoch)saving=false;}
  }
  async function remove(item:VoiceConfig){
    // TODO(ConfirmDialog)
    if(!confirm(`Delete “${item.name}” and stop its relay?`))return;
    const guild=page.params.server!,stamp=epoch,previous=data;pending={...pending,[item.id]:true};error='';if(data)data={...data,items:data.items.filter(row=>row.id!==item.id)};
    try{await voiceRequest(guild,`/${item.id}`,'DELETE');if(stamp===epoch&&mode==='detail')await goto(`/u/${guild}/comms/relays`);}
    catch(e){if(stamp===epoch){data=previous;error=e instanceof Error?e.message:'Could not delete the relay.';}}
    finally{if(stamp===epoch)pending={...pending,[item.id]:false};}
  }
  async function reviewChanges(){if(!current)return;const guild=page.params.server!,stamp=epoch,id=current.id;reviewBusy=true;error='';try{const result=await voiceRequest<VoiceReview>(guild,`/${id}/review`,'POST',{});if(stamp===epoch)review=result;}catch(e){if(stamp===epoch)error=e instanceof Error?e.message:'Could not review changes.';}finally{if(stamp===epoch)reviewBusy=false;}}
  async function apply(){if(!current||!review)return;const guild=page.params.server!,stamp=epoch,id=current.id,preview=review;pending={...pending,[id]:true};error='';try{await voiceRequest(guild,`/${id}/apply`,'POST',{...preview,requestId:crypto.randomUUID()});if(stamp===epoch)review=null;}catch(e){if(stamp===epoch)error=e instanceof Error?e.message:'Could not apply changes.';}finally{if(stamp===epoch){pending={...pending,[id]:false};await refresh(undefined,guild,stamp);}}}
  async function repair(){if(!current)return;const guild=page.params.server!,stamp=epoch,id=current.id;pending={...pending,[id]:true};error='';try{await voiceRequest(guild,`/${id}/reconcile`,'POST',{});}catch(e){if(stamp===epoch)error=e instanceof Error?e.message:'Could not reconnect.';}finally{if(stamp===epoch){pending={...pending,[id]:false};await refresh(undefined,guild,stamp);}}}
</script>

<svelte:head><title>{mode==='editor'?(relayId?'Edit relay':'New relay'):mode==='detail'?(current?.name??'Relay'):'Comms'} · CoolBot</title></svelte:head>

{#snippet errorNote()}
  {#if error}<Callout variant="danger" class="m-4">{error}</Callout>{/if}
{/snippet}

<Page>
  <PageToolbar>
    {#if mode==='list'}
      <div class="relative w-full sm:w-64"><Search class="absolute left-2.5 top-2 size-4 text-muted-foreground"/><Input aria-label="Search relays" placeholder="Search relays…" class="h-8 pl-8" bind:value={search} disabled={!data}/></div>
    {:else}
      <Button variant="ghost" size="icon" class="size-8" href={mode==='editor'&&effectiveId?`${base}/${effectiveId}`:`${base}/relays`} aria-label="Back to relays"><ArrowLeft class="size-4"/></Button>
      {#if mode==='detail'&&current}
        <span class="truncate text-sm font-medium">{current.name}</span>
        <Badge variant={statusVariant(current)}>{status(current)}</Badge>
      {:else if mode==='editor'}
        <span class="truncate text-sm font-medium">{relayId?'Edit relay':'New relay'}</span>
      {/if}
    {/if}
    {#snippet actions()}
      {#if mode==='list'&&data?.canConfigure}
        <Button size="sm" href={`${base}/new/edit`}><Plus class="size-4"/>New relay</Button>
      {:else if mode==='detail'&&current}
        {#if data?.canConfigure}<Button size="sm" variant="outline" href={`${base}/${current.id}/edit`}><Pencil class="size-4"/>Edit</Button>{/if}
        <Button size="sm" variant={active(current)?'outline':'default'} disabled={!!pending[current.id]||stale||(!active(current)&&!data?.capacity.ready)} onclick={()=>toggle(current!)}>{#if active(current)}<Square class="size-4"/>Stop{:else}<Play class="size-4"/>Start{/if}</Button>
      {/if}
    {/snippet}
  </PageToolbar>
  {#if !data}
    <PageBody width="full" flush>
      {#if error}
        {@render errorNote()}
        <PageState variant="error" title="Comms is unavailable"/>
      {:else}
        <PageState variant="loading" skeleton={mode==='list'?'table':mode==='editor'?'form':'cards'}/>
      {/if}
    </PageBody>
  {:else if mode==='list'}
    <PageBody width="full" flush>
      {@render errorNote()}
      {#if !data.capacity.enabled}<div class="px-4 pt-4"><Callout variant="info">Enable Comms in this server’s feature settings to start relays.</Callout></div>{/if}
      {#if !items.length}
        <PageState variant="empty" title={search?'No matching relays':'No saved relays yet'}>
          {#if !search&&data.canConfigure}<Button variant="outline" size="sm" href={`${base}/new/edit`}><Plus class="size-4"/>Create relay</Button>{/if}
        </PageState>
      {:else}
        <Table.Root><Table.Header class="sticky top-0 bg-background"><Table.Row><Table.Head>Relay</Table.Head><Table.Head class="hidden md:table-cell">Command</Table.Head><Table.Head class="hidden sm:table-cell">Audience</Table.Head><Table.Head>Status</Table.Head><Table.Head class="text-right">Actions</Table.Head></Table.Row></Table.Header><Table.Body>{#each items as item (item.id)}<Table.Row class="hover:bg-muted/30"><Table.Cell class="max-w-[14rem]"><a class="block truncate font-medium hover:underline underline-offset-4" href={`${base}/${item.id}`}>{item.name}</a><p class="mt-1 truncate text-xs text-muted-foreground md:hidden">{label(item.policy.sourceId)}</p></Table.Cell><Table.Cell class="hidden md:table-cell">{label(item.policy.sourceId)}</Table.Cell><Table.Cell class="hidden tabular-nums sm:table-cell">{item.policy.destinationIds.length} {item.policy.destinationIds.length===1?'channel':'channels'}</Table.Cell><Table.Cell><Badge variant={statusVariant(item)}>{status(item)}</Badge></Table.Cell><Table.Cell><div class="flex justify-end gap-2"><Button variant="outline" size="sm" disabled={!!pending[item.id]||stale||(!active(item)&&!data.capacity.ready)} onclick={()=>toggle(item)}>{#if active(item)}<Square class="size-3"/><span class="hidden sm:inline">Stop</span>{:else}<Play class="size-3"/><span class="hidden sm:inline">Start</span>{/if}<span class="sr-only sm:hidden">{active(item)?'Stop':'Start'} {item.name}</span></Button><Button variant="ghost" size="icon" href={data.canConfigure?`${base}/${item.id}/edit`:`${base}/${item.id}`} aria-label={`${data.canConfigure?'Edit':'Open'} ${item.name}`}><Pencil class="size-4"/></Button></div></Table.Cell></Table.Row>{/each}</Table.Body></Table.Root>
      {/if}
      {#if data.rosters?.length}
        <div class="border-t border-border px-4 py-4">
          <h2 class="mb-2 font-serif text-base font-semibold">Roster relays</h2>
          <div class="divide-y divide-border">{#each data.rosters as roster}<a class="flex items-center justify-between gap-4 py-3 hover:underline underline-offset-4" href={`/u/${page.params.server}/roster/${roster.id}#voice-coordination`}><span class="min-w-0 truncate text-sm font-medium">{roster.name}</span><span class="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">{roster.session.state==='LIVE'?'Live':roster.session.state==='CONNECTING'?'Connecting…':'Stopped'}<ArrowUpRight class="size-4"/></span></a>{/each}</div>
        </div>
      {/if}
    </PageBody>
  {:else if mode==='editor'&&(!relayId||current)}
    {#if !data.canConfigure}
      <PageState variant="empty" title="No permission" message="You do not have permission to configure this relay."/>
    {:else}
      <form class="flex min-h-0 flex-1 flex-col" onsubmit={event => { event.preventDefault(); void save(); }}>
        <PageBody width="narrow">
          {@render errorNote()}
          <PageSection title="Relay setup">
            <div class="space-y-2">
              <label for="relay-name" class="text-sm font-medium">Name</label>
              <Input id="relay-name" bind:value={name} maxlength={100} required disabled={saving} placeholder="Friday ops"/>
            </div>
            <VoicePolicyFields bind:value={draft} channels={data.channels} roles={data.roles} disabled={saving}/>
          </PageSection>
        </PageBody>
        <PageFooter>
          <div role="status" aria-live="polite" class="mr-auto flex items-center gap-2 text-sm text-muted-foreground">
            {#if saveStatus === 'saving'}
              <Loader2 class="size-4 animate-spin"/><span>Saving...</span>
            {:else if saveStatus === 'saved'}
              <CheckCircle2 class="size-4 text-success"/><span>Saved</span>
            {:else if saveStatus === 'no-changes'}
              <CheckCircle2 class="size-4 text-success"/><span>No changes made</span>
            {:else if saveStatus === 'not-saved'}
              <AlertCircle class="size-4 text-warning"/><span>Unsaved changes</span>
            {/if}
          </div>
          <Button type="button" variant="outline" size="sm" href={effectiveId ? `${base}/${effectiveId}` : `${base}/relays`} disabled={saving}>Cancel</Button>
          <Button type="submit" size="sm" disabled={saving || !initialized || !hasChanges}><Save class="size-4"/>Save</Button>
        </PageFooter>
      </form>
    {/if}
  {:else if mode==='detail'&&current}
    <PageBody width="wide">
      {@render errorNote()}
      {#if !data.capacity.enabled}<Callout variant="info">Enable Comms in this server’s feature settings to start relays.</Callout>{/if}
      {#if current.pendingChanges&&data.canConfigure}<Callout variant="warning">{#snippet action()}<Button size="sm" variant="outline" disabled={reviewBusy||!!pending[current.id]} onclick={reviewChanges}>Review changes</Button>{/snippet}Saved changes are waiting to be applied.</Callout>{/if}
      {#if review}<Panel title="Apply saved changes" bodyClass="space-y-4 p-4">{#if review.added.length}<p class="text-sm">Connect: {review.added.map(label).join(', ')}</p>{/if}{#if review.removed.length}<p class="text-sm">Disconnect: {review.removed.map(label).join(', ')}</p>{/if}{#if review.accessChanged}<p class="text-sm">Caller or team permissions will change.</p>{/if}<div class="flex gap-2"><Button size="sm" disabled={!review.preflight.ready||!!pending[current.id]} onclick={apply}>Apply & restart</Button><Button size="sm" variant="outline" onclick={()=>review=null}>Cancel</Button></div>{#if !review.preflight.ready}<p class="text-sm text-danger">The configured pool cannot currently connect this audience.</p>{/if}</Panel>{/if}
      <Panel bodyClass="divide-y divide-border px-4">
        <div class="flex flex-wrap items-center justify-between gap-2 py-3"><span class="flex items-center gap-2 text-sm font-medium"><Volume2 class="size-4"/>{label((current.session.policy??current.policy).sourceId)}</span>{#if current.session.speaker}<span class="text-sm text-muted-foreground">{current.session.speaker} is speaking</span>{/if}</div>
        {#each audiences(current) as id}{@const endpoint=current.session.endpoints.find(leg=>leg.channelId===id)}<div class="flex flex-wrap items-center justify-between gap-3 py-3"><span class="text-sm">{label(id)}</span><span class="text-xs text-muted-foreground">{endpoint?.error||(endpoint?.state==='CONNECTED'?'Connected':active(current)?'Connecting…':'Stopped')}</span></div>{/each}
      </Panel>
      {#if current.session.error}<Callout variant="danger">{current.session.error}</Callout>{/if}
      <div class="flex flex-wrap items-center justify-between gap-4"><VoiceCapacity guildId={page.params.server!} relayId={current.id} available={data.capacity.available} channels={data.channels}/>{#if current.session.state==='DEGRADED'}<Button size="sm" variant="outline" disabled={!!pending[current.id]} onclick={repair}><RefreshCw class="size-4"/>Reconnect</Button>{/if}</div>
      {#key `${page.params.server}:${current.id}`}{#if data.canConfigure}<Panel title="Connections & saved versions" bodyClass="space-y-6 p-4"><ManagedVoiceRoutes guildId={page.params.server!} relayId={current.id} selected={current.managedRoutes??[]}/><FederationVoice guildId={page.params.server!} relayId={current.id}/><VoiceHistory guildId={page.params.server!} relayId={current.id} revision={current.revision} changed={()=>refresh()}/><Button size="sm" variant="outline" disabled={!!pending[current.id]} onclick={()=>remove(current!)}><Trash2 class="size-4"/>Delete relay</Button></Panel>{/if}{/key}
    </PageBody>
  {:else}
    <PageState variant="empty" title="Relay not found" message="Relay not found or no longer accessible."/>
  {/if}
</Page>
