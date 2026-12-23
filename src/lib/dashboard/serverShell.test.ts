import { describe, expect, it } from 'vitest';

import {
  getDefaultServerDashboardPath,
  getVisibleServerDashboardChildren,
  getVisibleServerDashboardNavNodes,
  rebaseServerDashboardPath,
  resolveServerDashboardRoute,
  type ServerDashboardContext
} from './serverShell';
import { getDefaultServerPage } from '$lib/serverNavDefaults';

const fullAccessContext: ServerDashboardContext = {
  serverId: 'alpha',
  permissions: {
    activity: true,
    lifecycle: true,
    timelines: true,
    rsiCompare: true,
    rosters: true,
    polls: true,
    analytics: true,
    analyticsEnabled: true,
    economy: true,
    ai: true,
    guildKb: true,
    tickets: true,
    manage: true,
    ticketPermissions: {
      configure: true
    }
  },
  rosterPermissions: {
    canCreate: true,
    canManage: true,
    canView: true
  },
  pollPermissions: {
    canCreate: true,
    canManage: true,
    canView: true
  },
  rosterShowcaseEnabled: true,
  rosterVotingEnabled: true
};

describe('serverShell base-path utilities', () => {
  it('keeps roster workflows nested under their operation without adding sidebar navigation', () => {
    const route = resolveServerDashboardRoute('/u/alpha/roster/patrol/workflow', fullAccessContext);
    expect(route?.node.id).toBe('rosters');
    expect(route?.page.title).toBe('Roster Workflows');
    const rosterNode = getVisibleServerDashboardNavNodes(fullAccessContext).find(node => node.id === 'rosters')!;
    const children = getVisibleServerDashboardChildren(rosterNode, fullAccessContext);
    expect(children.some(child => child.href('alpha').endsWith('/automations'))).toBe(false);
  });
  it('rebases desktop paths onto a mobile base path', () => {
    expect(rebaseServerDashboardPath('/u/alpha/compare/v2', { basePath: '/m' })).toBe(
      '/m/alpha/compare/v2'
    );
    expect(rebaseServerDashboardPath('/u/alpha', { basePath: '/m' })).toBe('/m/alpha');
    expect(rebaseServerDashboardPath('https://example.com', { basePath: '/m' })).toBe(
      'https://example.com'
    );
  });

  it('returns visible nav nodes and children with rebased hrefs', () => {
    const nodes = getVisibleServerDashboardNavNodes(fullAccessContext, { basePath: '/m' });
    const compareNode = nodes.find((node) => node.id === 'compare');

    expect(nodes.find((node) => node.id === 'home')).toBeUndefined();
    expect(compareNode?.href('alpha')).toBe('/m/alpha/compare/v2');

    const compareChildren = getVisibleServerDashboardChildren(compareNode!, fullAccessContext, {
      basePath: '/m'
    });

    expect(compareChildren.find((child) => child.id === 'compare-main')?.href('alpha')).toBe(
      '/m/alpha/compare/v2'
    );
    expect(compareChildren.find((child) => child.id === 'compare-config')?.href('alpha')).toBe(
      '/m/alpha/compare/config'
    );
    expect(compareChildren.find((child) => child.id === 'compare-extension')?.href('alpha')).toBe(
      'https://chromewebstore.google.com/detail/coolbot-rsi-scraper/emjkmeknelneooaicpnmajjjmdlkpbbf'
    );
  });

  it('resolves the same route metadata on a mobile base path', () => {
    const route = resolveServerDashboardRoute('/m/alpha/compare/config', fullAccessContext, {
      basePath: '/m'
    });

    expect(route).not.toBeNull();
    expect(route?.section.id).toBe('monitoring');
    expect(route?.node.id).toBe('compare');
    expect(route?.child?.id).toBe('compare-config');
    expect(route?.page.title).toBe('RSI Compare Config');
    expect(route?.breadcrumbPageLabel).toBe('Config');
  });

  it('computes default routes using the configured base path', () => {
    expect(getDefaultServerDashboardPath(fullAccessContext, { basePath: '/m' })).toBe(
      '/m/alpha/audit'
    );
    expect(getDefaultServerPage('alpha', fullAccessContext.permissions, '/m')).toBe(
      '/m/alpha/audit'
    );
  });

  it('falls back to the base-path-specific nothing route when no access is available', () => {
    const noAccessContext: ServerDashboardContext = {
      serverId: 'locked',
      permissions: null
    };

    expect(getDefaultServerDashboardPath(noAccessContext, { basePath: '/m' })).toBe(
      '/m/locked/nothing'
    );
    expect(getDefaultServerPage('locked', null, '/m')).toBe('/m/locked/nothing');
  });
});
