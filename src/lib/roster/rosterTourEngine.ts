import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';
import { rosterTourStorageKey, type RosterTourPageId } from '$lib/roster/rosterTourPaths';

type DriverInstance = ReturnType<typeof driver>;

let active: DriverInstance | null = null;
let maxReachedIndex = 0;

function selectorExists(step: DriveStep): boolean {
  const sel = typeof step.element === 'string' ? step.element : null;
  if (!sel || typeof document === 'undefined') return false;
  try {
    return document.querySelector(sel) !== null;
  } catch {
    return false;
  }
}

export function destroyRosterTour(): void {
  try {
    active?.destroy();
  } catch {
    // ignore
  }
  active = null;
  maxReachedIndex = 0;
}

/** Fired before the roster editor tour measures the DOM so the sidebar can select a VC group + role for detail steps. */
export const ROSTER_TOUR_EDITOR_STARTED = 'roster-tour-editor-started';

/** Fired when an overview tour step targets a tab panel so the page can switch tabs before Driver measures layout. */
export const ROSTER_TOUR_OVERVIEW_TAB = 'roster-tour-overview-tab';

const OVERVIEW_TOUR_TAB_BY_ANCHOR: Record<string, string> = {
  overviewTabOverview: 'overview',
  overviewTabAttendance: 'attendance',
  overviewTabMembers: 'members',
  overviewTabRoles: 'roles',
  overviewTabActivity: 'activity'
};

function overviewTabForTourAnchor(dataAttr: string | null): string | null {
  if (!dataAttr) return null;
  return OVERVIEW_TOUR_TAB_BY_ANCHOR[dataAttr] ?? null;
}

/**
 * Starts a filtered driver.js tour. Steps whose selector has no matching element are dropped.
 */
export function startRosterTour(pageId: RosterTourPageId, steps: DriveStep[]): void {
  destroyRosterTour();
  if (typeof window === 'undefined') return;

  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const beginTour = () => {
    const filtered = steps.filter(selectorExists);
    if (filtered.length === 0) return;

    maxReachedIndex = 0;

    active = driver({
      showProgress: true,
      smoothScroll: !reduceMotion,
      animate: !reduceMotion,
      allowClose: true,
      overlayOpacity: 0.65,
      nextBtnText: 'Next',
      prevBtnText: 'Back',
      doneBtnText: 'Done',
      steps: filtered,
      onHighlightStarted: (el, _step, { driver: d }) => {
        const scroll = () =>
          el?.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });

        if (pageId === 'overview' && el) {
          const tab = overviewTabForTourAnchor(el.getAttribute('data-roster-tour'));
          if (tab) {
            window.dispatchEvent(
              new CustomEvent(ROSTER_TOUR_OVERVIEW_TAB, { detail: { tab } })
            );
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                try {
                  d.refresh();
                } catch {
                  // ignore
                }
                scroll();
              });
            });
            return;
          }
        }

        scroll();
      },
      onHighlighted: (_el, _step, { driver: d }) => {
        const i = d.getActiveIndex();
        if (typeof i === 'number' && i > maxReachedIndex) maxReachedIndex = i;
      },
      onDestroyed: () => {
        if (maxReachedIndex >= filtered.length - 1) {
          try {
            localStorage.setItem(rosterTourStorageKey(pageId), String(Date.now()));
          } catch {
            // ignore
          }
        }
        active = null;
        maxReachedIndex = 0;
      }
    });

    active.drive(0);
  };

  if (pageId === 'editor') {
    window.dispatchEvent(new CustomEvent(ROSTER_TOUR_EDITOR_STARTED));
    // Allow the sidebar listener to select a VC group + role before measuring steps.
    setTimeout(beginTour, 32);
  } else {
    beginTour();
  }
}
