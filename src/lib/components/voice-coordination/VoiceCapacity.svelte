<script lang="ts">
  import { voiceRequest } from '$lib/client/voiceCoordination';
  import { Button } from '$lib/components/ui/button';
  import type { VoiceOption } from '$lib/types/voiceCoordination';
  interface Check {channelId:string;code:string;eligibleIdentities:number}
  let {guildId,relayId,available,channels=[]}:{guildId:string;relayId:string;available:number;channels?:VoiceOption[]}=$props();
  let expanded=$state(false),busy=$state(false),error=$state(''),checks=$state<Check[]>([]),ready=$state<boolean|null>(null);
  const messages:Record<string,string>={READY:'Ready',CHANNEL_UNAVAILABLE:'Channel unavailable',CHANNEL_IN_USE:'Channel is reserved by another voice session',IDENTITIES_MISSING:'No configured identity is connected in this server',MISSING_PERMISSIONS:'Missing voice permissions',CAPACITY_IN_USE:'Configured identities are busy'};
  async function refresh(){busy=true;error='';try{const result=await voiceRequest<{checks:Check[];ready:boolean}>(guildId,`/${relayId}/preflight`,'POST',{});checks=result.checks;ready=result.ready;}catch(e){error=e instanceof Error?e.message:'Could not check capacity.';}finally{busy=false;}}
</script>
<div class={expanded?'w-full':''}><button class="text-sm text-muted-foreground underline underline-offset-4" aria-expanded={expanded} onclick={()=>{expanded=!expanded;if(expanded)void refresh();}}>Connection checks</button>{#if expanded}<div class="mt-4 space-y-4 rounded-lg border p-5 text-sm">{#if error}<p role="alert" class="text-destructive">{error}</p>{/if}{#if ready===false}<p>The configured pool cannot cover every selected channel at once.</p>{/if}{#each checks as check}<div class="flex flex-wrap justify-between gap-3"><span>{channels.find(channel=>channel.id===check.channelId)?.name??'Unavailable channel'}</span><span class="text-muted-foreground">{messages[check.code]??check.code}</span></div>{/each}<Button variant="outline" size="sm" disabled={busy} onclick={refresh}>{busy?'Checking…':'Check again'}</Button></div>{/if}</div>
