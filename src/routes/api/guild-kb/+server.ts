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
		if (!guild) {
			return json({ success: false, error: 'VALIDATION_ERROR', message: 'Missing guild parameter' }, { status: 400 });
		}
		const trash = url.searchParams.get('trash');
		const path = trash ? `/guilds/kb?guild=${guild}&trash=1` : `/guilds/kb?guild=${guild}`;
		const response = await apiFetch(fetch, path, session, { useV2: true }, cookies);
		if (!response.ok) {
			const err = await response.json().catch(() => ({}));
			return json(
				{ success: false, error: err.error || 'FORBIDDEN', message: err.message || 'Failed to list articles' },
				{ status: response.status }
			);
		}
		const result = await ApiResponseHandler.handleResponse(response);
		return json(result);
	} catch (error) {
		console.error('Error in guild-kb list:', error);
		return json(
			{ success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ success: false, error: 'UNAUTHORIZED', message: 'Unauthorized' }, { status: 401 });
		}
		const body = await request.json().catch(() => ({}));
		const guild = body.guild ?? (await request.url).searchParams.get('guild');
		if (!guild) {
			return json({ success: false, error: 'VALIDATION_ERROR', message: 'Missing guild' }, { status: 400 });
		}
		const response = await apiFetch(fetch, '/guilds/kb', session, {
			useV2: true,
			method: 'POST',
			body: JSON.stringify({ ...body, guild }),
		}, cookies);
		if (!response.ok) {
			const err = await response.json().catch(() => ({}));
			return json(
				{ success: false, error: err.error || 'FORBIDDEN', message: err.message || 'Failed to create article' },
				{ status: response.status }
			);
		}
		const result = await ApiResponseHandler.handleResponse(response);
		return json(result);
	} catch (error) {
		console.error('Error in guild-kb create:', error);
		return json(
			{ success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
