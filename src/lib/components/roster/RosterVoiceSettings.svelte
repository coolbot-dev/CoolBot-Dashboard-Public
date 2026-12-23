<script lang="ts">
  import { onMount } from 'svelte';
  import { Switch } from '$lib/components/ui/switch';
  import { Button } from '$lib/components/ui/button';
  import VoicePolicyFields from '$lib/components/voice-coordination/VoicePolicyFields.svelte';
  import { emptyVoicePolicy, type VoicePolicy, type VoiceOption } from '$lib/types/voiceCoordination';
  import { voiceRequest } from '$lib/client/voiceCoordination';
  let { value = $bindable<VoicePolicy | null>(null), groups, guildId, rosterId, template = false, disabled = false }: { value: VoicePolicy | null; groups: { id: string; name: string }[]; guildId: string; rosterId?: string; template?: boolean; disabled?: boolean } = $props();
  let roles = $state<VoiceOption[]>([]), error = $state(''), busy = $state(false);
  onMount(() => { const abort = new AbortController(); voiceRequest<{ roles: VoiceOption[] }>(guildId,'/options','GET',undefined,abort.signal).then(d => roles=d.roles).catch(e => { if (!abort.signal.aborted) error=e.message; }); return () => abort.abort(); });
  function toggle(checked: boolean) { value = { ...(value ?? emptyVoicePolicy(true)), enabled: checked, autoStart: true }; }
  async function action(kind: string) { busy=true;error='';try { if(kind==='start'){const check=await voiceRequest<{ready:boolean}>(guildId,`/roster/${rosterId}/preflight`,'POST',{});if(!check.ready)throw new Error('The roster channels need more eligible identity capacity or updated permissions.');} const current=await voiceRequest<{session:{generation?:string}}>(guildId,`/roster/${rosterId}`); await voiceRequest(guildId,`/roster/${rosterId}/${kind}`,'POST',{requestId:crypto.randomUUID(),expectedGeneration:current.session.generation}); } catch(e) { error=e instanceof Error?e.message:'Voice action failed.'; } finally { busy=false; } }
</script>
<section class="border-t border-border pt-6 space-y-5">
  <label class="flex items-center justify-between gap-4 text-sm font-medium"><span>Comms</span><Switch checked={value?.enabled ?? false} {disabled} onCheckedChange={toggle} /></label>
  {#if error}<p role="alert" class="text-sm text-destructive">{error}</p>{/if}
  {#if value?.enabled}<VoicePolicyFields bind:value channels={groups} {roles} roster {disabled} />{#if rosterId && !template}<div class="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy || disabled} onclick={() => action('start')}>Restart relay</Button><Button type="button" variant="outline" disabled={busy} onclick={() => action('stop')}>Stop relay</Button></div>{/if}{/if}
</section>
