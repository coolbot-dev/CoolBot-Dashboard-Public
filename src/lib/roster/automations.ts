export type RosterEvent = 'starts_in' | 'start_time' | 'started' | 'published' | 'archived' | 'signup_added' | 'signup_removed';
export type RosterAction = { kind: 'post_roster' | 'notify_organizer' | 'send_channel'; channelId: string; message: string };
export type RosterRule = {
  scope: 'roster' | 'template' | 'guild'; rosterId: string; event: RosterEvent;
  minutesBefore: number; belowSignups: number | null; actions: RosterAction[];
};
export type RosterAutomation = { id: string; name: string; active: boolean; simple: boolean; rule: RosterRule; lastRun: { at: number; status: string } | null };
export type AutomationRoster = { id: string; name: string; template: boolean; draft: boolean; parentTemplateId?: string };
export type RosterAutomationData = { items: RosterAutomation[]; rosters: AutomationRoster[]; channels: { id: string; name: string }[]; canManageGlobal: boolean };

export const rosterEvents: { value: RosterEvent; label: string }[] = [
  { value: 'starts_in', label: 'Starts in…' }, { value: 'start_time', label: 'Scheduled start time arrives' },
  { value: 'started', label: 'Is started by an organizer' }, { value: 'published', label: 'Is published' },
  { value: 'signup_added', label: 'Someone signs up (confirmed)' }, { value: 'signup_removed', label: 'Someone withdraws (confirmed)' },
  { value: 'archived', label: 'Is archived' }
];
export const defaultRosterMessage = '{{ vars.event_roster.name }} starts soon. {{ vars.event_roster.signup_count }} signed up.\n{{ vars.event_roster.url }}';
export function newRosterRule(roster?: AutomationRoster, global = false): RosterRule {
  return { scope: roster?.template ? 'template' : roster ? 'roster' : global ? 'guild' : 'roster', rosterId: roster?.id ?? '', event: 'starts_in', minutesBefore: 30, belowSignups: null, actions: [{ kind: 'post_roster', channelId: '', message: defaultRosterMessage }] };
}
export function describeRosterRule(rule: RosterRule): string {
  const event = rule.event === 'starts_in' ? `Starts in ${rule.minutesBefore} min` : rosterEvents.find(e => e.value === rule.event)?.label ?? rule.event;
  return event + (rule.belowSignups ? ` · Fewer than ${rule.belowSignups} signed up` : '');
}
export function rosterScopeLabel(rule: RosterRule, rosters: AutomationRoster[]): string {
  if (rule.scope === 'guild' || !rule.scope) return 'Any roster in this server';
  const roster = rosters.find(r => r.id === rule.rosterId);
  return `${rule.scope === 'template' ? 'From template: ' : ''}${roster?.name ?? 'Unavailable roster'}`;
}
