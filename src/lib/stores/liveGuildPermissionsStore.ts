import { writable } from 'svelte/store';
import type { CombinedPermissions } from '$lib/permissions';

export interface LiveRosterPermissions {
  canCreate: boolean;
  canManage: boolean;
  canView: boolean;
}

export interface LivePollPermissions {
  canCreate: boolean;
  canManage: boolean;
  canView: boolean;
}

export interface LiveGuildPermissions {
  guildId: string;
  permissions: CombinedPermissions;
  rosterPermissions: LiveRosterPermissions;
  pollPermissions: LivePollPermissions;
  rosterShowcaseEnabled: boolean;
  rosterVotingEnabled?: boolean;
}

const initialState: LiveGuildPermissions | null = null;

function createLiveGuildPermissionsStore() {
  const { subscribe, set } = writable<LiveGuildPermissions | null>(initialState);

  return {
    subscribe,
    /** Set live permissions for a guild (e.g. after WebSocket guild.config.updated). */
    set,
    /** Clear live permissions (e.g. when navigating away). */
    clear: () => set(null)
  };
}

export const liveGuildPermissionsStore = createLiveGuildPermissionsStore();
