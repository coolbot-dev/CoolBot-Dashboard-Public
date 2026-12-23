import { getExistingWSClient } from '$lib/client/wsClient';

/** Events invalidate authorized snapshots; private graphs never live in the shared guild cache. */
export function observeVoice(guildId: string, refresh: () => void, disconnected: () => void): () => void {
  let attached=false, offEvent: (()=>void)|undefined, offState: (()=>void)|undefined;
  const attach=()=>{
    if(attached)return;
    const client=getExistingWSClient();if(!client)return;
    attached=true;
    offEvent=client.onEvent(event=>{if(event.guildId===guildId&&event.eventType==='coordination.updated')refresh();});
    offState=client.onStateChange(state=>{if(state==='connected')refresh();else disconnected();});
  };
  attach();const timer=setInterval(attach,1000);
  return()=>{clearInterval(timer);offEvent?.();offState?.();};
}
