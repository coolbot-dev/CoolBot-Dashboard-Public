import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const POST: RequestHandler = async ({ params, request, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ success: false, error: 'UNAUTHORIZED', message: 'Unauthorized' }, { status: 401 });
		}
		const guild = url.searchParams.get('guild') ?? (await request.json().catch(() => ({}))).guild;
		const slugOrId = params.slugOrId;
		if (!guild || !slugOrId) {
			return json({ success: false, error: 'VALIDATION_ERROR', message: 'Missing guild or slugOrId' }, { status: 400 });
		}
		const body = await request.json().catch(() => ({}));
		const response = await apiFetch(fetch, `/guilds/kb/${encodeURIComponent(slugOrId)}/transfer?guild=${guild}`, session, {
			useV2: true,
			method: 'POST',
			body: JSON.stringify(body),
		}, cookies);
		if (!response.ok) {
			const err = await response.json().catch(() => ({}));
			return json(
				{ success: false, error: err.error || 'FORBIDDEN', message: err.message || 'Failed to transfer ownership' },
				{ status: response.status }
			);
		}
		const result = await ApiResponseHandler.handleResponse(response);
		return json(result);
	} catch (error) {
		console.error('Error in guild-kb transfer:', error);
		return json(
			{ success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
