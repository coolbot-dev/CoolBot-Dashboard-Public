import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { checkIsOwnerSession } from '$lib/server/owner';

const API_BASE_URL_V2 = env.API_BASE_URL_V2 || `${env.API_BASE_URL || 'http://localhost:8080'}/api/v2`;

export const GET: RequestHandler = async () => {
	try {
		const response = await fetch(`${API_BASE_URL_V2}/users/ccus/ship-catalog`);
		if (!response.ok) {
			const text = await response.text().catch(() => 'Failed to load ship catalog');
			return json({ error: text || 'Failed to load ship catalog' }, { status: response.status });
		}
		const data = await ApiResponseHandler.handleResponse(response);
		const payload = (data ?? {}) as { ships?: unknown; enforced?: unknown };
		return json({
			ships: Array.isArray(payload.ships) ? payload.ships : [],
			enforced: Boolean(payload.enforced)
		});
	} catch (error) {
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};

export const PUT: RequestHandler = async ({ request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		if (!(await checkIsOwnerSession(fetch, session))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}
		const body = await request.json().catch(() => null);
		if (!body || !Array.isArray(body.entries)) {
			return json({ error: 'entries array is required' }, { status: 400 });
		}
		const response = await apiFetch(
			fetch,
			`/users/ccus/ship-catalog?user=${encodeURIComponent(session.user.id)}`,
			session,
			{
				baseUrl: API_BASE_URL_V2,
				method: 'PUT',
				body: JSON.stringify(body),
				extraHeaders: { 'Content-Type': 'application/json' }
			},
			cookies
		);
		if (!response.ok) {
			const text = await response.text().catch(() => 'Ship catalog update failed');
			return json({ error: text || 'Ship catalog update failed' }, { status: response.status });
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

export const DELETE: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		if (!(await checkIsOwnerSession(fetch, session))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}
		const name = url.searchParams.get('name')?.trim();
		if (!name) {
			return json({ error: 'name query parameter is required' }, { status: 400 });
		}
		const params = new URLSearchParams({
			name,
			user: session.user.id
		});
		const response = await apiFetch(
			fetch,
			`/users/ccus/ship-catalog?${params.toString()}`,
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
