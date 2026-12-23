import { describe, it, expect } from 'vitest';
import { get } from 'svelte/store';
import { moderationStore } from './moderationStore';

describe('moderationStore', () => {
  it('removeCase drops case and evidence bucket', () => {
    moderationStore.resetGuild('g1', {
      cases: [{ snowflakeID: 'c1', guildId: 'g1', caseNumber: 1, status: 'open', priority: 'normal', type: 'other' }],
      evidenceByCase: { c1: [{ snowflakeID: 'e1', caseId: 'c1' }] }
    });
    moderationStore.removeCase('g1', 'c1');
    const st = get(moderationStore)['g1'];
    expect(st.cases.find((c) => c.snowflakeID === 'c1')).toBeUndefined();
    expect(st.evidenceByCase['c1']).toBeUndefined();
  });
});
