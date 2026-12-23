import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ApiResponseHandler } from '$lib/apiResponseHandler';
import { apiFetch } from '$lib/server/apiClient';
import { hasRsiComparePermission } from '$lib/server/comparePermissions';

/**
 * Proxies to CoolBot GET /guilds/rsi-compare/upload-token.
 * Returns token, expiresAt, orgSlug, guildId, apiBaseUrl for the Chrome extension.
 */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	const guild = url.searchParams.get('guild');
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		if (!guild) {
			return json({ error: 'Missing guild parameter' }, { status: 400 });
		}

		if (!(await hasRsiComparePermission(fetch, session, guild, cookies))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}

		const backendPath = `/guilds/rsi-compare/upload-token?guild=${encodeURIComponent(guild)}&user=${session.user.id}`;
		const response = await apiFetch(
			fetch,
			backendPath,
			session,
			{},
			cookies
		);

		if (!response.ok) {
			const text = await response.text();
			let errMsg = text || 'Failed to create upload token';
			try {
				const errJson = JSON.parse(text);
				if (errJson?.message) errMsg = errJson.message;
			} catch {
				// use errMsg as-is
			}
			return json({ error: errMsg }, { status: response.status });
		}

		const data = await ApiResponseHandler.handleResponse<{
			token: string;
			expiresAt: number;
			orgSlug: string;
			guildId: string;
			apiBaseUrl: string;
		}>(response);
		const payload = (data as any)?.data ?? data;
		return json({ success: true, data: payload });
	} catch (error) {
		console.error('[RSI upload-token] Error:', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
