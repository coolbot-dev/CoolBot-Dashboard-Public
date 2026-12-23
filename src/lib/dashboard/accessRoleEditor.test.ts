import { describe, expect, it } from 'vitest';
import {
  ACCESS_ROLE_SCHEMA,
  applyRolePermissionDraft,
  buildAccessFeatureGroups,
  getAccessRoleDescriptors,
  getRolePermissionCountForRole,
  sanitizeRoleIds,
  snapshotAccessRoleDraft,
  toggleRolePermission
} from './accessRoleEditor';

describe('accessRoleEditor helpers', () => {
  it('sanitizes role ids and removes placeholders and duplicates', () => {
    expect(sanitizeRoleIds(['1', 'DEFAULT_VALUE', '1', '', '2', 'unknown'])).toEqual(['1', '2']);
  });

  it('derives only enabled, schema-backed, metadata-visible access descriptors', () => {
    const config = {
      features: [
        {
          type: 'ROSTER',
          enabled: true,
          options: [
            { name: 'view_role', values: ['111'] },
            { name: 'create_role', values: ['222'] },
            { name: 'manage_role', values: ['333'] },
            { name: 'leaderboard_role', values: ['444'] }
          ]
        },
        {
          type: 'ANALYTICS',
          enabled: true,
          options: [{ name: 'view_role', values: ['555'] }]
        },
        {
          type: 'VOICETIMELINE',
          enabled: true,
          options: [{ name: 'role', values: ['777'] }]
        },
        {
          type: 'VOTEROLE',
          enabled: true,
          options: [{ name: 'role', values: ['888'] }]
        },
        {
          type: 'TICKETS',
          enabled: true,
          options: [{ name: 'manager_role', values: ['999'] }]
        }
      ]
    };

    const metadata = {
      ROSTER: { name: 'Roster' },
      ANALYTICS: { name: 'Analytics', status: 'DISABLED' },
      VOICETIMELINE: { name: 'VC Timelines' },
      TICKETS: { name: 'Tickets' }
    };

    const descriptors = getAccessRoleDescriptors(config, metadata);
    expect(descriptors.map((descriptor) => descriptor.key)).toEqual([
      'ROSTER:VIEW_ROLE',
      'ROSTER:CREATE_ROLE',
      'ROSTER:MANAGE_ROLE',
      'VOICETIMELINE:ROLE',
      'TICKETS:MANAGER_ROLE'
    ]);
    expect(descriptors.find((descriptor) => descriptor.key === 'VOICETIMELINE:ROLE')?.actionLabel).toBe('View');
    expect(descriptors.find((descriptor) => descriptor.key === 'TICKETS:MANAGER_ROLE')?.actionLabel).toBe('Global manage');
    expect(ACCESS_ROLE_SCHEMA.VOTEROLE).toBeUndefined();
  });

  it('toggles draft permissions and applies them without touching unrelated options', () => {
    const config = {
      features: [
        {
          type: 'ROSTER',
          enabled: true,
          options: [
            { name: 'view_role', values: ['alpha'] },
            { name: 'create_role', values: ['DEFAULT_VALUE'] },
            { name: 'manage_role', values: ['bravo'] },
            { name: 'default_channel', values: ['chan-1'] }
          ]
        }
      ]
    };

    let draft = snapshotAccessRoleDraft(config, { ROSTER: { name: 'Roster' } });
    draft = toggleRolePermission(draft, 'ROSTER:CREATE_ROLE', 'charlie', true);
    draft = toggleRolePermission(draft, 'ROSTER:VIEW_ROLE', 'alpha', false);

    const nextConfig = applyRolePermissionDraft(config, draft);
    const rosterOptions = nextConfig.features[0].options;

    expect(rosterOptions[0].values).toEqual([]);
    expect(rosterOptions[1].values).toEqual(['charlie']);
    expect(rosterOptions[2].values).toEqual(['bravo']);
    expect(rosterOptions[3].values).toEqual(['chan-1']);
  });

  it('builds feature groups and role counts from the draft', () => {
    const config = {
      features: [
        {
          type: 'GUILD_KB',
          enabled: true,
          options: [
            { name: 'view_role', values: ['reader', 'editor'] },
            { name: 'edit_role', values: ['editor'] }
          ]
        }
      ]
    };

    const descriptors = getAccessRoleDescriptors(config, {
      GUILD_KB: { name: 'Guild KB', description: 'Knowledge base' }
    });
    const draft = snapshotAccessRoleDraft(config, {
      GUILD_KB: { name: 'Guild KB', description: 'Knowledge base' }
    });
    const groups = buildAccessFeatureGroups(descriptors, draft, 'editor');

    expect(groups).toHaveLength(1);
    expect(groups[0].actions.map((action) => `${action.actionLabel}:${action.checked}`)).toEqual([
      'View:true',
      'Edit:true'
    ]);
    expect(getRolePermissionCountForRole(draft, 'editor')).toBe(2);
    expect(getRolePermissionCountForRole(draft, 'reader')).toBe(1);
  });
});
