<script lang="ts">
  import type { VoicePolicy, VoiceOption } from '$lib/types/voiceCoordination';
  import { Button } from '$lib/components/ui/button';
  import { Switch } from '$lib/components/ui/switch';
  import DiscordEntityPicker from '$lib/components/ui/DiscordEntityPicker.svelte';
  import RoleMultiSelect from '$lib/components/ui/RoleMultiSelect.svelte';
  import MultiSelectField from '$lib/components/ui/MultiSelectField.svelte';
  let { value = $bindable<VoicePolicy>(), channels = [], roles = [], roster = false, disabled = false }: { value:VoicePolicy;channels?:VoiceOption[];roles?:VoiceOption[];roster?:boolean;disabled?:boolean }=$props();
  const roleOptions=$derived(roles.map(r=>({object_id:r.id,object_name:r.name})));
  const audienceOptions=$derived(channels.filter(c=>c.id!==value.sourceId).map(c=>({object_id:c.id,object_name:c.name})));
  function sourceChanged(){value.destinationIds=value.destinationIds.filter(id=>id!==value.sourceId);value.teams=value.teams.map(t=>({...t,destinationIds:t.destinationIds.filter(id=>id!==value.sourceId)}));}
</script>
<fieldset {disabled} class="min-w-0 space-y-7">
  <div class="space-y-2"><label for="comms-source" class="text-sm font-medium">{roster?'Command VC group':'Command channel'}</label><DiscordEntityPicker id="comms-source" kind="channel" options={channels.map(channel=>({id:channel.id,label:channel.name}))} bind:value={value.sourceId} onchange={sourceChanged} {disabled} clearable={false} placeholder={roster?'Choose Command VC group':'Choose Command channel'} searchPlaceholder="Find a channel"/></div>
  <div class="space-y-2"><p class="text-sm font-medium">{roster?'Squad VC groups':'Audience channels'}</p><MultiSelectField type="channel" options={audienceOptions} bind:selectedValues={value.destinationIds} {disabled} emptyValueBehavior="empty-array" placeholder="Choose audience channels" searchPlaceholder="Find a channel"/></div>
  <div class="space-y-2"><p class="text-sm font-medium">Caller roles</p><RoleMultiSelect options={roleOptions} bind:selectedValues={value.callerRoleIds} {disabled} placeholder="Choose caller roles"/></div>
  {#if roster}<div class="space-y-4"><label class="flex items-center gap-3 text-sm"><Switch bind:checked={value.includeLeaders} {disabled}/>Include roster owner and role leaders</label><label class="flex items-center gap-3 text-sm"><Switch bind:checked={value.followGroups} {disabled}/>Include future squad VC groups</label><p class="text-sm text-muted-foreground">Comms starts and stops with the roster.</p></div>{/if}
  <div class="space-y-4 border-t pt-6"><label class="flex items-center gap-3 text-sm font-medium"><Switch bind:checked={value.talkback} {disabled}/>Priority PTT talk-back</label>{#if value.talkback}<div class="space-y-2"><p class="text-sm font-medium">Talk-back roles</p><p class="text-sm text-muted-foreground">Role leaders get Priority Speaker in their squad channel automatically. Other callers need that Discord permission and must use their priority push-to-talk key.</p><RoleMultiSelect options={roleOptions} bind:selectedValues={value.talkbackRoleIds} {disabled} placeholder="Use caller roles"/></div>{/if}</div>
  <section class="border-t pt-5"><h3 class="text-sm font-medium">Teams</h3><div class="space-y-6 pt-5">
    {#if value.teams.length > 0}
      <div class="space-y-2">
        <p class="text-sm font-medium">Global caller roles</p>
        <p class="text-sm text-muted-foreground">Global callers reach every audience channel and take priority over team callers.</p>
        <RoleMultiSelect options={roleOptions} bind:selectedValues={value.globalCallerRoleIds} {disabled} placeholder="No global callers"/>
      </div>
    {/if}
    {#each value.teams as team,i}<div class="space-y-4 rounded-lg border p-4 sm:p-5"><div class="flex items-center gap-3"><input class="field" aria-label="Team name" bind:value={team.name} placeholder="Team name" maxlength="80"/><Button type="button" variant="ghost" onclick={()=>value.teams=value.teams.filter((_,index)=>index!==i)}>Remove</Button></div><div class="space-y-2"><p class="text-sm font-medium">Caller roles</p><RoleMultiSelect options={roleOptions} bind:selectedValues={team.callerRoleIds} {disabled} placeholder="Team callers"/></div><div class="space-y-2"><p class="text-sm font-medium">Audience channels</p><MultiSelectField type="channel" options={audienceOptions} bind:selectedValues={team.destinationIds} {disabled} emptyValueBehavior="empty-array" placeholder="Team audience"/></div><label class="flex items-center gap-3 text-sm">Priority<input class="field !w-24" type="number" min="0" max="100" bind:value={team.priority}/></label></div>{/each}<Button type="button" variant="outline" disabled={value.teams.length>=12} onclick={()=>value.teams=[...value.teams,{name:'',callerRoleIds:[],destinationIds:[],priority:0}]}>Add team</Button></div></section>
</fieldset>
<style>.field{display:block;width:100%;min-width:0;border:1px solid hsl(var(--border));border-radius:.375rem;background:hsl(var(--background));padding:.6rem .75rem;font:inherit;font-size:.875rem}.field:focus-visible{outline:2px solid hsl(var(--ring));outline-offset:2px}</style>
