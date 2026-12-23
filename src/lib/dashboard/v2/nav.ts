import {
  Activity,
  BarChart3,
  Bot,
  Boxes,
  BookOpen,
  BrainCircuit,
  FolderKanban,
  Gift,
  GitCompare,
  Package2,
  Receipt,
  Settings,
  ShieldCheck,
  Ticket,
  TimerReset,
  Users,
  Vote,
  Waypoints
} from 'lucide-svelte';

export type DashboardScope = 'server' | 'self' | 'owner';
export type DashboardSectionId =
  | 'overview'
  | 'operations'
  | 'monitoring'
  | 'automation'
  | 'content'
  | 'configuration';
export type DashboardPageMode = 'overview' | 'list' | 'detail' | 'workspace';
export type DashboardRouteId =
  | 'activity'
  | 'timeline'
  | 'compare'
  | 'analytics'
  | 'rosters'
  | 'tickets'
  | 'polls'
  | 'workflows'
  | 'ai'
  | 'knowledge-base'
  | 'components'
  | 'embeds'
  | 'templates'
  | 'server-settings';

export type ServerPermissions = {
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
  tickets?: boolean;
  manage?: boolean;
  ticketPermissions?: {
    configure?: boolean;
  };
  [key: string]: unknown;
};

export type RosterPermissions = {
  canCreate?: boolean;
  canManage?: boolean;
  canView?: boolean;
};

export type PollPermissions = {
  canCreate?: boolean;
  canManage?: boolean;
  canView?: boolean;
};

export interface DashboardNavContext {
  serverId: string;
  permissions?: ServerPermissions | null;
  rosterPermissions?: RosterPermissions | null;
  pollPermissions?: PollPermissions | null;
  rosterShowcaseEnabled?: boolean;
  rosterVotingEnabled?: boolean;
}

export interface DashboardPageFrameDefinition {
  title: string;
  subtitle: string;
  mode: DashboardPageMode;
  showHeader?: boolean;
}

type VisibilityRule = (context: DashboardNavContext) => boolean;
type MatchBuilder = (serverId: string) => RegExp[];
type HrefBuilder = (serverId: string) => string;

export interface DashboardNavChild {
  id: string;
  label: string;
  href: HrefBuilder;
  match: MatchBuilder;
  visible?: VisibilityRule;
  external?: boolean;
  page?: Partial<DashboardPageFrameDefinition>;
}

export interface DashboardNavNode {
  id: DashboardRouteId;
  label: string;
  section: DashboardSectionId;
  order: number;
  href: HrefBuilder;
  icon: any;
  match: MatchBuilder;
  visible?: VisibilityRule;
  children?: DashboardNavChild[];
  page: DashboardPageFrameDefinition;
}

export interface DashboardResolvedRoute {
  section: DashboardSection;
  node: DashboardNavNode;
  child: DashboardNavChild | null;
  page: DashboardPageFrameDefinition;
  href: string;
}

export interface DashboardSection {
  id: DashboardSectionId;
  label: string;
}

const DASHBOARD_SECTIONS: DashboardSection[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'operations', label: 'Operations' },
  { id: 'monitoring', label: 'Monitoring' },
  { id: 'automation', label: 'Automation' },
  { id: 'content', label: 'Content' },
  { id: 'configuration', label: 'Configuration' }
];

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function serverPattern(serverId: string, path: string, exact = false): RegExp {
  const normalized = path.replace(/^\/+|\/+$/g, '');
  const base = `^/u/${escapeRegExp(serverId)}${normalized ? `/${normalized}` : ''}`;
  return new RegExp(exact ? `${base}$` : `${base}(?:/.*)?$`);
}

function requirePermission(key: keyof ServerPermissions): VisibilityRule {
  return (context) => context.permissions?.[key] === true;
}

const canSeeAnalytics: VisibilityRule = (context) =>
  context.permissions?.analytics === true || context.permissions?.analyticsEnabled === true;

const canSeeRosters: VisibilityRule = (context) => context.permissions?.rosters === true;

const canSeeRosterArchive: VisibilityRule = (context) =>
  Boolean(context.rosterPermissions?.canCreate || context.rosterPermissions?.canManage);

