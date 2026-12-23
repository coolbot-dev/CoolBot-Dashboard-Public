import {
  ActivityIcon,
  AnalyticsIcon,
  RostersIcon,
  TimelineIcon
} from '$lib/components/icons';
import { rsiExtensionStoreUrl } from '$lib/config/brandConstants';
import { administrationPages } from '$lib/admin/guildAdministration';
import {
  AlertTriangle,
  Banana,
  BarChart3,
  BookOpen,
  CreditCard,
  Gift,
  GitCompare,
  Package2,
  Receipt,
  Sparkles,
  Store,
  Settings,
  Ticket,
  Trophy,
  Workflow,
  Radio
} from 'lucide-svelte';

export type ServerDashboardGroupId =
  | 'overview'
  | 'operations'
  | 'monitoring'
  | 'automation'
  | 'content'
  | 'misc';

export type ServerDashboardPermissions = {
  activity?: boolean;
  lifecycle?: boolean;
  timelines?: boolean;
  rsiCompare?: boolean;
  rosters?: boolean;
  polls?: boolean;
  analytics?: boolean;
  analyticsEnabled?: boolean;
  economy?: boolean;
  ai?: boolean;
  guildKb?: boolean;
  ccus?: boolean;
  ccuListings?: boolean;
  tickets?: boolean;
  manage?: boolean;
  ticketPermissions?: {
    configure?: boolean;
  };
  [key: string]: unknown;
};

export type ServerDashboardRosterPermissions = {
  canCreate?: boolean;
  canManage?: boolean;
  canView?: boolean;
};

export type ServerDashboardPollPermissions = {
  canCreate?: boolean;
  canManage?: boolean;
  canView?: boolean;
};

export interface ServerDashboardContext {
  serverId: string;
  permissions?: ServerDashboardPermissions | null;
  rosterPermissions?: ServerDashboardRosterPermissions | null;
  pollPermissions?: ServerDashboardPollPermissions | null;
  rosterShowcaseEnabled?: boolean;
  rosterVotingEnabled?: boolean;
}

export type ServerDashboardBasePath = `/${string}`;

export interface ServerDashboardRouteOptions {
  basePath?: ServerDashboardBasePath;
}

export interface ServerDashboardPageMeta {
  title: string;
  subtitle: string;
  breadcrumbLabel?: string;
}

export interface ServerDashboardGroup {
  id: ServerDashboardGroupId;
  label: string;
}

type VisibilityRule = (context: ServerDashboardContext) => boolean;

export interface ServerDashboardNavChild {
  id: string;
  label: string;
  href: (serverId: string) => string;
  matches: (segments: string[]) => boolean;
  visible?: VisibilityRule;
  external?: boolean;
  page?: ServerDashboardPageMeta;
}

export interface ServerDashboardResolvedChild {
  id: string;
  label: string;
  href: (serverId: string) => string;
  matches: (segments: string[]) => boolean;
  visible?: VisibilityRule;
  external?: boolean;
  page: ServerDashboardPageMeta | null;
}

export interface ServerDashboardNavNode {
  id: string;
  label: string;
  section: ServerDashboardGroupId;
  order: number;
  href: (serverId: string) => string;
  icon: any;
  includeInDefaultSelection?: boolean;
  showInNav?: boolean;
  visible?: VisibilityRule;
  children?: ServerDashboardNavChild[];
  match: (segments: string[]) => boolean;
  resolvePage: (segments: string[], child: ServerDashboardResolvedChild | null) => ServerDashboardPageMeta | null;
}

export interface ServerDashboardResolvedRoute {
  section: ServerDashboardGroup;
  node: ServerDashboardNavNode;
  child: ServerDashboardResolvedChild | null;
  page: ServerDashboardPageMeta;
  breadcrumbPageLabel: string;
}

const GROUPS: ServerDashboardGroup[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'operations', label: 'Operations' },
  { id: 'monitoring', label: 'Monitoring' },
  { id: 'automation', label: 'Automation' },
  { id: 'content', label: 'Content' },
  { id: 'misc', label: 'Misc' }
];

const RSI_SCRAPER_EXTENSION_URL = rsiExtensionStoreUrl();

const RESERVED_ROSTER_SEGMENTS = new Set([
  'list',
  'calendar',
  'vote',
  'archive',
  'showcase',
  'overview',
  'create',
  'federation'
]);
const RESERVED_POLL_SEGMENTS = new Set(['list', 'create']);
const RESERVED_WORKFLOW_SEGMENTS = new Set(['variables', 'examples', 'docs']);
const RESERVED_KB_SEGMENTS = new Set(['new']);
const DEFAULT_SERVER_DASHBOARD_BASE_PATH = '/u' as const;

function isVisible(rule: VisibilityRule | undefined, context: ServerDashboardContext): boolean {
  return rule ? rule(context) : true;
}

function requirePermission(key: keyof ServerDashboardPermissions): VisibilityRule {
  return (context) => context.permissions?.[key] === true;
}

const canManageServer: VisibilityRule = (context) => context.permissions?.manage === true;

