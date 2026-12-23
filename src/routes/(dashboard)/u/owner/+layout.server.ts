import { error, redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { checkIsOwnerSession } from '$lib/server/owner';
import { loadOwnerDashData } from '$lib/server/loadOwnerDashData';

export const load: LayoutServerLoad = async ({ locals, fetch, parent }) => {
  const session = await locals.getSession();
  const parentData = await parent();

  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }

  if (parentData?.isOwner === false) {
    redirect(302, '/');
  }

  if (parentData?.isOwner !== true) {
    try {
      const isOwner = await checkIsOwnerSession(fetch, session);
      if (!isOwner) {
        redirect(302, '/');
      }
    } catch (err) {
      console.warn('Owner verification unavailable:', err);
      redirect(302, '/');
    }
  }

  let servers: unknown[] = [];
  try {
    const { json } = await loadOwnerDashData(session.user.id, fetch, session);
    servers = json.servers || [];
  } catch (err) {
    console.error('Failed to load owner dashboard servers:', err);
    servers = [];
  }

  return {
    session,
    userId: session.user.id,
    basePath: 'u',
    servers
  };
};
