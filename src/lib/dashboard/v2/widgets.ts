import type { DashboardNavContext } from './nav';
import { getVisibleServerNavNodes } from './nav';
import type { DashboardWidgetId, DashboardWidgetLayoutItem, DashboardWidgetSize } from './layoutStore';

export interface DashboardWidgetDefinition {
  id: DashboardWidgetId;
  title: string;
  description: string;
  defaultSize: DashboardWidgetSize;
  defaultPinned?: boolean;
  available: (context: DashboardNavContext) => boolean;
}

export interface DashboardQuickAction {
  id: string;
  label: string;
  href: string;
}

export const DASHBOARD_WIDGET_DEFINITIONS: DashboardWidgetDefinition[] = [
  {
    id: 'health',
    title: 'System Health',
    description: 'Realtime connection, API reachability, and active capability summary.',
    defaultSize: 'standard',
    defaultPinned: true,
    available: () => true
  },
  {
    id: 'quick-actions',
    title: 'Quick Actions',
    description: 'Jump straight into the highest-value parts of this server.',
    defaultSize: 'wide',
    defaultPinned: true,
    available: () => true
  },
  {
    id: 'activity',
    title: 'Lifecycle Watch',
    description: 'See review backlog, active members, and inactivity risk at a glance.',
    defaultSize: 'standard',
    available: (context) =>
      context.permissions?.lifecycle === true || context.permissions?.activity === true
  },
  {
    id: 'rosters',
    title: 'Roster Status',
    description: 'Track linked, draft, and template roster volume without leaving home.',
    defaultSize: 'standard',
    available: (context) => context.permissions?.rosters === true
  },
  {
    id: 'tickets',
    title: 'Ticket Queue',
    description: 'Watch active load, unassigned work, and stale conversations.',
    defaultSize: 'standard',
    available: (context) => context.permissions?.tickets === true
  },
  {
    id: 'analytics',
    title: 'Analytics Snapshot',
    description: 'Recent engagement, active members, and churn from analytics.',
    defaultSize: 'wide',
    available: (context) =>
      context.permissions?.analytics === true || context.permissions?.analyticsEnabled === true
  },
  {
    id: 'compare',
    title: 'Compare Status',
    description: 'Check RSI sync freshness and compare configuration health.',
    defaultSize: 'standard',
    available: (context) => context.permissions?.rsiCompare === true
  },
  {
    id: 'automation',
    title: 'Automation',
    description: 'Stay on top of workflow coverage and AI configuration.',
    defaultSize: 'wide',
    available: (context) =>
      context.permissions?.manage === true || context.permissions?.ai === true
  }
];

export function getWidgetDefinition(widgetId: DashboardWidgetId): DashboardWidgetDefinition | undefined {
  return DASHBOARD_WIDGET_DEFINITIONS.find((definition) => definition.id === widgetId);
}

export function getDefaultWidgetLayout(context: DashboardNavContext): DashboardWidgetLayoutItem[] {
  return DASHBOARD_WIDGET_DEFINITIONS
    .filter((definition) => definition.available(context))
    .map((definition, index) => ({
      widgetId: definition.id,
      order: index,
      hidden: false,
      collapsed: false,
      pinned: definition.defaultPinned === true,
      size: definition.defaultSize
    }));
}

export function mergeWidgetLayout(
  context: DashboardNavContext,
  savedItems: DashboardWidgetLayoutItem[] | undefined | null
): DashboardWidgetLayoutItem[] {
  const defaults = getDefaultWidgetLayout(context);
  if (!savedItems || savedItems.length === 0) return defaults;

  const availableIds = new Set(defaults.map((item) => item.widgetId));
  const defaultMap = new Map(defaults.map((item) => [item.widgetId, item]));

  const merged = savedItems
    .filter((item) => availableIds.has(item.widgetId))
    .map((item) => ({
      ...defaultMap.get(item.widgetId)!,
      ...item
    }));

  const seen = new Set(merged.map((item) => item.widgetId));
  for (const item of defaults) {
    if (!seen.has(item.widgetId)) {
      merged.push(item);
    }
  }

  return merged
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.order - b.order;
    })
    .map((item, index) => ({ ...item, order: index }));
}

export function getQuickActions(context: DashboardNavContext): DashboardQuickAction[] {
  return getVisibleServerNavNodes(context)
    .slice(0, 6)
    .map((node) => ({
      id: node.id,
      label: node.label,
      href: node.href(context.serverId)
    }));
}
