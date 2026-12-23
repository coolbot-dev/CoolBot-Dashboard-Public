import type { PageServerLoad } from "./$types";
import { redirect } from '@sveltejs/kit';
import { enforcePermission } from '$lib/permissions';

export const load: PageServerLoad = async ({ params, locals, parent, cookies }) => {
  const session = await locals.getSession();

  if (!session?.user?.id) {
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(`/u/${params.server}/poll/list`)}`);
  }

  const { permissions } = await parent();

  enforcePermission(permissions, 'polls', params.server);

  return {};
};
