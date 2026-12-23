import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { apiFetch } from '$lib/server/apiClient';
import { ApiResponseHandler } from '$lib/apiResponseHandler';

/** PUT - Update model. Body: { displayName, openRouterId, enabled, maxTokens }. Query: guild */
export const PUT: RequestHandler = async ({ request, params, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

		const guildId = url.searchParams.get('guild');
		if (!guildId) return json({ error: 'Missing guild' }, { status: 400 });

		const body = await request.json().catch(() => ({}));
		const modelData = {
			id: params.id,
			displayName: body.displayName ?? '',
			openRouterId: body.openRouterId ?? '',
			enabled: body.enabled !== false,
			maxTokens: Number(body.maxTokens) || 4096,
			parameters: body.parameters ?? {}
		};

		const response = await apiFetch(
			fetch,
			`/guilds/ai/models/${params.id}?guild=${guildId}`,
			session,
			{ method: 'PUT', body: JSON.stringify(modelData) },
			cookies
		);
		await ApiResponseHandler.handleResponse(response);
		return json({ success: true });
	} catch (e: any) {
		return json({ error: e?.message || 'Failed to update model' }, { status: 400 });
	}
};

/** DELETE - Remove model. Query: guild */
export const DELETE: RequestHandler = async ({ params, url, locals, cookies }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

		const guildId = url.searchParams.get('guild');
		if (!guildId) return json({ error: 'Missing guild' }, { status: 400 });

		const response = await apiFetch(
			fetch,
			`/guilds/ai/models/${params.id}?guild=${guildId}`,
			session,
			{ method: 'DELETE' },
			cookies
		);
		await ApiResponseHandler.handleResponse(response);
		return json({ success: true });
	} catch (e: any) {
		return json({ error: e?.message || 'Failed to delete model' }, { status: 400 });
	}
};
