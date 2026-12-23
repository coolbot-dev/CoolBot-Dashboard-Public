/**
 * Neutral copy for roster dashboard region tours (non-editor pages).
 */

export const rosterRegionHelp = {
  listSearch:
    'Search matches roster name, description, and organizer. It applies together with the status, organizer, and tag filters below.',
  listFilters:
    'Use status, organizer, and tag filters to narrow the list. Options you cannot use are hidden based on your permissions.',
  listTable:
    'Each row is one roster. Click a row to open its detail page. Sort columns from the table headers.',
  listCreate:
    'Creates a new roster in the editor. You need permission to create rosters for this button to appear.',

  calendarNav:
    'Move between months, jump to today, or use the visibility toggles to include linked, draft, and archived rosters on the grid.',
  calendarGrid:
    'Each cell is one day. Rosters appear at their scheduled start time. Empty days may be clickable to start a new roster with that date pre-filled when you have create access.',

  archiveTable:
    'Archived rosters for this server. Click a row to open read-only details, attendance, voice timelines, and feedback when available.',
  archiveDetailSummary:
    'Summary of this archived event: organizer, schedule, location, tags, and sign-up versus attendance counts.',
  archiveDetailAttendance:
    'Legend for how member rows are colored: attended, no-show, wrong channel, or attended without a prior sign-up.',
  archiveDetailVoice:
    'Voice channel timelines show who joined voice and when, relative to the roster run.',

  overviewTourNav:
    'Use these five tabs to move between views. The tour walks each tab in order: Overview (summary cards and top organizers), Attendance (trends and rates), Members (no-show and engagement risk lists), Roles (how often each role fills), and Activity (when rosters run and pacing).',

  overviewTabOverview:
    'Summary for this server: media usage on rosters, tentative sign-up ratio, leader assignments, and average roles per roster. Below the cards you may see top organizers with roster counts and average attendance when enough archived data exists.',

  overviewTabAttendance:
    'Attendance-focused charts and tables: rates over time, per-roster breakdowns, and related metrics so you can see whether events are being followed through after sign-up.',

  overviewTabMembers:
    'Member-centric signals: a no-show watchlist for users with high missed rates, and a declining-attendance view for people whose recent attendance trails their longer-term average.',

  overviewTabRoles:
    'Role demand and capacity: charts and tables for which roster roles get the most signups, how often they appear, and how total capacity lines up with interest.',

  overviewTabActivity:
    'Timing patterns: peak roster start hours, average frequency (per week/month), and start-time discipline (late vs on-time vs early) when voice timing data is available.'
} as const;

export type RosterRegionHelpKey = keyof typeof rosterRegionHelp;
