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
		if (!guild || !slugOrId) {
			return json({ success: false, error: 'VALIDATION_ERROR', message: 'Missing guild or slugOrId' }, { status: 400 });
		}
		const response = await apiFetch(fetch, `/guilds/kb/${encodeURIComponent(slugOrId)}?guild=${guild}`, session, { useV2: true }, cookies);
		if (!response.ok) {
			const err = await response.json().catch(() => ({}));
			return json(
				{ success: false, error: err.error || 'NOT_FOUND', message: err.message || 'Article not found' },
				{ status: response.status }
			);
		}
		const result = await ApiResponseHandler.handleResponse(response);
		return json(result);
	} catch (error) {
		console.error('Error in guild-kb get one:', error);
		return json(
			{ success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};

export const PUT: RequestHandler = async ({ params, request, url, locals, cookies }) => {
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
		const response = await apiFetch(fetch, `/guilds/kb/${encodeURIComponent(slugOrId)}?guild=${guild}`, session, {
			useV2: true,
			method: 'PUT',
			body: JSON.stringify(body),
		}, cookies);
		if (!response.ok) {
			const err = await response.json().catch(() => ({}));
			return json(
				{ success: false, error: err.error || 'FORBIDDEN', message: err.message || 'Failed to update article' },
				{ status: response.status }
			);
		}
		const result = await ApiResponseHandler.handleResponse(response);
		return json(result);
	} catch (error) {
		console.error('Error in guild-kb update:', error);
		return json(
			{ success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};

export const DELETE: RequestHandler = async ({ params, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ success: false, error: 'UNAUTHORIZED', message: 'Unauthorized' }, { status: 401 });
		}
		const guild = url.searchParams.get('guild');
		const slugOrId = params.slugOrId;
		if (!guild || !slugOrId) {
			return json({ success: false, error: 'VALIDATION_ERROR', message: 'Missing guild or slugOrId' }, { status: 400 });
		}
		const response = await apiFetch(fetch, `/guilds/kb/${encodeURIComponent(slugOrId)}?guild=${guild}`, session, {
			useV2: true,
			method: 'DELETE',
		}, cookies);
		if (!response.ok) {
			const err = await response.json().catch(() => ({}));
			return json(
				{ success: false, error: err.error || 'FORBIDDEN', message: err.message || 'Failed to delete article' },
				{ status: response.status }
			);
		}
		const result = await ApiResponseHandler.handleResponse(response);
		return json(result);
	} catch (error) {
		console.error('Error in guild-kb delete:', error);
		return json(
			{ success: false, error: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