const canSeeRosterArchive: VisibilityRule = (context) =>
  Boolean(context.rosterPermissions?.canCreate || context.rosterPermissions?.canManage);

const canSeeRosterShowcase: VisibilityRule = (context) =>
  Boolean(
    context.rosterShowcaseEnabled &&
      (context.rosterPermissions?.canCreate || context.rosterPermissions?.canManage)
  );

const canSeeRosterVote: VisibilityRule = (context) =>
  Boolean(
    context.rosterVotingEnabled &&
      (context.rosterPermissions?.canView ||
        context.rosterPermissions?.canCreate ||
        context.rosterPermissions?.canManage)
  );

const canSeeOpsConsole: VisibilityRule = (context) =>
  Boolean(context.rosterPermissions?.canCreate || context.rosterPermissions?.canManage);

const canSeeTicketCategories: VisibilityRule = (context) =>
  context.permissions?.ticketPermissions?.configure === true;

const canSeeServerCcus: VisibilityRule = (context) =>
  Boolean(
    context.permissions?.manage === true ||
      context.permissions?.ccus === true ||
      context.permissions?.ccuListings === true
  );

function exactMatch(...target: string[]) {
  return (segments: string[]) =>
    segments.length === target.length && target.every((part, index) => segments[index] === part);
}

function prefixMatch(...target: string[]) {
  return (segments: string[]) =>
    segments.length >= target.length && target.every((part, index) => segments[index] === part);
}

function buildPage(
  title: string,
  subtitle: string,
  breadcrumbLabel?: string
): ServerDashboardPageMeta {
  return { title, subtitle, breadcrumbLabel };
}

function defaultNodePage(
  title: string,
  subtitle: string,
  breadcrumbLabel?: string
): (segments: string[], child: ServerDashboardResolvedChild | null) => ServerDashboardPageMeta | null {
  return (_segments, child) => child?.page ?? buildPage(title, subtitle, breadcrumbLabel);
}

function normalizeServerDashboardBasePath(
  basePath: ServerDashboardBasePath | undefined
): ServerDashboardBasePath {
  if (!basePath) {
    return DEFAULT_SERVER_DASHBOARD_BASE_PATH;
  }

  const normalized = basePath.startsWith('/') ? basePath : `/${basePath}`;
  return normalized.replace(/\/+$/, '') as ServerDashboardBasePath;
}

export function rebaseServerDashboardPath(
  pathname: string,
  options: ServerDashboardRouteOptions = {}
): string {
  const basePath = normalizeServerDashboardBasePath(options.basePath);
  if (basePath === DEFAULT_SERVER_DASHBOARD_BASE_PATH || !pathname.startsWith('/u/')) {
    return pathname;
  }

  return pathname.replace(/^\/u(?=\/|$)/, basePath);
}

function getRelativeSegments(
  pathname: string,
  serverId: string,
  options: ServerDashboardRouteOptions = {}
): string[] | null {
  const prefix = `${normalizeServerDashboardBasePath(options.basePath)}/${serverId}`;
  if (pathname === prefix || pathname === `${prefix}/`) {
    return [];
  }

  if (!pathname.startsWith(`${prefix}/`)) {
    return null;
  }

  return pathname
    .slice(prefix.length + 1)
    .split('/')
    .filter(Boolean);
}

function getVisibleChildren(
  node: ServerDashboardNavNode,
  context: ServerDashboardContext,
  options: ServerDashboardRouteOptions = {}
): ServerDashboardResolvedChild[] {
  const basePath = normalizeServerDashboardBasePath(options.basePath);

  return (node.children ?? [])
    .filter((child) => isVisible(child.visible, context))
    .map((child) => ({
      ...child,
      href: (serverId: string) => rebaseServerDashboardPath(child.href(serverId), { basePath }),
      page: child.page ?? null
    }));
}

function withBasePath(
  node: ServerDashboardNavNode,
  options: ServerDashboardRouteOptions = {}
): ServerDashboardNavNode {
  const basePath = normalizeServerDashboardBasePath(options.basePath);

  if (basePath === DEFAULT_SERVER_DASHBOARD_BASE_PATH) {
    return node;
  }

  return {
    ...node,
    href: (serverId: string) => rebaseServerDashboardPath(node.href(serverId), { basePath }),
    children: node.children?.map((child) => ({
      ...child,
      href: (serverId: string) => rebaseServerDashboardPath(child.href(serverId), { basePath })
    }))
  };
}

