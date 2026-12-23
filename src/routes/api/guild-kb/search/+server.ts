import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ success: false, error: 'UNAUTHORIZED', message: 'Unauthorized' }, { status: 401 });
		}
		const guild = url.searchParams.get('guild');
		const q = url.searchParams.get('q');
		const limit = url.searchParams.get('limit');
		const searchMode = url.searchParams.get('searchMode') || 'both';
		if (!guild) {
			return json({ success: false, error: 'VALIDATION_ERROR', message: 'Missing guild' }, { status: 400 });
		}
		const query = new URLSearchParams({ guild });
		if (q != null && q !== '') query.set('q', q);
		if (limit) query.set('limit', limit);
		if (searchMode) query.set('searchMode', searchMode);
		const response = await apiFetch(fetch, `/guilds/kb/search?${query}`, session, { useV2: true }, cookies);
		if (!response.ok) {
			const err = await response.json().catch(() => ({}));
			return json(
				{ success: false, error: err.error || 'FORBIDDEN', message: err.message || 'Search failed' },
				{ status: response.status }
			);
		}
		const result = await ApiResponseHandler.handleResponse(response);
		return json(result);
	} catch (error) {
		console.error('Error in guild-kb search:', error);
		return json(
			{ success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
