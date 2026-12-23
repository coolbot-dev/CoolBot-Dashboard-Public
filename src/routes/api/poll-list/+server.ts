import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const guild = url.searchParams.get('guild');
		const state = url.searchParams.get('state');

		if (!guild) {
			return json({ error: 'Missing guild parameter' }, { status: 400 });
		}

		let apiPath = `/polls?guild=${guild}`;
		if (state) apiPath += `&state=${state}`;

		const response = await apiFetch(fetch, apiPath, session, { useV2: true }, cookies);

		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Failed to fetch polls' }));
			return json(
				{
					error: errorData.message || errorData.error || 'Failed to fetch polls',
					statusCode: response.status
				},
				{ status: response.status }
			);
		}

		const result = await response.json();
		return json({ items: result.data || [] });
	} catch (error) {
		console.error('Error in poll-list API:', error);
		return json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
	}
};
