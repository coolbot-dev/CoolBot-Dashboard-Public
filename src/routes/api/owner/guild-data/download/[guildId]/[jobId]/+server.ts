import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { checkIsOwnerSession } from '$lib/server/owner';

export const GET: RequestHandler = async ({ params, locals, cookies, fetch }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		return new Response('Unauthorized', { status: 401 });
	}
	if (!(await checkIsOwnerSession(fetch, session))) {
		return new Response('Forbidden', { status: 403 });
	}

	const response = await apiFetch(
		fetch,
		`/owner/guilds/${encodeURIComponent(params.guildId)}/full-export/${encodeURIComponent(params.jobId)}/download`,
		session,
		{ method: 'GET' },
		cookies
	);

	if (!response.ok) {
		const text = await response.text();
		return new Response(text, { status: response.status });
	}

	const raw = response.headers.get('content-type')?.startsWith('application/zip');
	return new Response(response.body, {
		status: 200,
		headers: {
			'Cache-Control': 'no-store',
			'Content-Type': raw ? 'application/zip' : 'application/octet-stream',
			'Content-Disposition': `attachment; filename="guild-${params.guildId}${raw ? '-raw.zip' : '.coolbot-guild'}"`
		}
	});
};
