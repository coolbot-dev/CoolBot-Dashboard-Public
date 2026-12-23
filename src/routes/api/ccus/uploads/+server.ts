import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';

function messageFromUpstreamText(text: string): string {
	const t = text.trim();
	if (!t) return 'Upload failed';
	try {
		const p = JSON.parse(t) as Record<string, unknown>;
		if (p.success === false && p.error && typeof p.error === 'object') {
			const msg = (p.error as { message?: string }).message;
			if (typeof msg === 'string' && msg.trim()) return msg.trim();
		}
		if (typeof p.error === 'string' && p.error.trim()) return p.error.trim();
		if (typeof p.message === 'string' && p.message.trim()) return p.message.trim();
	} catch {
		/* plain text */
	}
	return t.length > 800 ? `${t.slice(0, 800)}…` : t;
}

export const POST: RequestHandler = async ({ request, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const body = await request.json().catch(() => null);
		if (!body || !Array.isArray(body.rows) || body.rows.length === 0) {
			return json({ error: 'rows are required' }, { status: 400 });
		}

		// CoolBot expects `listings`; dashboard clients send `rows`.
		const upstreamBody = {
			...body,
			listings: body.rows,
			rows: undefined
		};
		delete upstreamBody.rows;

		const response = await apiFetch(
			fetch,
			`/users/ccus/uploads?user=${encodeURIComponent(session.user.id)}`,
			session,
			{
				baseUrl: env.API_BASE_URL_V2 || `${env.API_BASE_URL || 'http://localhost:8080'}/api/v2`,
				method: 'POST',
				body: JSON.stringify(upstreamBody),
				extraHeaders: { 'Content-Type': 'application/json' }
			},
			cookies
		);

		if (!response.ok) {
			const text = await response.text().catch(() => '');
			return json({ error: messageFromUpstreamText(text) }, { status: response.status });
		}

		const data = await ApiResponseHandler.handleResponse(response);
		return json((data as any)?.data ?? data);
	} catch (error) {
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
