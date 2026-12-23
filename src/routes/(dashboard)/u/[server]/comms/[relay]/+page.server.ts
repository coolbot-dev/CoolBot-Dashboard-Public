import {error,redirect} from '@sveltejs/kit';
import type {PageServerLoad} from './$types';
import {withVoiceAccess} from '$lib/server/voiceAccess';
import {apiFetch} from '$lib/server/apiClient';
export const load:PageServerLoad=async({parent,params,locals,fetch})=>{
  const data=await parent(),session=await locals.getSession();
  const permissions=await withVoiceAccess(fetch,session,params.server,data.permissions);
  if(!permissions.voiceCoordination)redirect(302,`/u/${params.server}/nothing?permission=Comms`);
  const response=await apiFetch(fetch,`/voice-coordination/${params.server}`,session,{useV2:true});
  if(response.status===403)redirect(302,`/u/${params.server}/nothing?permission=Comms`);
  if(!response.ok)error(503,'Could not verify access to this relay.');
  const payload=await response.json();
  if(payload.success!==true||!payload.data?.items?.some((relay:{id:string})=>relay.id===params.relay))redirect(302,`/u/${params.server}/comms/relays`);
  return {permissions};
};
