import { describe, expect, it } from 'vitest';
import { emptyVoicePolicy, inheritVoicePolicy } from './voiceCoordination';
describe('voice policy inheritance', () => {
  it('remaps cloned group references, preserves automation, and does not mutate template', () => {
    const policy={...emptyVoicePolicy(true),enabled:true,sourceId:'command',destinationIds:['squad'],callerRoleIds:['role'],teams:[{name:'Support',callerRoleIds:['role'],destinationIds:['squad'],priority:1}]};
    const clone=inheritVoicePolicy(policy,[{id:'squad',order:1},{id:'command',order:0}],[{id:'new-command'},{id:'new-squad'}])!;
    expect(clone.sourceId).toBe('new-command');expect(clone.destinationIds).toEqual(['new-squad']);expect(clone.autoStart).toBe(true);expect(clone.followGroups).toBe(true);expect(clone.teams[0].destinationIds).toEqual(['new-squad']);
    clone.teams[0].callerRoleIds.push('other');expect(policy.teams[0].callerRoleIds).toEqual(['role']);expect(policy.sourceId).toBe('command');
  });
  it('leaves unconfigured templates unconfigured',()=>expect(inheritVoicePolicy(null,[],[])).toBeNull());
  it('standalone defaults never require a roster',()=>{const p=emptyVoicePolicy();expect(p.includeLeaders).toBe(false);expect(p.autoStart).toBe(false);expect(p.followGroups).toBe(false);});
});
