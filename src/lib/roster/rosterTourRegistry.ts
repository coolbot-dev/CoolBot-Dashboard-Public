import type { DriveStep } from 'driver.js';
import { rosterFieldHelp } from '$lib/data/rosterFieldHelp';
import { rosterRegionHelp } from '$lib/data/rosterRegionHelp';
import type { RosterTourPageId } from '$lib/roster/rosterTourPaths';

export type RosterTourFieldKey = keyof typeof rosterFieldHelp;

/** Editor fields in default top-to-bottom order; missing DOM nodes are skipped at runtime. */
const EDITOR_TOUR_FIELD_ORDER: RosterTourFieldKey[] = [
  'name',
  'description',
  'location',
  'tags',
  'media',
  'channel',
  'startTime',
  'readyTimeOffset',
  'rolesIntro',
  'vcSidebarHelp',
  'vcGroup',
  'vcGroupPtt',
  'vcRoleEditorIntro',
  'moveRoleVcGroup',
  'roleName',
  'maxMembers',
  'subRoles',
  'requiredRoles',
  'allowOverflow',
  'template',
  'recurrence'
];

const EDITOR_FIELD_TITLE: Partial<Record<RosterTourFieldKey, string>> = {
  name: 'Name',
  description: 'Description',
  location: 'Location',
  tags: 'Tags',
  media: 'Media',
  channel: 'Channel',
  startTime: 'Start time',
  readyTimeOffset: 'Ready time',
  rolesIntro: 'Roles & VC groups',
  vcSidebarHelp: 'VC groups sidebar',
  vcGroupPtt: 'PTT for VC group',
  vcRoleEditorIntro: 'Role editor',
  template: 'Template',
  recurrence: 'Recurrence',
  roleName: 'Role name',
  maxMembers: 'Max members',
  vcGroup: 'VC group',
  moveRoleVcGroup: 'Move role VC group',
  requiredRoles: 'Required roles',
  allowOverflow: 'Overflow',
  subRoles: 'Sub-roles'
};

function fieldTitle(key: RosterTourFieldKey): string | undefined {
  return EDITOR_FIELD_TITLE[key];
}

function regionSteps(
  entries: Array<{ anchor: keyof typeof rosterRegionHelp; title?: string }>
): DriveStep[] {
  return entries.map(({ anchor, title }) => ({
    element: `[data-roster-tour="${anchor}"]`,
    popover: {
      title: title ?? anchor,
      description: rosterRegionHelp[anchor],
      side: 'bottom' as const,
      align: 'start' as const
    }
  }));
}

export function buildRosterTourSteps(pageId: RosterTourPageId): DriveStep[] {
  switch (pageId) {
    case 'list':
      return regionSteps([
        { anchor: 'listSearch', title: 'Search' },
        { anchor: 'listFilters', title: 'Filters' },
        { anchor: 'listTable', title: 'Roster list' },
        { anchor: 'listCreate', title: 'Create roster' }
      ]);
    case 'calendar':
      return regionSteps([
        { anchor: 'calendarNav', title: 'Navigation & visibility' },
        { anchor: 'calendarGrid', title: 'Calendar grid' }
      ]);
    case 'archive':
      return regionSteps([{ anchor: 'archiveTable', title: 'Archive' }]);
    case 'archiveDetail':
      return regionSteps([
        { anchor: 'archiveDetailSummary', title: 'Summary' },
        { anchor: 'archiveDetailAttendance', title: 'Attendance legend' },
        { anchor: 'archiveDetailVoice', title: 'Voice timeline' }
      ]);
    case 'overview':
      return regionSteps([
        { anchor: 'overviewTourNav', title: 'Overview tabs' },
        { anchor: 'overviewTabOverview', title: 'Overview tab' },
        { anchor: 'overviewTabAttendance', title: 'Attendance tab' },
        { anchor: 'overviewTabMembers', title: 'Members tab' },
        { anchor: 'overviewTabRoles', title: 'Roles tab' },
        { anchor: 'overviewTabActivity', title: 'Activity tab' }
      ]);
    case 'editor':
      return EDITOR_TOUR_FIELD_ORDER.map((key) => ({
        element: `[data-roster-tour="${key}"]`,
        popover: {
          title: fieldTitle(key),
          description: rosterFieldHelp[key],
          side: 'bottom' as const,
          align: 'start' as const
        }
      }));
  }
}
