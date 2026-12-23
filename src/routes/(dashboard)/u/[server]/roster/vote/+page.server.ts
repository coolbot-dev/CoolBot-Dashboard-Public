import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, parent }) => {
  const { canCreateRoster, canManageRoster } = await parent();
  const guildId = params.server ?? '';

  return {
    serverId: guildId,
    canCreateRoster: canCreateRoster ?? false,
    canManageRoster: canManageRoster ?? false
  };
};
