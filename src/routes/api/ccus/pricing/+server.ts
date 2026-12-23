import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

export const PUT: RequestHandler = async ({ request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const body = await request.json().catch(() => null);
		if (!body?.pricingPolicy || typeof body.pricingPolicy !== 'object') {
			return json({ error: 'pricingPolicy is required' }, { status: 400 });
		}

		const response = await apiFetch(
			fetch,
			`/users/ccus/pricing?user=${encodeURIComponent(session.user.id)}`,
			session,
			{
				baseUrl: env.API_BASE_URL_V2 || `${env.API_BASE_URL || 'http://localhost:8080'}/api/v2`,
				method: 'PUT',
				body: JSON.stringify(body),
				extraHeaders: { 'Content-Type': 'application/json' }
			},
			cookies
		);

		if (!response.ok) {
			const text = await response.text().catch(() => 'Could not save pricing policy');
			return json({ error: text || 'Could not save pricing policy' }, { status: response.status });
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