function resolveRostersPage(
  segments: string[],
  child: ServerDashboardResolvedChild | null
): ServerDashboardPageMeta | null {
  if (child?.page) {
    return child.page;
  }

  if (!prefixMatch('roster')(segments)) {
    return null;
  }

  if (exactMatch('roster', 'create')(segments)) {
    return buildPage('Create Roster', 'Create a new roster, schedule, and participation plan.', 'Create');
  }

  if (exactMatch('roster', 'vote', 'config')(segments)) {
    return buildPage('Roster Vote Config', 'Adjust roster voting rules, templates, and matching behavior.', 'Vote Config');
  }

  if (prefixMatch('roster', 'federation')(segments)) {
    if (exactMatch('roster', 'federation', 'accept')(segments)) {
      return buildPage(
        'Accept federated operation invite',
        'Join a cross-guild operation using an invite token from the host.',
        'Accept'
      );
    }
    if (segments.length === 2) {
      return buildPage(
        'Federated operations',
        'Host or join cross-guild operations and manage invites.',
        'Federation'
      );
    }
    return buildPage(
      'Federated operation',
      'Manage operation status, invites, roster links, and relay targets.',
      'Federation'
    );
  }

  if (prefixMatch('roster', 'archive')(segments) && segments.length > 2) {
    return buildPage('Archived Roster', 'Review archived roster details, attendance, and historical notes.', 'Archived Roster');
  }

  if (
    segments[0] === 'roster' &&
    segments.length >= 2 &&
    !RESERVED_ROSTER_SEGMENTS.has(segments[1])
  ) {
    if (segments[2] === 'workflow') {
      return buildPage('Roster Workflows', 'Automate this operation’s reminders, staffing alerts, and updates.', 'Workflows');
    }

    if (segments[2] === 'edit') {
      return buildPage('Edit Roster', 'Update roster structure, schedule, and participation requirements.', 'Edit');
    }

    return buildPage('Roster Details', 'Inspect roster status, participants, and related activity at a glance.', 'Details');
  }

  return buildPage(
    'Rosters',
    'Coordinate signups, archives, and participation across your server operations.'
  );
}

function resolveTicketsPage(
  segments: string[],
  child: ServerDashboardResolvedChild | null
): ServerDashboardPageMeta | null {
  if (child?.page) {
    return child.page;
  }

  if (!prefixMatch('tickets')(segments)) {
    return null;
  }

  if (prefixMatch('tickets', 'categories')(segments) && segments[2] === 'edit') {
    return buildPage('Edit Ticket Category', 'Update routing, ownership, and lifecycle settings for this category.', 'Edit');
  }

  if (
    segments[0] === 'tickets' &&
    segments.length === 2 &&
    segments[1] !== 'archived' &&
    segments[1] !== 'categories'
  ) {
    return buildPage('Ticket Details', 'Review the conversation, ownership, and current status for this ticket.', 'Details');
  }

  return buildPage('Tickets', 'Stay on top of the live queue, handoffs, and stale conversations.');
}

function resolvePollsPage(
  segments: string[],
  child: ServerDashboardResolvedChild | null
): ServerDashboardPageMeta | null {
  if (child?.page) {
    return child.page;
  }

  if (!prefixMatch('poll')(segments)) {
    return null;
  }

  if (exactMatch('poll', 'create')(segments)) {
    return buildPage('Create Poll', 'Create a new poll, configure responses, and publish it to your server.', 'Create');
  }

  if (
    segments[0] === 'poll' &&
    segments.length >= 2 &&
    !RESERVED_POLL_SEGMENTS.has(segments[1])
  ) {
    if (segments[2] === 'edit') {
      return buildPage('Edit Poll', 'Adjust options, targeting, and result behavior for this poll.', 'Edit');
    }

    return buildPage('Poll Details', 'Review participation, current results, and poll configuration.', 'Details');
  }

  return buildPage('Polls', 'Create polls, monitor participation, and review final outcomes.');
}

function resolveAnalyticsPage(
  segments: string[],
  child: ServerDashboardResolvedChild | null
): ServerDashboardPageMeta | null {
  if (child?.page) {
    return child.page;
  }

  if (!prefixMatch('analytics')(segments)) {
    return null;
  }

  if (prefixMatch('analytics', 'users')(segments) && segments.length > 2) {
    return buildPage('User Analytics', 'Drill into member activity, lifecycle, and engagement for a single user.', 'User');
  }

  return buildPage('Analytics', 'Track growth, churn, engagement, and member behavior.');
}

function resolveWorkflowsPage(
  segments: string[],
  child: ServerDashboardResolvedChild | null
): ServerDashboardPageMeta | null {
  if (child?.page) {
    return child.page;
  }

  if (segments[0] === 'apikeys') {
    return buildPage('API Keys', 'Manage the credentials and external integrations used by your workflows.', 'API Keys');
  }

  if (!prefixMatch('workflow')(segments)) {
    return null;
  }

  if (
    segments[0] === 'workflow' &&
    segments.length >= 2 &&
    !RESERVED_WORKFLOW_SEGMENTS.has(segments[1])
  ) {
    if (segments[2] === 'edit') {
      return buildPage('Edit Workflow', 'Modify workflow steps, triggers, and automation behavior.', 'Edit');
    }

    if (segments[2] === 'logs') {
      return buildPage('Workflow Logs', 'Inspect workflow runs, failures, and recent execution history.', 'Logs');
    }

    if (segments[2] === 'versions') {
      return buildPage('Workflow Versions', 'Compare workflow revisions and restore earlier versions when needed.', 'Versions');
    }
  }

  return buildPage('Workflows', 'Automate server actions, variables, and reusable operational flows.');
}

