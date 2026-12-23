import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

const API_BASE_URL_V2 = env.API_BASE_URL_V2 || `${env.API_BASE_URL || 'http://localhost:8080'}/api/v2`;

function normalizeScope(scope: string | null): 'public' | 'servers' | 'mine' {
	if (scope === 'servers' || scope === 'mine') return scope;
	return 'public';
}

export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		const scope = normalizeScope(url.searchParams.get('scope'));
		const includeOfficial = url.searchParams.get('includeOfficial') === '1';
		const serverIds = url.searchParams.getAll('serverId').filter(Boolean);
		const needsAuth = scope === 'servers' || scope === 'mine';

		if (needsAuth && !session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const params = new URLSearchParams({
			scope,
			includeOfficial: includeOfficial ? '1' : '0'
		});
		for (const serverId of serverIds) params.append('serverId', serverId);
		if (session?.user?.id) params.set('user', session.user.id);

		const response = session?.user?.id
			? await apiFetch(fetch, `/users/ccus/community?${params.toString()}`, session, { baseUrl: API_BASE_URL_V2 }, cookies)
			: await fetch(`${API_BASE_URL_V2}/users/ccus/community?${params.toString()}`);

		if (!response.ok) {
			const text = await response.text().catch(() => 'Failed to load community listings');
			return json({ error: text || 'Failed to load community listings' }, { status: response.status });
		}

		const data = await ApiResponseHandler.handleResponse(response);
		return json((data as any)?.data ?? data);
	} catch (error) {
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
