export interface VoiceTeam { name: string; callerRoleIds: string[]; destinationIds: string[]; priority: number }
export interface VoicePolicy {
  enabled: boolean; sourceId: string; destinationIds: string[]; callerRoleIds: string[];
  includeLeaders: boolean; autoStart: boolean; followGroups: boolean; talkback: boolean; teams: VoiceTeam[];
  globalCallerRoleIds: string[]; talkbackRoleIds: string[];
}
export interface VoiceSession { id?: string; generation?: string; state: 'STOPPED' | 'FAILED' | 'CONNECTING' | 'LIVE' | 'DEGRADED'; error?: string; speaker?: string; policy?: VoicePolicy; endpoints: { channelId: string; source: boolean; state: string; error: string }[] }
export interface VoiceConfig { id: string; name: string; revision: number; policy: VoicePolicy; session: VoiceSession; managedRoutes?: string[]; pendingChanges?: boolean }
export interface VoiceReview { expectedRevision:number;expectedGeneration:string;previewHash:string;added:string[];removed:string[];accessChanged:boolean;preflight:{ready:boolean} }
export interface VoiceOption { id: string; name: string }
export interface VoiceData { items: VoiceConfig[]; rosters?:{id:string;name:string;session:VoiceSession}[]; channels: VoiceOption[]; roles: VoiceOption[]; canConfigure?: boolean; capacity: { installed: number; available: number; enabled: boolean; ready: boolean } }
export const emptyVoicePolicy = (roster = false): VoicePolicy => ({ enabled: !roster, sourceId: '', destinationIds: [], callerRoleIds: [], includeLeaders: roster, autoStart: roster, followGroups: roster, talkback: false, teams: [], globalCallerRoleIds:[],talkbackRoleIds:[] });

/** Remap definition references when the roster editor clones group IDs. No runtime state is copied. */
export function inheritVoicePolicy(policy: VoicePolicy | null | undefined, before: { id: string; order?: number }[], after: { id: string }[]): VoicePolicy | null {
  if (!policy) return null;
  const map = new Map([...before].sort((a,b) => (a.order ?? 0)-(b.order ?? 0)).map((g,i) => [g.id,after[i]?.id]));
  const remap = (id: string) => map.get(id) ?? id;
  return { ...policy, sourceId: remap(policy.sourceId), destinationIds: policy.destinationIds.map(remap), callerRoleIds: [...policy.callerRoleIds],globalCallerRoleIds:[...(policy.globalCallerRoleIds??[])],talkbackRoleIds:[...(policy.talkbackRoleIds??[])], teams: policy.teams.map(t => ({ ...t, callerRoleIds: [...t.callerRoleIds], destinationIds: t.destinationIds.map(remap) })) };
}
