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
		if (!pollId) {
			return json({ error: 'Missing pollId parameter' }, { status: 400 });
		}

		const response = await apiFetch(fetch, `/polls/${pollId}`, session, { useV2: true }, cookies);

		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Failed to fetch poll' }));
			return json(
				{
					error: errorData.message || errorData.error || 'Failed to fetch poll',
					statusCode: response.status
				},
				{ status: response.status }
			);
		}

		const result = await response.json();
		return json(result.data || {});
	} catch (error) {
		console.error('Error in poll GET API:', error);
		return json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
	}
};

export const PUT: RequestHandler = async ({ request, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const pollId = url.searchParams.get('pollId');
		if (!pollId) {
			return json({ error: 'Missing pollId parameter' }, { status: 400 });
		}

		const body = await request.json();

		const response = await apiFetch(
			fetch,
			`/polls/${pollId}`,
			session,
			{ useV2: true, method: 'PUT', body: JSON.stringify(body) },
			cookies
		);

		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Failed to update poll' }));
			return json(
				{
					error: errorData.message || errorData.error || 'Failed to update poll',
					statusCode: response.status
				},
				{ status: response.status }
			);
		}

		const result = await response.json();
		return json({ success: true, data: result.data });
	} catch (error) {
		console.error('Error in poll PUT API:', error);
		return json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
	}
};

export const DELETE: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const pollId = url.searchParams.get('pollId');
		if (!pollId) {
			return json({ error: 'Missing pollId parameter' }, { status: 400 });
		}

		const response = await apiFetch(fetch, `/polls/${pollId}`, session, { useV2: true, method: 'DELETE' }, cookies);

		if (!response.ok) {
			const errorData = await response.json().catch(() => ({ error: 'Failed to delete poll' }));
			return json(
				{
					error: errorData.message || errorData.error || 'Failed to delete poll',
					statusCode: response.status
				},
				{ status: response.status }
			);
		}

		return json({ success: true });
	} catch (error) {
		console.error('Error in poll DELETE API:', error);
		return json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
	}
};