function resolveAiPage(
  segments: string[],
  child: ServerDashboardResolvedChild | null
): ServerDashboardPageMeta | null {
  if (child?.page) {
    return child.page;
  }

  if (!prefixMatch('ai')(segments)) {
    return null;
  }

  if (exactMatch('ai', 'credits')(segments)) {
    return buildPage('AI Credits', 'Review AI credit balance, allocation, and recent usage by this server.', 'Credits');
  }

  return buildPage('AI', 'Configure models, prompts, scenarios, and usage for this server.');
}

function resolveKnowledgeBasePage(
  segments: string[],
  child: ServerDashboardResolvedChild | null
): ServerDashboardPageMeta | null {
  if (child?.page) {
    return child.page;
  }

  if (!prefixMatch('kb')(segments)) {
    return null;
  }

  if (exactMatch('kb', 'new')(segments)) {
    return buildPage('New Article', 'Create a new article for your guild knowledge base.', 'New');
  }

  if (
    segments[0] === 'kb' &&
    segments.length >= 2 &&
    !RESERVED_KB_SEGMENTS.has(segments[1])
  ) {
    if (segments[2] === 'edit') {
      if (segments[3] === 'history') {
        return buildPage('Article History', 'Review previous article revisions and collaboration history.', 'History');
      }

      return buildPage('Edit Article', 'Update article content, metadata, and publishing status.', 'Edit');
    }

    return buildPage('Article', 'Read and manage this knowledge base article.', 'Article');
  }

  return buildPage('Guild KB', 'Manage searchable articles, drafts, and guild knowledge.');
}

function resolveMiscPage(
  segments: string[],
  child: ServerDashboardResolvedChild | null
): ServerDashboardPageMeta | null {
  if (child?.page) {
    return child.page;
  }

  if (prefixMatch('components')(segments)) {
    if (segments[1] === 'edit' && segments[2] === 'embed') {
      return buildPage('Embed Editor', 'Create and refine reusable embed-driven message layouts.', 'Embed Editor');
    }

    if (segments[1] === 'edit' && segments[2] === 'componentsv2') {
      return buildPage('Component Editor', 'Build and iterate on reusable component-based interaction flows.', 'Component Editor');
    }

    return buildPage('Components', 'Build reusable messages, buttons, and component flows.', 'Components');
  }

  if (prefixMatch('embeds')(segments)) {
    if (segments[1] === 'edit') {
      return buildPage('Edit Embed', 'Update rich embed content with live feedback while you work.', 'Edit Embed');
    }

    return buildPage('Embeds', 'Manage rich embed content and reusable server message layouts.', 'Embeds');
  }

  if (prefixMatch('misc', 'templates')(segments)) {
    return buildPage('Templates', 'Preview, import, and apply reusable server templates.', 'Templates');
  }

  return buildPage('Misc', 'Access reusable tools, templates, and supporting server utilities.');
}

