import {redirect} from '@sveltejs/kit';
import type {PageServerLoad} from './$types';
import {withVoiceAccess} from '$lib/server/voiceAccess';
export const load:PageServerLoad=async({parent,params,locals,fetch})=>{
  const data=await parent();
  const permissions=await withVoiceAccess(fetch,await locals.getSession(),params.server,data.permissions);
  if(!permissions.voiceCoordination)redirect(302,`/u/${params.server}/nothing?permission=Comms`);
  if(!permissions.voiceCoordinationManage)redirect(302,`/u/${params.server}/comms/relays`);
  return {permissions};
};
