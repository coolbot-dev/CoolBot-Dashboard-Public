import { redirect } from "@sveltejs/kit"
import { env } from "$env/dynamic/private"
import { checkIsOwnerSession } from "$lib/server/owner"

const OWNER_NAV_ITEMS = [
  { label: 'Dashboard', href: 'u/owner/dashboard' },
  { label: 'Metrics', href: 'u/owner/metrics', hasSubItems: true },
  { label: 'Logs', href: 'u/owner/logs', hasSubItems: true },
  { label: 'Global AI Prompts', href: 'u/owner/ai-prompts' },
  { label: 'Bot Config', href: 'u/owner/bot-config' },
  { label: 'Guild data', href: 'u/owner/guild-data' },
  { label: 'Scheduled tasks', href: 'u/owner/tasks' },
  { label: 'Feedback', href: 'u/owner/feedback' },
  { label: 'Trace analyzer', href: 'u/owner/feedback-traces' },
  { label: 'Knowledge Base', href: 'u/owner/kb' },
  { label: 'Live log', href: 'u/owner/live-log' }
] as const;

export const load = async (event) => {
  const startedAt = Date.now();
  const recordTiming = (event.locals as any).recordTiming as
    | ((name: string, dur: number, desc?: string) => void)
    | undefined;

  const parentStart = Date.now();
  const parentData = await event.parent()
  recordTiming?.('dash_u_parent', Date.now() - parentStart, 'dashboard_u_parent_load');

  const sessionStart = Date.now();
  const session = parentData?.session ?? await event.locals.getSession()
  recordTiming?.('dash_u_session', Date.now() - sessionStart, 'dashboard_u_session_lookup');

  if (!session) {
    const callbackUrl = event.url.pathname + event.url.search;
    redirect(307, `/auth/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }

  const servers = parentData?.servers || []

  let isOwner = false;
  try {
    const ownerCheckStart = Date.now();
    isOwner = await checkIsOwnerSession(event.fetch, session);
    recordTiming?.('dash_owner_check', Date.now() - ownerCheckStart, 'owner_verification');
  } catch (err) {
    console.debug('Owner check failed (expected for non-owners):', err);
  }

  const ownerNavItems = isOwner ? [...OWNER_NAV_ITEMS] : null;

  const total = Date.now() - startedAt;
  recordTiming?.('dash_u_layout_load', total, 'dashboard_u_layout_load');

  return {
    session,
    servers,
    isOwner,
    ownerNavItems,
    git: {
      ref: env.VERCEL_GIT_COMMIT_REF ?? null,
      sha: env.VERCEL_GIT_COMMIT_SHA ?? null
    }
  }
}
