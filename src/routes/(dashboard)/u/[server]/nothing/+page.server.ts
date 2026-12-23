import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals, parent }) => {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    throw new Error('Unauthorized');
  }

  const { server, permissions } = await parent();

  return {
    server,
    permissions,
    basePath: 'u'
  };
};

