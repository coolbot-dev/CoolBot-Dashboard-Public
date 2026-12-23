import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { loadDashData } from '$lib/server/dash';

export const load: LayoutServerLoad = async ({ locals, fetch, cookies }) => {
  const session = await locals.getSession();
  
  if (!session?.user?.id) {
    throw error(401, 'Unauthorized');
  }

  // Load servers with economy enabled for feed notifications
  let servers = [];
  try {
    const { json } = await loadDashData(
      session.user.id,
      fetch,
      undefined,
      undefined,
      session,
      cookies
    );
    servers = json.servers || [];
  } catch (err) {
    console.error('Failed to load servers:', err);
  }

  return {
    userId: session.user.id,
    basePath: 'u',
    servers
  };
};

