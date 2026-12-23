import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const POST: RequestHandler = async ({ params, url, request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ success: false, error: 'UNAUTHORIZED', message: 'Unauthorized' }, { status: 401 });
		}
		const slugOrId = params.slugOrId;
		let guild = url.searchParams.get('guild');
		if (!guild) {
			const body = await request.json().catch(() => ({}));
			guild = body?.guild;
		}
		if (!slugOrId || !guild) {
			return json({ success: false, error: 'VALIDATION_ERROR', message: 'Missing slugOrId or guild' }, { status: 400 });
		}
		const response = await apiFetch(fetch, `/guilds/kb/${encodeURIComponent(slugOrId)}/summarize?guild=${guild}`, session, {
			useV2: true,
			method: 'POST',
			body: JSON.stringify({ guild }),
		}, cookies);
		if (!response.ok) {
			const err = await response.json().catch(() => ({}));
			return json(
				{ success: false, error: err.error || 'FORBIDDEN', message: err.message || 'Summarize failed' },
				{ status: response.status }
			);
		}
		const result = await ApiResponseHandler.handleResponse(response);
		return json(result);
	} catch (error) {
		console.error('Error in guild-kb summarize:', error);
		return json(
			{ success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
