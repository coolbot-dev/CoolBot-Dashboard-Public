import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

const API_BASE_URL_V2 = env.API_BASE_URL_V2 || `${env.API_BASE_URL || 'http://localhost:8080'}/api/v2`;

export const PATCH: RequestHandler = async ({ params, request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		const listingId = params.listingId?.trim();
		if (!listingId) {
			return json({ error: 'Missing listing id' }, { status: 400 });
		}
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ error: 'JSON body is required' }, { status: 400 });
		}
		const response = await apiFetch(
			fetch,
			`/users/ccus/listings/${encodeURIComponent(listingId)}?user=${encodeURIComponent(session.user.id)}`,
			session,
			{
				baseUrl: API_BASE_URL_V2,
				method: 'PATCH',
				body: JSON.stringify(body),
				extraHeaders: { 'Content-Type': 'application/json' }
			},
			cookies
		);
		if (!response.ok) {
			const text = await response.text().catch(() => 'Update failed');
			return json({ error: text || 'Update failed' }, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json((data as { data?: unknown })?.data ?? data);
	} catch (error) {
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};

export const DELETE: RequestHandler = async ({ params, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		const listingId = params.listingId?.trim();
		if (!listingId) {
			return json({ error: 'Missing listing id' }, { status: 400 });
		}
		const response = await apiFetch(
			fetch,
			`/users/ccus/listings/${encodeURIComponent(listingId)}?user=${encodeURIComponent(session.user.id)}`,
			session,
			{
				baseUrl: API_BASE_URL_V2,
				method: 'DELETE'
			},
			cookies
		);
		if (!response.ok) {
			const text = await response.text().catch(() => 'Delete failed');
			return json({ error: text || 'Delete failed' }, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		return json((data as { data?: unknown })?.data ?? data);
	} catch (error) {
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