const canSeeRosterShowcase: VisibilityRule = (context) =>
  Boolean(context.rosterShowcaseEnabled && (context.rosterPermissions?.canCreate || context.rosterPermissions?.canManage));

const canSeeRosterVote: VisibilityRule = (context) =>
  Boolean(
    context.rosterVotingEnabled &&
      (context.rosterPermissions?.canView ||
        context.rosterPermissions?.canCreate ||
        context.rosterPermissions?.canManage)
  );

const canSeeOpsConsole: VisibilityRule = (context) =>
  Boolean(context.rosterPermissions?.canCreate || context.rosterPermissions?.canManage);

const canSeeOpsConsole: VisibilityRule = (context) =>
  Boolean(context.rosterPermissions?.canCreate || context.rosterPermissions?.canManage);

const canSeeTicketsConfig: VisibilityRule = (context) =>
  context.permissions?.ticketPermissions?.configure === true;

const canSeeWorkflows: VisibilityRule = (context) => context.permissions?.manage === true;

export const SERVER_NAV_NODES: DashboardNavNode[] = [
  {
    id: 'rosters',
    label: 'Rosters',
    section: 'operations',
    order: 10,
    href: (serverId) => `/u/${serverId}/roster/list`,
    icon: Users,
    match: (serverId) => [serverPattern(serverId, 'roster'), serverPattern(serverId, 'ops', true)],
    visible: canSeeRosters,
    page: {
      title: 'Rosters',
      subtitle: 'Coordinate signups, archives, and participation across your operations.',
      mode: 'detail',
      showHeader: true
    },
    children: [
      {
        id: 'rosters-list',
        label: 'List',
        href: (serverId) => `/u/${serverId}/roster/list`,
        match: (serverId) => [serverPattern(serverId, 'roster/list', true)],
        page: {
          title: 'Roster list',
          subtitle: 'Browse active rosters, templates, and participation status.',
          mode: 'detail'
        }
      },
      {
        id: 'rosters-calendar',
        label: 'Calendar',
        href: (serverId) => `/u/${serverId}/roster/calendar`,
        match: (serverId) => [serverPattern(serverId, 'roster/calendar')],
        page: {
          title: 'Roster calendar',
          subtitle: 'Review schedules and upcoming participation windows.',
          mode: 'detail'
        }
      },
      {
        id: 'rosters-vote',
        label: 'Vote',
        href: (serverId) => `/u/${serverId}/roster/vote`,
        match: (serverId) => [serverPattern(serverId, 'roster/vote')],
        visible: canSeeRosterVote,
        page: {
          title: 'Roster voting',
          subtitle: 'Manage roster voting participation and active selections.',
          mode: 'detail'
        }
      },
      {
        id: 'rosters-archive',
        label: 'Archive',
        href: (serverId) => `/u/${serverId}/roster/archive`,
        match: (serverId) => [serverPattern(serverId, 'roster/archive')],
        visible: canSeeRosterArchive,
        page: {
          title: 'Roster archive',
          subtitle: 'Browse archived rosters and historical participation.',
          mode: 'detail'
        }
      },
      {
        id: 'rosters-showcase',
        label: 'Showcase',
        href: (serverId) => `/u/${serverId}/roster/showcase`,
        match: (serverId) => [serverPattern(serverId, 'roster/showcase')],
        visible: canSeeRosterShowcase,
        page: {
          title: 'Roster showcase',
          subtitle: 'Control the public-facing roster showcase.',
          mode: 'detail'
        }
      },
      {
        id: 'rosters-overview',
        label: 'Overview',
        href: (serverId) => `/u/${serverId}/roster/overview`,
        match: (serverId) => [serverPattern(serverId, 'roster/overview')],
        visible: canSeeRosterArchive,
        page: {
          title: 'Roster overview',
          subtitle: 'Summary metrics, roster health, and participation trends.',
          mode: 'detail'
        }
      },
      {
        id: 'rosters-federation-accept',
        label: 'Accept invite',
        href: (_serverId) => '/u/federation/accept',
        match: (_serverId) => [/^\/u\/federation\/accept/],
        visible: () => false,
        page: {
          title: 'Accept federated operation invite',
          subtitle: 'Join a cross-guild operation using an invite token from the host.',
          mode: 'detail'
        }
      },
      {
        id: 'rosters-federation',
        label: 'Federation',
        href: (serverId) => `/u/${serverId}/roster/federation`,
        match: (serverId) => [serverPattern(serverId, 'roster/federation')],
        page: {
          title: 'Federated operations',
          subtitle: 'Host or join cross-guild operations and manage invites.',
          mode: 'detail'
        }
      },
      {
        id: 'rosters-ops',
        label: 'Ops Console',
        href: (serverId) => `/u/${serverId}/ops`,
        match: (serverId) => [serverPattern(serverId, 'ops', true)],
        visible: canSeeOpsConsole,
        page: {
          title: 'Ops Console',
          subtitle: 'Run roster runtime actions and VC quick controls from one place.',
          mode: 'workspace',
          showHeader: true
        }
      }
    ]
  },
  {
    id: 'tickets',
    label: 'Tickets',
    section: 'operations',
    order: 20,
    href: (serverId) => `/u/${serverId}/tickets`,
    icon: Ticket,
    match: (serverId) => [serverPattern(serverId, 'tickets')],
    visible: requirePermission('tickets'),
    page: {
      title: 'Tickets',
      subtitle: 'Stay on top of the live queue, handoffs, and stale conversations.',
      mode: 'list'
    },
    children: [
      {
        id: 'tickets-active',
        label: 'Active',
        href: (serverId) => `/u/${serverId}/tickets`,
        match: (serverId) => [serverPattern(serverId, 'tickets', true)]
      },
      {
        id: 'tickets-archived',
        label: 'Archived',
        href: (serverId) => `/u/${serverId}/tickets/archived`,
        match: (serverId) => [serverPattern(serverId, 'tickets/archived')]
      },
      {
        id: 'tickets-categories',
        label: 'Categories',
        href: (serverId) => `/u/${serverId}/tickets/categories`,
        match: (serverId) => [serverPattern(serverId, 'tickets/categories')],
        visible: canSeeTicketsConfig
      }
    ]
  },
  {
    id: 'polls',
    label: 'Polls',
    section: 'operations',
    order: 30,
    href: (serverId) => `/u/${serverId}/poll/list`,
    icon: Vote,
    match: (serverId) => [serverPattern(serverId, 'poll')],
    visible: requirePermission('polls'),
    page: {
      title: 'Polls',
      subtitle: 'Create polls, monitor participation, and review final outcomes.',
      mode: 'list'
    }
  },
  {
    id: 'activity',
    label: 'Lifecycle',
    section: 'monitoring',
    order: 60,
    href: (serverId) => `/u/${serverId}/lifecycle`,
    icon: Activity,
    match: (serverId) => [serverPattern(serverId, 'lifecycle'), serverPattern(serverId, 'activity')],
    visible: (context) => context.permissions?.lifecycle === true || context.permissions?.activity === true,
    page: {
      title: 'Lifecycle',
      subtitle: 'Track member stage, review status, and inactivity risk in one place.',
      mode: 'list'
    },
    children: [
      {
        id: 'lifecycle-members',
        label: 'Members',
        href: (serverId) => `/u/${serverId}/lifecycle`,
        match: (serverId) => [serverPattern(serverId, 'lifecycle', true), serverPattern(serverId, 'activity', true)]
      },
      {
        id: 'lifecycle-config',
        label: 'Config',
        href: (serverId) => `/u/${serverId}/lifecycle/core`,
        match: (serverId) => [
          serverPattern(serverId, 'lifecycle/core'),
          serverPattern(serverId, 'lifecycle/applications')
        ]
      }
    ]
  },
  {
    id: 'timeline',
    label: 'Timeline',
    section: 'monitoring',
    order: 70,
    href: (serverId) => `/u/${serverId}/timeline`,
    icon: TimerReset,
    match: (serverId) => [serverPattern(serverId, 'timeline')],
    visible: requirePermission('timelines'),
    page: {
      title: 'Timeline',
      subtitle: 'Inspect voice activity and timeline events over time.',
      mode: 'workspace'
    }
  },
  {
    id: 'compare',
    label: 'RSI Compare',
    section: 'monitoring',
    order: 80,
    href: (serverId) => `/u/${serverId}/compare/v2`,
    icon: GitCompare,
    match: (serverId) => [serverPattern(serverId, 'compare')],
    visible: requirePermission('rsiCompare'),
    page: {
      title: 'RSI Compare',
      subtitle: 'Audit org membership, roster uploads, and Discord role alignment.',
      mode: 'workspace',
      showHeader: false
    },
    children: [
      {
        id: 'compare-main',
        label: 'Compare',
        href: (serverId) => `/u/${serverId}/compare/v2`,
        match: (serverId) => [serverPattern(serverId, 'compare/v2')]
      },
      {
        id: 'compare-reports',
        label: 'Reports',
        href: (serverId) => `/u/${serverId}/compare/reports`,
        match: (serverId) => [serverPattern(serverId, 'compare/reports')]
      },
      {
        id: 'compare-config',
        label: 'Config',
        href: (serverId) => `/u/${serverId}/compare/config`,
        match: (serverId) => [serverPattern(serverId, 'compare/config')],
        visible: requirePermission('manage')
      }
    ]
  },
  {
    id: 'analytics',
    label: 'Analytics',
    section: 'monitoring',
    order: 90,
    href: (serverId) => `/u/${serverId}/analytics`,
    icon: BarChart3,
    match: (serverId) => [serverPattern(serverId, 'analytics')],
    visible: canSeeAnalytics,
    page: {
      title: 'Analytics',
      subtitle: 'Track growth, churn, engagement, and member behavior.',
      mode: 'workspace'
    },
    children: [
      {
        id: 'analytics-overview',
        label: 'Overview',
        href: (serverId) => `/u/${serverId}/analytics`,
        match: (serverId) => [serverPattern(serverId, 'analytics', true)]
      },
      {
        id: 'analytics-insights',
        label: 'Insights',
        href: (serverId) => `/u/${serverId}/analytics/insights`,
        match: (serverId) => [serverPattern(serverId, 'analytics/insights')]
      },
      {
        id: 'analytics-users',
        label: 'Users',
        href: (serverId) => `/u/${serverId}/analytics/users`,
        match: (serverId) => [serverPattern(serverId, 'analytics/users')]
      },
      {
        id: 'analytics-lifecycle',
        label: 'Lifecycle',
        href: (serverId) => `/u/${serverId}/analytics/lifecycle`,
        match: (serverId) => [serverPattern(serverId, 'analytics/lifecycle')]
      },
      {
        id: 'analytics-config',
        label: 'Config',
        href: (serverId) => `/u/${serverId}/analytics/config`,
        match: (serverId) => [serverPattern(serverId, 'analytics/config')],
        visible: requirePermission('manage')
      }
    ]
  },
  {
    id: 'workflows',
    label: 'Workflows',
    section: 'automation',
    order: 100,
    href: (serverId) => `/u/${serverId}/workflow`,
    icon: Waypoints,
    match: (serverId) => [serverPattern(serverId, 'workflow'), serverPattern(serverId, 'apikeys')],
    visible: canSeeWorkflows,
    page: {
      title: 'Workflows',
      subtitle: 'Automate server actions, variables, and reusable operational flows.',
      mode: 'workspace'
    },
    children: [
      {
        id: 'workflows-library',
        label: 'All Workflows',
        href: (serverId) => `/u/${serverId}/workflow`,
        match: (serverId) => [serverPattern(serverId, 'workflow', true)]
      },
      {
        id: 'workflows-variables',
        label: 'Variables',
        href: (serverId) => `/u/${serverId}/workflow/variables`,
        match: (serverId) => [serverPattern(serverId, 'workflow/variables')]
      },
      {
        id: 'workflows-examples',
        label: 'Examples',
        href: (serverId) => `/u/${serverId}/workflow/examples`,
        match: (serverId) => [serverPattern(serverId, 'workflow/examples')]
      },
      {
        id: 'workflows-docs',
        label: 'Docs',
        href: (serverId) => `/u/${serverId}/workflow/docs`,
        match: (serverId) => [serverPattern(serverId, 'workflow/docs')]
      },
      {
        id: 'workflows-apikeys',
        label: 'API Keys',
        href: (serverId) => `/u/${serverId}/apikeys`,
        match: (serverId) => [serverPattern(serverId, 'apikeys')]
      }
    ]
  },
  {
    id: 'ai',
    label: 'AI',
    section: 'automation',
    order: 110,
    href: (serverId) => `/u/${serverId}/ai`,
    icon: BrainCircuit,
    match: (serverId) => [serverPattern(serverId, 'ai')],
    visible: requirePermission('ai'),
    page: {
      title: 'AI',
      subtitle: 'Configure models, prompts, scenarios, and usage for this server.',
      mode: 'workspace'
    }
  },
  {
    id: 'knowledge-base',
    label: 'Knowledge Base',
    section: 'content',
    order: 120,
    href: (serverId) => `/u/${serverId}/kb`,
    icon: BookOpen,
    match: (serverId) => [serverPattern(serverId, 'kb')],
    visible: requirePermission('guildKb'),
    page: {
      title: 'Knowledge Base',
      subtitle: 'Manage searchable articles, drafts, and guild knowledge.',
      mode: 'list'
    }
  },
  {
    id: 'components',
    label: 'Components',
    section: 'content',
    order: 130,
    href: (serverId) => `/u/${serverId}/components/list`,
    icon: Boxes,
    match: (serverId) => [serverPattern(serverId, 'components')],
    visible: canSeeWorkflows,
    page: {
      title: 'Components',
      subtitle: 'Build reusable messages, buttons, and component flows.',
      mode: 'workspace'
    }
  },
  {
    id: 'server-settings',
    label: 'Server Settings',
    section: 'configuration',
    order: 150,
    href: (serverId) => `/u/${serverId}/edit`,
    icon: Settings,
    match: (serverId) => [serverPattern(serverId, 'edit')],
    visible: canSeeWorkflows,
    page: {
      title: 'Server Settings',
      subtitle: 'Configure feature flags, permissions, and server-specific behavior.',
      mode: 'workspace'
    }
  }
];

