import {
  getDefaultServerDashboardPath,
  type ServerDashboardPermissions
} from '$lib/dashboard/serverShell';

export type ServerPermissions = ServerDashboardPermissions;

export function getDefaultServerPage(
  serverId: string,
  permissions: ServerPermissions | null | undefined,
  basePath: string = '/u'
): string {
  if (!serverId) {
    return `${basePath}/nothing`;
  }

  return getDefaultServerDashboardPath({
    serverId,
    permissions: permissions ?? null
  }, {
    basePath: basePath as `/${string}`
  });
}
