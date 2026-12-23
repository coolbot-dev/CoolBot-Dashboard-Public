import { env } from '$env/dynamic/private';
import type { LayoutServerLoad } from "./$types"
import { authDebug } from '$lib/server/authDebug';
import { getSiteConfig } from '$lib/config/siteConfig';

async function getSessionWithTimeout(
	event: Parameters<LayoutServerLoad>[0],
	timeoutMs: number
) {
	const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
	return Promise.race([event.locals.getSession().catch(() => null), timeout]);
}

export const load: LayoutServerLoad = async (event) => {
	const recordTiming = (event.locals as any).recordTiming as
		| ((name: string, dur: number, desc?: string) => void)
		| undefined;

	const pathname = event.url.pathname;
	const isHomepage = pathname === '/';
	const site = getSiteConfig();

	const sessionStart = Date.now();
	// Don't let a slow/hung Auth+Mongo session block the whole app in dev.
	const session = await getSessionWithTimeout(event, isHomepage ? 800 : 3000);
	recordTiming?.(
		isHomepage ? 'root_session_home' : 'root_session',
		Date.now() - sessionStart,
		isHomepage ? 'root_session_lookup_homepage' : 'root_session_lookup'
	);

	const cookieHeader = event.request.headers.get('cookie') ?? '';
	const hasSessionCookie = /authjs\.session-token|__Secure-authjs\.session-token/.test(cookieHeader);
	authDebug.sessionRoot(event.url.pathname, !!session?.user?.id, session?.user?.id, hasSessionCookie);

	return {
		site,
		session,
		apiBaseUrl: env.API_BASE_URL || 'http://localhost:8080'
	};
};
