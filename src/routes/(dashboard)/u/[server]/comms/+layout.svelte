<script lang="ts">
  import {page} from '$app/state';
  import {goto} from '$app/navigation';
  import {liveGuildPermissionsStore} from '$lib/stores/liveGuildPermissionsStore';
  let {data,children}=$props();
  const permissions=$derived.by(()=>{
    const live=$liveGuildPermissionsStore;
    return live&&live.guildId===page.params.server?live.permissions:data.permissions;
  });
  const canView=$derived(permissions?.voiceCoordination===true);
  const canManage=$derived(permissions?.voiceCoordinationManage===true);
  const needsManagement=$derived(/\/(new|identities|edit)\/?$/.test(page.url.pathname));
  $effect(()=>{
    if(!canView)void goto(`/u/${page.params.server}/nothing?permission=Comms`,{replaceState:true});
    else if(needsManagement&&!canManage)void goto(`/u/${page.params.server}/comms/relays`,{replaceState:true});
  });
</script>
<div class="flex h-full min-h-0 flex-col">
  <div class="min-h-0 flex-1">
    {#if canView&&(!needsManagement||canManage)}{@render children()}{/if}
  </div>
</div>
