import { rosterStore } from './rosterStore';
import type { CombinedPermissions } from '$lib/permissions';

/**
 * Coordinates loading of all server-specific data based on permissions
 * Uses existing stores which already have their own caching (rosterStore, etc.)
 */
export async function prefetchServerData(
  serverId: string,
  userId: string,
  permissions: CombinedPermissions
): Promise<void> {
  // Prefetch rosters if user has permission
  // rosterStore already has IndexedDB caching built-in
  if (permissions.rosters) {
    const hasCreateOrManage = Boolean((permissions as any).createRoster || (permissions as any).manageRoster || permissions.manage);
    rosterStore.loadRosters(serverId, hasCreateOrManage).catch(err => {
      console.warn('[ServerCoordinator] Roster prefetch failed (non-critical):', err);
    });
  }

  // Other data (timelines, activity, analytics, etc.) is loaded on-demand
  // SvelteKit's preloadData (triggered in layout) will cache the loader responses
}

