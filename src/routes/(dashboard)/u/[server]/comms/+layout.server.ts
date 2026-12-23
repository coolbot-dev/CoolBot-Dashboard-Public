import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { withVoiceAccess } from '$lib/server/voiceAccess';

export const load:LayoutServerLoad=async({parent,params,locals,fetch})=>{
  const data=await parent();
  const permissions=await withVoiceAccess(fetch,await locals.getSession(),params.server,data.permissions);
  if(!permissions.voiceCoordination)redirect(302,`/u/${params.server}/nothing?permission=Comms`);
  return {permissions};
};
