import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

export const GET: RequestHandler = async ({ params, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const response = await apiFetch(
			fetch,
			`/guilds/${params.guildId}/branding`,
			session,
			{ method: 'GET', useV2: true },
			cookies
		);
		const payload = await response.json().catch(() => ({}));
		return json(payload, { status: response.status });
	} catch (error) {
		console.error('Error in server-branding GET proxy:', error);
		return json({ error: 'Internal server error' }, { status: 500 });
	}
};

export const PUT: RequestHandler = async ({ params, request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ error: 'Invalid request body' }, { status: 400 });
		}

		const response = await apiFetch(
			fetch,
			`/guilds/${params.guildId}/branding`,
			session,
			{
				method: 'PUT',
				useV2: true,
				extraHeaders: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			},
			cookies
		);
		const payload = await response.json().catch(() => ({}));
		return json(payload, { status: response.status });
	} catch (error) {
		console.error('Error in server-branding PUT proxy:', error);
		return json({ error: 'Internal server error' }, { status: 500 });
	}
};
