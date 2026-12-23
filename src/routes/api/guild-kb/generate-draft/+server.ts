import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ success: false, error: 'UNAUTHORIZED', message: 'Unauthorized' }, { status: 401 });
		}
		const body = await request.json().catch(() => ({}));
		const guild = body.guild;
		const query = body.query ?? body.topic ?? '';
		if (!guild) {
			return json({ success: false, error: 'VALIDATION_ERROR', message: 'Missing guild' }, { status: 400 });
		}
		if (!query || String(query).trim() === '') {
			return json({ success: false, error: 'VALIDATION_ERROR', message: 'Missing query or topic' }, { status: 400 });
		}
		const response = await apiFetch(fetch, '/guilds/kb/generate-draft', session, {
			useV2: true,
			method: 'POST',
			body: JSON.stringify({ guild, query: String(query).trim() }),
		}, cookies);
		if (!response.ok) {
			const err = await response.json().catch(() => ({}));
			return json(
				{ success: false, error: err.error || 'SERVICE_ERROR', message: err.message || 'Failed to generate draft' },
				{ status: response.status }
			);
		}
		const result = await ApiResponseHandler.handleResponse(response);
		return json(result);
	} catch (error) {
		console.error('Error in guild-kb generate-draft:', error);
		return json(
			{ success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
