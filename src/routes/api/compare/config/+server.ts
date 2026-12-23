import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { hasManagePermission, hasRsiComparePermission } from '$lib/server/comparePermissions';

/**
 * Proxies to CoolBot GET /guilds/rsi-compare/config.
 * Returns current RSI Compare config (for refetching timestamps after upload/run).
 */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const guild = url.searchParams.get('guild');
		if (!guild) {
			return json({ error: 'Missing guild parameter' }, { status: 400 });
		}

		if (!(await hasRsiComparePermission(fetch, session, guild, cookies))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}

		const response = await apiFetch(
			fetch,
			`/guilds/rsi-compare/config?guild=${encodeURIComponent(guild)}&user=${session.user.id}`,
			session,
			{},
			cookies
		);

		if (!response.ok) {
			const text = await response.text();
			return json({ error: text || 'Failed to load config' }, { status: response.status });
		}

		const data = await ApiResponseHandler.handleResponse(response);
		const payload = (data as any)?.data ?? data;
		return json({ success: true, data: payload });
	} catch (error) {
		console.error('Error in /api/compare/config GET:', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};

/**
 * Proxies to CoolBot POST /guilds/rsi-compare/config.
 * Saves RSI Compare config (org slug, role mappings, report channel, etc.).
 */
export const POST: RequestHandler = async ({ request, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}

		const guild = url.searchParams.get('guild');
		if (!guild) {
			return json({ error: 'Missing guild parameter' }, { status: 400 });
		}

		if (!(await hasRsiComparePermission(fetch, session, guild, cookies))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}
		if (!(await hasManagePermission(fetch, session, guild, cookies))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}

		const body = await request.json();

		const response = await apiFetch(
			fetch,
			`/guilds/rsi-compare/config?guild=${encodeURIComponent(guild)}&user=${session.user.id}`,
			session,
			{
				method: 'POST',
				body: JSON.stringify(body),
				extraHeaders: { 'Content-Type': 'application/json' }
			},
			cookies
		);

		if (!response.ok) {
			const text = await response.text();
			return json({ error: text || 'Failed to save config' }, { status: response.status });
		}

		const data = await ApiResponseHandler.handleResponse(response);
		const payload = (data as any)?.data ?? data;
		return json({ success: true, data: payload });
	} catch (error) {
		console.error('Error in /api/compare/config:', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