function isVisible(rule: VisibilityRule | undefined, context: DashboardNavContext): boolean {
  return rule ? rule(context) : true;
}

export function getDashboardSections(): DashboardSection[] {
  return DASHBOARD_SECTIONS;
}

export function getVisibleServerNavNodes(context: DashboardNavContext): DashboardNavNode[] {
  return SERVER_NAV_NODES
    .filter((node) => isVisible(node.visible, context))
    .map((node) => ({
      ...node,
      children: node.children?.filter((child) => isVisible(child.visible, context))
    }));
}

export function getServerPageFallbackPath(serverId: string): string {
  return `/u/${serverId}/nothing`;
}

export function getServerNavLabels(context: DashboardNavContext): string[] {
  return getVisibleServerNavNodes(context).map((node) => node.label);
}

export function resolveServerRoute(pathname: string, context: DashboardNavContext): DashboardResolvedRoute | null {
  const sectionMap = new Map(DASHBOARD_SECTIONS.map((section) => [section.id, section]));
  const visibleNodes = getVisibleServerNavNodes(context);

  for (const blueprint of SERVER_NAV_NODES) {
    if (!isVisible(blueprint.visible, context)) continue;

    const child =
      blueprint.children?.find((candidate) =>
        candidate.match(context.serverId).some((pattern) => pattern.test(pathname))
      ) ?? null;

    const nodeMatches = blueprint.match(context.serverId).some((pattern) => pattern.test(pathname));

    if (!child && !nodeMatches) continue;

    const visibleNode = visibleNodes.find((n) => n.id === blueprint.id);
    if (!visibleNode) continue;

    const section = sectionMap.get(blueprint.section);
    if (!section) continue;

    return {
      section,
      node: visibleNode,
      child,
      page: {
        ...blueprint.page,
        ...(child?.page ?? {})
      },
      href: child ? child.href(context.serverId) : visibleNode.href(context.serverId)
    };
  }

  return null;
}

export function groupServerNavNodes(nodes: DashboardNavNode[]): Array<{ section: DashboardSection; items: DashboardNavNode[] }> {
  return DASHBOARD_SECTIONS.map((section) => ({
    section,
    items: nodes
      .filter((node) => node.section === section.id)
      .sort((a, b) => a.order - b.order)
  })).filter((entry) => entry.items.length > 0);
}

export function getDefaultOverviewLayoutId(serverId: string): string {
  return `server:${serverId}`;
}

export function hasAnyVisibleServerNav(context: DashboardNavContext): boolean {
  return getVisibleServerNavNodes(context).length > 0;
}