const SERVER_NAV_NODES: ServerDashboardNavNode[] = [
  {
    id: 'rosters',
    label: 'Rosters',
    section: 'operations',
    order: 10,
    href: (serverId) => `/u/${serverId}/roster/list`,
    icon: RostersIcon,
    visible: requirePermission('rosters'),
    children: [
      {
        id: 'rosters-list',
        label: 'List',
        href: (serverId) => `/u/${serverId}/roster/list`,
        matches: exactMatch('roster', 'list'),
        page: buildPage('Rosters', 'Browse active rosters, templates, and participation status.', 'Rosters')
      },
      {
        id: 'rosters-calendar',
        label: 'Calendar',
        href: (serverId) => `/u/${serverId}/roster/calendar`,
        matches: prefixMatch('roster', 'calendar'),
        page: buildPage('Roster Calendar', 'Review roster schedules and upcoming participation windows.', 'Calendar')
      },
      {
        id: 'rosters-vote',
        label: 'Vote',
        href: (serverId) => `/u/${serverId}/roster/vote`,
        matches: exactMatch('roster', 'vote'),
        visible: canSeeRosterVote,
        page: buildPage('Roster Voting', 'Manage roster voting participation and active selections.', 'Vote')
      },
      {
        id: 'rosters-archive',
        label: 'Archive',
        href: (serverId) => `/u/${serverId}/roster/archive`,
        matches: exactMatch('roster', 'archive'),
        visible: canSeeRosterArchive,
        page: buildPage('Roster Archive', 'Browse archived rosters, outcomes, and historical participation.', 'Archive')
      },
      {
        id: 'rosters-showcase',
        label: 'Showcase',
        href: (serverId) => `/u/${serverId}/roster/showcase`,
        matches: prefixMatch('roster', 'showcase'),
        visible: canSeeRosterShowcase,
        page: buildPage('Roster Showcase', 'Control the public-facing roster showcase and featured content.', 'Showcase')
      },
      {
        id: 'rosters-overview',
        label: 'Overview',
        href: (serverId) => `/u/${serverId}/roster/overview`,
        matches: prefixMatch('roster', 'overview'),
        visible: (context) =>
          Boolean(context.rosterPermissions?.canCreate || context.rosterPermissions?.canManage),
        page: buildPage('Roster Overview', 'Review summary metrics, roster health, and participation trends.', 'Overview')
      },
      {
        id: 'rosters-federation',
        label: 'Federation',
        href: (serverId) => `/u/${serverId}/roster/federation`,
        matches: prefixMatch('roster', 'federation'),
        page: buildPage(
          'Federated operations',
          'Host or join cross-guild operations and manage invites.',
          'Federation'
        )
      },
      {
        id: 'rosters-ops',
        label: 'Ops Console',
        href: (serverId) => `/u/${serverId}/ops`,
        matches: exactMatch('ops'),
        visible: canSeeOpsConsole,
        page: buildPage('Ops Console', 'Run roster runtime actions and VC quick controls from one place.', 'Ops Console')
      }
    ],
    match: (segments) => prefixMatch('roster')(segments) || exactMatch('ops')(segments),
    resolvePage: resolveRostersPage
  },
  {
    id: 'comms',
    label: 'Comms',
    section: 'operations',
    order: 24,
    href: (serverId) => `/u/${serverId}/comms/relays`,
    icon: Radio,
    visible: requirePermission('voiceCoordination'),
    children: [
      { id: 'comms-relays', label: 'Relays', href: (serverId) => `/u/${serverId}/comms/relays`, matches: (segments) => prefixMatch('comms')(segments) && segments[1] !== 'identities', page: buildPage('Comms', '', 'Relays') },
      { id: 'comms-identities', label: 'Identities', href: (serverId) => `/u/${serverId}/comms/identities`, matches: prefixMatch('comms','identities'), visible: (context) => canManageServer(context) || context.permissions?.voiceCoordinationManage === true, page: buildPage('Identity pool', '', 'Identities') },
    ],
    match: prefixMatch('comms'),
    resolvePage: () => buildPage('Comms', ''),
  },
  {
    id: 'ccus',
    label: 'CCUs',
    section: 'operations',
    order: 25,
    href: (serverId) => `/u/${serverId}/ccus`,
    icon: Store,
    visible: canSeeServerCcus,
    match: prefixMatch('ccus'),
    resolvePage: (_segments) =>
      buildPage('Server CCUs', 'View CCU listings published by members for this server.')
  },
  {
    id: 'polls',
    label: 'Polls',
    section: 'operations',
    order: 40,
    href: (serverId) => `/u/${serverId}/poll/list`,
    icon: BarChart3,
    visible: requirePermission('polls'),
    match: prefixMatch('poll'),
    resolvePage: resolvePollsPage
  },
  {
    id: 'tickets',
    label: 'Tickets',
    section: 'operations',
    order: 50,
    href: (serverId) => `/u/${serverId}/tickets`,
    icon: Ticket,
    visible: requirePermission('tickets'),
    children: [
      {
        id: 'tickets-active',
        label: 'Active',
        href: (serverId) => `/u/${serverId}/tickets`,
        matches: exactMatch('tickets'),
        page: buildPage('Active Tickets', 'Focus on the live ticket queue and current ownership.', 'Active')
      },
      {
        id: 'tickets-archived',
        label: 'Archived',
        href: (serverId) => `/u/${serverId}/tickets/archived`,
        matches: prefixMatch('tickets', 'archived'),
        page: buildPage('Archived Tickets', 'Review closed tickets, prior handoffs, and older support work.', 'Archived')
      },
      {
        id: 'tickets-categories',
        label: 'Categories',
        href: (serverId) => `/u/${serverId}/tickets/categories`,
        matches: prefixMatch('tickets', 'categories'),
        visible: canSeeTicketCategories,
        page: buildPage('Ticket Categories', 'Configure category routing, ownership, and ticket workflow rules.', 'Categories')
      }
    ],
    match: prefixMatch('tickets'),
    resolvePage: resolveTicketsPage
  },
  {
    id: 'activity',
    label: 'Lifecycle',
    section: 'monitoring',
    order: 60,
    href: (serverId) => `/u/${serverId}/lifecycle`,
    icon: ActivityIcon,
    visible: (context) => context.permissions?.lifecycle === true || context.permissions?.activity === true,
    children: [
      {
        id: 'lifecycle-members',
        label: 'Members',
        href: (serverId) => `/u/${serverId}/lifecycle`,
        matches: (segments) => exactMatch('lifecycle')(segments) || exactMatch('activity')(segments),
        page: buildPage('Lifecycle', 'Track member stage, review status, and inactivity risk from one place.', 'Members')
      },
      {
        id: 'lifecycle-config',
        label: 'Config',
        href: (serverId) => `/u/${serverId}/lifecycle/core`,
        matches: (segments) =>
          exactMatch('lifecycle', 'core')(segments) || exactMatch('lifecycle', 'applications')(segments),
        page: buildPage('Lifecycle configuration', 'Stages, activity, roles, applications.', 'Config')
      }
    ],
    match: (segments) => prefixMatch('lifecycle')(segments) || prefixMatch('activity')(segments),
    resolvePage: defaultNodePage(
      'Lifecycle',
      'Track member stage, review status, and inactivity risk from one place.'
    )
  },
  {
    id: 'timeline',
    label: 'Timeline',
    section: 'monitoring',
    order: 70,
    href: (serverId) => `/u/${serverId}/timeline`,
    icon: TimelineIcon,
    visible: requirePermission('timelines'),
    match: prefixMatch('timeline'),
    resolvePage: (_segments) =>
      buildPage('Timeline', 'Inspect voice activity, timeline events, and historical movement over time.')
  },
  {
    id: 'compare',
    label: 'RSI Compare',
    section: 'monitoring',
    order: 80,
    href: (serverId) => `/u/${serverId}/compare/v2`,
    icon: GitCompare,
    visible: requirePermission('rsiCompare'),
    children: [
      {
        id: 'compare-main',
        label: 'Compare',
        href: (serverId) => `/u/${serverId}/compare/v2`,
        matches: prefixMatch('compare', 'v2'),
        page: buildPage('RSI Compare', 'Audit org membership, roster uploads, and Discord role alignment.', 'Compare')
      },
      {
        id: 'compare-reports',
        label: 'Reports',
        href: (serverId) => `/u/${serverId}/compare/reports`,
        matches: prefixMatch('compare', 'reports'),
        page: buildPage('RSI Compare Reports', 'Review previous compare runs, findings, and role sync results.', 'Reports')
      },
      {
        id: 'compare-config',
        label: 'Config',
        href: (serverId) => `/u/${serverId}/compare/config`,
        matches: prefixMatch('compare', 'config'),
        visible: canManageServer,
        page: buildPage('RSI Compare Config', 'Adjust compare mappings, sync settings, and roster import behavior.', 'Config')
      },
      {
        id: 'compare-extension',
        label: 'Chrome extension',
        href: () => RSI_SCRAPER_EXTENSION_URL,
        matches: () => false,
        external: true
      }
    ],
    match: prefixMatch('compare'),
    resolvePage: (segments, child) => {
      if (child?.page) {
        if (prefixMatch('compare', 'reports')(segments) && segments.length > 2) {
          return buildPage('RSI Compare Report', 'Inspect the full details and outcomes from a prior compare run.', 'Report');
        }

        return child.page;
      }

      if (prefixMatch('compare')(segments)) {
        return buildPage('RSI Compare', 'Audit org membership, roster uploads, and Discord role alignment.');
      }

      return null;
    }
  },
  {
    id: 'analytics',
    label: 'Analytics',
    section: 'monitoring',
    order: 90,
    href: (serverId) => `/u/${serverId}/analytics`,
    icon: AnalyticsIcon,
    visible: requirePermission('analytics'),
    children: [
      {
        id: 'analytics-overview',
        label: 'Overview',
        href: (serverId) => `/u/${serverId}/analytics`,
        matches: exactMatch('analytics'),
        page: buildPage('Analytics', 'Track growth, churn, engagement, and member behavior.', 'Analytics')
      },
      {
        id: 'analytics-insights',
        label: 'Insights',
        href: (serverId) => `/u/${serverId}/analytics/insights`,
        matches: prefixMatch('analytics', 'insights'),
        page: buildPage('Analytics Insights', 'Review the highest-signal takeaways and notable behavior changes.', 'Insights')
      },
      {
        id: 'analytics-activities',
        label: 'Activities',
        href: (serverId) => `/u/${serverId}/analytics/activities`,
        matches: prefixMatch('analytics', 'activities'),
        page: buildPage('Analytics Activities', 'Explore activity-level trends and participation changes over time.', 'Activities')
      },
      {
        id: 'analytics-users',
        label: 'Users',
        href: (serverId) => `/u/${serverId}/analytics/users`,
        matches: prefixMatch('analytics', 'users'),
        page: buildPage('Analytics Users', 'Inspect member-level analytics, segments, and engagement health.', 'Users')
      },
      {
        id: 'analytics-channels',
        label: 'Channels',
        href: (serverId) => `/u/${serverId}/analytics/channels`,
        matches: prefixMatch('analytics', 'channels'),
        page: buildPage('Analytics Channels', 'See which channels drive activity, attention, and ongoing participation.', 'Channels')
      },
      {
        id: 'analytics-patterns',
        label: 'Patterns',
        href: (serverId) => `/u/${serverId}/analytics/patterns`,
        matches: prefixMatch('analytics', 'patterns'),
        page: buildPage('Analytics Patterns', 'Spot recurring engagement patterns, anomalies, and stability changes.', 'Patterns')
      },
      {
        id: 'analytics-roles',
        label: 'Roles',
        href: (serverId) => `/u/${serverId}/analytics/roles`,
        matches: prefixMatch('analytics', 'roles'),
        page: buildPage('Analytics Roles', 'Compare role distribution, activity, and role-based participation trends.', 'Roles')
      },
      {
        id: 'analytics-lifecycle',
        label: 'Lifecycle',
        href: (serverId) => `/u/${serverId}/analytics/lifecycle`,
        matches: prefixMatch('analytics', 'lifecycle'),
        page: buildPage('Analytics Lifecycle', 'Track member onboarding, retention, churn, and lifecycle movement.', 'Lifecycle')
      },
      {
        id: 'analytics-config',
        label: 'Config',
        href: (serverId) => `/u/${serverId}/analytics/config`,
        matches: prefixMatch('analytics', 'config'),
        visible: canManageServer,
        page: buildPage('Analytics Config', 'Tune analytics collection, thresholds, and operational settings.', 'Config')
      }
    ],
    match: (segments) => prefixMatch('analytics')(segments) && segments[1] !== 'leaderboard',
    resolvePage: resolveAnalyticsPage
  },
  {
    id: 'audit',
    label: 'Audit',
    section: 'overview',
    order: 5,
    href: (serverId) => `/u/${serverId}/audit`,
    icon: Receipt,
    visible: canManageServer,
    match: exactMatch('audit'),
    resolvePage: defaultNodePage(
      'Audit',
      'Review server-wide changes, object lifecycle events, and user-visible actions.'
    )
  },
  {
    id: 'safety',
    label: 'Safety',
    section: 'overview',
    order: 6,
    href: (serverId) => `/u/${serverId}/safety`,
    icon: AlertTriangle,
    visible: canManageServer,
    match: exactMatch('safety'),
    resolvePage: defaultNodePage(
      'Safety',
      'Scan permissions and configuration issues that can break operational features.'
    )
  },
  {
    id: 'leaderboard',
    label: 'Leaderboard',
    section: 'monitoring',
    order: 100,
    href: (serverId) => `/u/${serverId}/analytics/leaderboard`,
    icon: Trophy,
    visible: requirePermission('analyticsEnabled'),
    match: exactMatch('analytics', 'leaderboard'),
    resolvePage: defaultNodePage(
      'Leaderboard',
      'Review leaderboard standings and rank-based performance across the server.'
    )
  },
  {
    id: 'top-earners',
    label: 'Top Earners',
    section: 'monitoring',
    order: 110,
    href: (serverId) => `/u/${serverId}/economy/leaderboard`,
    icon: Receipt,
    visible: requirePermission('economy'),
    match: prefixMatch('economy', 'leaderboard'),
    resolvePage: defaultNodePage(
      'Top Earners',
      'Track the leading earners and economy standings for this server.'
    )
  },
  {
    id: 'ai',
    label: 'AI',
    section: 'automation',
    order: 120,
    href: (serverId) => `/u/${serverId}/ai`,
    icon: Sparkles,
    visible: requirePermission('ai'),
    children: [
      {
        id: 'ai-config',
        label: 'Config',
        href: (serverId) => `/u/${serverId}/ai`,
        matches: exactMatch('ai'),
        page: buildPage('AI', 'Configure models, prompts, scenarios, and usage for this server.', 'Config')
      },
      {
        id: 'ai-usage',
        label: 'Usage',
        href: (serverId) => `/u/${serverId}/ai/usage`,
        matches: prefixMatch('ai', 'usage'),
        page: buildPage('AI Usage', 'Review AI usage, activity, and operational cost signals.', 'Usage')
      }
    ],
    match: prefixMatch('ai'),
    resolvePage: resolveAiPage
  },
  {
    id: 'workflows',
    label: 'Workflows',
    section: 'automation',
    order: 130,
    href: (serverId) => `/u/${serverId}/workflow`,
    icon: Workflow,
    visible: canManageServer,
    children: [
      {
        id: 'workflows-all',
        label: 'All Workflows',
        href: (serverId) => `/u/${serverId}/workflow`,
        matches: exactMatch('workflow'),
        page: buildPage('Workflows', 'Automate server actions, variables, and reusable operational flows.', 'Workflows')
      },
      {
        id: 'workflows-variables',
        label: 'Global Variables',
        href: (serverId) => `/u/${serverId}/workflow/variables`,
        matches: prefixMatch('workflow', 'variables'),
        page: buildPage('Global Variables', 'Manage reusable variables and shared workflow inputs.', 'Global Variables')
      },
      {
        id: 'workflows-examples',
        label: 'Examples',
        href: (serverId) => `/u/${serverId}/workflow/examples`,
        matches: prefixMatch('workflow', 'examples'),
        page: buildPage('Workflow Examples', 'Review example flows and starter templates for common automation tasks.', 'Examples')
      },
      {
        id: 'workflows-docs',
        label: 'Documentation',
        href: (serverId) => `/u/${serverId}/workflow/docs`,
        matches: prefixMatch('workflow', 'docs'),
        page: buildPage('Workflow Docs', 'Reference workflow concepts, components, and implementation guidance.', 'Documentation')
      },
      {
        id: 'workflows-apikeys',
        label: 'API Keys',
        href: (serverId) => `/u/${serverId}/apikeys`,
        matches: prefixMatch('apikeys'),
        page: buildPage('API Keys', 'Manage the credentials and external integrations used by your workflows.', 'API Keys')
      }
    ],
    match: (segments) => prefixMatch('workflow')(segments) || prefixMatch('apikeys')(segments),
    resolvePage: resolveWorkflowsPage
  },
  {
    id: 'guild-kb',
    label: 'Guild KB',
    section: 'content',
    order: 140,
    href: (serverId) => `/u/${serverId}/kb`,
    icon: BookOpen,
    visible: requirePermission('guildKb'),
    match: prefixMatch('kb'),
    resolvePage: resolveKnowledgeBasePage
  },
  {
    id: 'components',
    label: 'Components',
    section: 'content',
    order: 150,
    href: (serverId) => `/u/${serverId}/components/list`,
    icon: Banana,
    visible: canManageServer,
    match: prefixMatch('components'),
    resolvePage: resolveMiscPage
  },
  {
    id: 'guild-administration',
    label: 'Administration',
    showInNav: false,
    section: 'misc',
    order: 10,
    href: (serverId) => `/u/${serverId}/admin/tags`,
    icon: Package2,
    visible: canManageServer,
    children: administrationPages.map(page => ({
      id: `admin-${page.section}`,
      label: page.title,
      href: (serverId: string) => `/u/${serverId}/admin/${page.section}`,
      matches: exactMatch('admin', page.section),
      page: buildPage(page.title, page.description)
    })),
    match: prefixMatch('admin'),
    resolvePage: defaultNodePage('Administration', 'Manage guild resources and administrative operations.')
  },
  {
    id: 'settings',
    label: 'Settings',
    section: 'overview',
    order: 10,
    href: (serverId) => `/u/${serverId}/edit`,
    icon: Settings,
    visible: canManageServer,
    match: prefixMatch('edit'),
    resolvePage: defaultNodePage(
      'Settings',
      'Configure server-level settings, permissions, and operational defaults.'
    )
  }
];
export function getServerDashboardGroups(): ServerDashboardGroup[] {
  return GROUPS;
}

