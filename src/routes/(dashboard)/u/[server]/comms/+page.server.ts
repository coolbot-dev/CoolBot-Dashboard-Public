import { redirect } from '@sveltejs/kit';
export const load=({params}:{params:{server:string}})=>{redirect(307,`/u/${params.server}/comms/relays`);};
