export const administrationPages = [
  { section: 'tags', title: 'Tags', description: 'Create reusable answers and manage their ownership.' },
  { section: 'reaction-roles', title: 'Reaction roles', description: 'Connect message reactions to roles members can assign themselves.' },
  { section: 'nicknames', title: 'Persistent nicknames', description: 'Enforce a consistent server nickname for selected members.' },
  { section: 'timeline', title: 'Timeline exclusions', description: 'Choose voice channels that should not be tracked in new timelines.' },
  { section: 'reports', title: 'Scheduled analytics reports', description: 'Post a regular analytics summary to a server channel.' },
  { section: 'sync', title: 'Channel sync', description: 'Publish channels or follow authorized sources in another guild.' },
  { section: 'grants', title: 'Feature grants', description: 'Register feature authorization tokens and inspect their remaining uses.' },
  { section: 'history', title: 'Configuration history', description: 'Review and restore revisions saved through the administration API.' },
  { section: 'backup', title: 'Configuration backup', description: 'Download a settings snapshot without credentials or live counters.' },
  { section: 'export', title: 'Full guild export', description: 'Create an encrypted guild-data archive. Available to the Discord guild owner.' }
] as const;

export type AdministrationSection = typeof administrationPages[number]['section'];
export const administrationSections = new Set<string>(administrationPages.map(page => page.section));
export const adminApiSections = new Set([...administrationSections, 'general', 'features']);
export type AdministrationChannel = { id: string; name: string; type: string };
export type AdministrationPayload = {
  settings: Record<string, any>;
  revision: string;
  warnings?: string[];
  channels?: AdministrationChannel[];
  roles?: { id: string; name: string }[];
};

export async function fetchAdministration(serverId: string, section: string, method = 'GET', body?: unknown): Promise<AdministrationPayload> {
  const response = await fetch(`/api/guild-admin/${serverId}/${section}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success === false) {
    throw new Error(payload?.error?.message ?? (typeof payload?.error === 'string' ? payload.error : 'The operation did not complete. Your draft has been kept.'));
  }
  if (!payload) throw new Error('The server returned an unreadable response. Reload to check the current state.');
  return payload.data ?? payload;
}