export function getVisibleServerDashboardNavNodes(
  context: ServerDashboardContext,
  options: ServerDashboardRouteOptions = {}
): ServerDashboardNavNode[] {
  return SERVER_NAV_NODES.filter(
    (node) => isVisible(node.visible, context) && node.showInNav !== false
  ).map((node) => withBasePath(node, options));
}

function getRoutableServerDashboardNodes(
  context: ServerDashboardContext,
  options: ServerDashboardRouteOptions = {}
): ServerDashboardNavNode[] {
  return SERVER_NAV_NODES.filter((node) => isVisible(node.visible, context)).map((node) =>
    withBasePath(node, options)
  );
}

export function getVisibleServerDashboardChildren(
  node: ServerDashboardNavNode,
  context: ServerDashboardContext,
  options: ServerDashboardRouteOptions = {}
): ServerDashboardResolvedChild[] {
  return getVisibleChildren(node, context, options);
}

export function groupServerDashboardNavNodes(nodes: ServerDashboardNavNode[]): Array<{
  group: ServerDashboardGroup;
  items: ServerDashboardNavNode[];
}> {
  return GROUPS.map((group) => ({
    group,
    items: nodes
      .filter((node) => node.section === group.id)
      .sort((left, right) => left.order - right.order)
  })).filter((entry) => entry.items.length > 0);
}

