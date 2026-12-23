export type RosterTourPageId =
  | 'list'
  | 'calendar'
  | 'overview'
  | 'archive'
  | 'archiveDetail'
  | 'editor';

const STORAGE_VERSION = 'v1';

export function rosterTourStorageKey(pageId: RosterTourPageId): string {
  return `rosterTour.${STORAGE_VERSION}.${pageId}.completed`;
}

/** Match `/u/:serverId/roster/...` and return which tour applies, if any. */
export function resolveRosterTourPageId(pathname: string): RosterTourPageId | null {
  const parts = pathname.split('/').filter(Boolean);
  const rosterIdx = parts.indexOf('roster');
  if (rosterIdx === -1) return null;
  const segs = parts.slice(rosterIdx + 1);
  if (segs.length === 0) return null;

  if (segs[0] === 'list') return 'list';
  if (segs[0] === 'calendar') return 'calendar';
  if (segs[0] === 'overview') return 'overview';
  if (segs[0] === 'archive') {
    if (segs.length >= 2 && segs[1] !== '') return 'archiveDetail';
    return 'archive';
  }

  if (segs.length >= 2 && segs[1] === 'edit') return 'editor';

  return null;
}
