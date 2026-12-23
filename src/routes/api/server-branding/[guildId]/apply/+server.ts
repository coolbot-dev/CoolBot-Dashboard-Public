import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

export const POST: RequestHandler = async ({ params, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const response = await apiFetch(
			fetch,
			`/guilds/${params.guildId}/branding/apply`,
			session,
			{
				method: 'POST',
				useV2: true,
				extraHeaders: { 'Content-Type': 'application/json' },
				body: JSON.stringify({})
			},
			cookies
		);
		const payload = await response.json().catch(() => ({}));
		return json(payload, { status: response.status });
	} catch (error) {
		console.error('Error in server-branding apply proxy:', error);
		return json({ error: 'Internal server error' }, { status: 500 });
	}
};