export function getServerDashboardNavLabels(
  context: ServerDashboardContext,
  options: ServerDashboardRouteOptions = {}
): string[] {
  return getVisibleServerDashboardNavNodes(context, options).map((node) => node.label);
}

export function getGroupedServerDashboardNavLabels(
  context: ServerDashboardContext,
  options: ServerDashboardRouteOptions = {}
): Array<{
  group: ServerDashboardGroup;
  labels: string[];
}> {
  return groupServerDashboardNavNodes(getVisibleServerDashboardNavNodes(context, options)).map(
    (entry) => ({
      group: entry.group,
      labels: entry.items.map((item) => item.label)
    })
  );
}

export function resolveServerDashboardRoute(
  pathname: string,
  context: ServerDashboardContext,
  options: ServerDashboardRouteOptions = {}
): ServerDashboardResolvedRoute | null {
  const segments = getRelativeSegments(pathname, context.serverId, options);
  if (!segments) {
    return null;
  }

  const groupMap = new Map(GROUPS.map((group) => [group.id, group]));

  for (const node of getRoutableServerDashboardNodes(context, options)) {
    if (!node.match(segments)) {
      continue;
    }

    const group = groupMap.get(node.section);
    if (!group) {
      continue;
    }

    const child =
      getVisibleChildren(node, context, options).find((candidate) => candidate.matches(segments)) ??
      null;
    const page = node.resolvePage(segments, child);

    if (!page) {
      continue;
    }

    return {
      section: group,
      node,
      child,
      page,
      breadcrumbPageLabel:
        page.breadcrumbLabel ?? child?.label ?? child?.page?.breadcrumbLabel ?? node.label
    };
  }

  return null;
}

export function getDefaultServerDashboardPath(
  context: ServerDashboardContext,
  options: ServerDashboardRouteOptions = {}
): string {
  const basePath = normalizeServerDashboardBasePath(options.basePath);
  const visibleNodes = getVisibleServerDashboardNavNodes(context, options);
  const defaultNode = visibleNodes
    .filter((node) => node.includeInDefaultSelection !== false)
    .sort((left, right) => left.order - right.order)[0];

  return defaultNode
    ? defaultNode.href(context.serverId)
    : rebaseServerDashboardPath(`/u/${context.serverId}/nothing`, { basePath });
}
