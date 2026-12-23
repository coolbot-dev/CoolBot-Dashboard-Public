import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

export const GET: RequestHandler = async ({ params, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ success: false, error: 'UNAUTHORIZED', message: 'Unauthorized' }, { status: 401 });
		}
		const guild = url.searchParams.get('guild');
		const slugOrId = params.slugOrId;
		const revisionId = params.revisionId;
		if (!guild || !slugOrId || !revisionId) {
			return json(
				{ success: false, error: 'VALIDATION_ERROR', message: 'Missing guild, slugOrId, or revisionId' },
				{ status: 400 }
			);
		}
		const response = await apiFetch(
			fetch,
			`/guilds/kb/${encodeURIComponent(slugOrId)}/revisions/single/${encodeURIComponent(revisionId)}?guild=${guild}`,
			session,
			{ useV2: true },
			cookies
		);
		if (!response.ok) {
			const err = await response.json().catch(() => ({}));
			return json(
				{ success: false, error: err.error || 'NOT_FOUND', message: err.message || 'Revision not found' },
				{ status: response.status }
			);
		}
		const result = await ApiResponseHandler.handleResponse(response);
		return json(result);
	} catch (error) {
		console.error('Error fetching guild-kb revision:', error);
		return json(
			{
				success: false,
				error: 'INTERNAL_ERROR',
				message: error instanceof Error ? error.message : 'Internal server error',
			},
			{ status: 500 }
		);
	}
};
