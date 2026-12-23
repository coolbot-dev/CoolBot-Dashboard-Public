import { describe, expect, it } from 'vitest';
import { getLifecycleReadiness } from './lifecycleReadiness';

const minimalGoodCore = {
  enabled: true,
  cutoff: 14,
  inactiveRoleId: '123',
  logChannelId: '456'
};

const minimalGoodConfig = {
  lifecycleManagedRoleIds: ['r1'],
  stageDefinitions: [
    { id: 'new', label: 'New', allowedNextStageIds: ['member'] },
    { id: 'member', label: 'Member', allowedNextStageIds: [] }
  ]
};

describe('getLifecycleReadiness', () => {
  it('returns ready for a fully configured enabled guild without applications', () => {
    const r = getLifecycleReadiness({
      coreConfig: minimalGoodCore,
      config: minimalGoodConfig,
      applicationTicketsEnabled: false
    });
    expect(r.status).toBe('ready');
    expect(r.requiredMissing).toHaveLength(0);
    expect(r.stepComplete.inactivity).toBe(true);
    expect(r.stepComplete.roles_log).toBe(true);
    expect(r.stepComplete.stages).toBe(true);
  });

  it('flags needs_attention when lifecycle disabled', () => {
    const r = getLifecycleReadiness({
      coreConfig: { ...minimalGoodCore, enabled: false },
      config: minimalGoodConfig,
      applicationTicketsEnabled: false
    });
    expect(r.status).toBe('needs_attention');
    expect(r.warnings.some((w) => w.includes('turned off'))).toBe(true);
    expect(r.stepComplete.enable).toBe(false);
  });

  it('requires cutoff, inactive role, log, pool, and transitions', () => {
    const r = getLifecycleReadiness({
      coreConfig: { enabled: true, cutoff: '', inactiveRoleId: '', logChannelId: '' },
      config: { lifecycleManagedRoleIds: [], stageDefinitions: [] },
      applicationTicketsEnabled: false
    });
    expect(r.status).toBe('needs_attention');
    expect(r.requiredMissing.map((m) => m.id)).toEqual(
      expect.arrayContaining(['inactivity_cutoff', 'inactive_role', 'log_channel', 'managed_pool', 'stages'])
    );
  });

  it('requires application tracks when applications are enabled', () => {
    const r = getLifecycleReadiness({
      coreConfig: minimalGoodCore,
      config: { ...minimalGoodConfig, applicationCategoryIds: [] },
      applicationTicketsEnabled: true,
      applicationTicketSetup: { needsAttention: false, issues: [] }
    });
    expect(r.status).toBe('needs_attention');
    expect(r.optionalGaps.some((g) => g.id === 'applications_tracks')).toBe(true);
  });

  it('flags setup issues when applications enabled and needsAttention', () => {
    const r = getLifecycleReadiness({
      coreConfig: minimalGoodCore,
      config: { ...minimalGoodConfig, applicationCategoryIds: ['cat1'] },
      applicationTicketsEnabled: true,
      applicationTicketSetup: { needsAttention: true, issues: ['fix me'] }
    });
    expect(r.status).toBe('needs_attention');
    expect(r.optionalGaps.some((g) => g.id === 'applications_setup')).toBe(true);
  });
});
