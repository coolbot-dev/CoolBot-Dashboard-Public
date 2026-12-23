import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const body = await request.json();

		const response = await apiFetch(
			fetch,
			'/polls',
			session,
			{ useV2: true, method: 'POST', body: JSON.stringify(body) },
			cookies
		);

		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Failed to create poll' }));
			return json(
				{
					error: errorData.message || errorData.error || 'Failed to create poll',
					statusCode: response.status
				},
				{ status: response.status }
			);
		}

		const result = await response.json();
		return json({ success: true, data: result.data });
	} catch (error) {
		console.error('Error in poll-create API:', error);
		return json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
	}
};
