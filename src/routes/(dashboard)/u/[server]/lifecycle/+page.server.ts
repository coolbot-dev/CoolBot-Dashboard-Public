import { enforcePermission } from '$lib/permissions.js';

export async function load({ params, locals, parent, cookies }) {
  const session = await locals.getSession();
  if (!session?.user?.id) {
    throw new Error('Unauthorized');
  }

  const { server, permissions } = await parent();
  enforcePermission(permissions, 'lifecycle', params.server);

  return {
    server,
    lifecycle: null,
    permissions,
    basePath: 'u',
    serverId: params.server,
    userId: session.user.id
  };
}
