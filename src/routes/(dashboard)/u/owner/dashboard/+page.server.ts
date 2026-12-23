import { loadOwnerDashData } from '$lib/server/loadOwnerDashData';

export async function load({ fetch, locals }) {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    throw new Error('Unauthorized');
  }

  const { json } = await loadOwnerDashData(session.user.id, fetch, session);

  return { json, basePath: 'u' };
}
