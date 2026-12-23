import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { hasManagePermission } from '$lib/server/comparePermissions';

export const PUT: RequestHandler = async ({ request, params, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const serverId = params.serverId?.trim();
		if (!serverId) {
			return json({ error: 'Missing server id' }, { status: 400 });
		}

		if (!(await hasManagePermission(fetch, session, serverId, cookies))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}

		const body = await request.json().catch(() => null);
		if (typeof body?.enabled !== 'boolean') {
			return json({ error: 'enabled must be boolean' }, { status: 400 });
		}

		const response = await apiFetch(
			fetch,
			`/guilds/${encodeURIComponent(serverId)}/ccus/visibility?user=${encodeURIComponent(session.user.id)}`,
			session,
			{
				baseUrl: env.API_BASE_URL_V2 || `${env.API_BASE_URL || 'http://localhost:8080'}/api/v2`,
				method: 'PUT',
				body: JSON.stringify({ enabled: body.enabled }),
				extraHeaders: { 'Content-Type': 'application/json' }
			},
			cookies
		);

		if (!response.ok) {
			const text = await response.text().catch(() => 'Could not update server listing visibility');
			return json(
				{ error: text || 'Could not update server listing visibility' },
				{ status: response.status }
			);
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
