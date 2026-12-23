import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';

export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const pollId = url.searchParams.get('pollId');
		const format = url.searchParams.get('format') || 'json';

		if (!pollId) {
			return json({ error: 'Missing pollId parameter' }, { status: 400 });
		}

		const apiPath = `/polls/${pollId}/export?format=${format}`;
		const response = await apiFetch(fetch, apiPath, session, { useV2: true }, cookies);

		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Failed to export poll' }));
			return json(
				{
					error: errorData.message || errorData.error || 'Failed to export poll',
					statusCode: response.status
				},
				{ status: response.status }
			);
		}

		if (format === 'csv') {
			const text = await response.text();
			return new Response(text, {
				headers: {
					'Content-Type': 'text/csv',
					'Content-Disposition': `attachment; filename="poll-${pollId}-export.csv"`
				}
			});
		}

		const result = await response.json();
		// Backend returns { success, data } for JSON export
		return json(result.data || []);
	} catch (error) {
		console.error('Error in poll-export API:', error);
		return json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
	}
};
