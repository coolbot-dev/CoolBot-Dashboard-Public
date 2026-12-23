import type { LayoutServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: LayoutServerLoad = async ({ params, parent }) => {
  const data = await parent();

  if (!data.canConfigureTickets) {
    redirect(302, `/u/${params.server}/nothing?permission=manage`);
  }

  return data;
};
