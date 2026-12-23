import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { buildApiHeaders } from '$lib/server/apiClient';
import { getApiBaseUrl } from '$lib/server/runtimeEnv';
import { checkIsOwnerSession } from '$lib/server/owner';

export const POST: RequestHandler = async ({ params, request, locals, fetch }) => {
	try {
		const session = await locals.getSession();
		if (!session?.user?.id) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		if (!(await checkIsOwnerSession(fetch, session))) {
			return json({ error: 'Forbidden' }, { status: 403 });
		}

		const formData = await request.formData();
		const file = formData.get('file');
		const passphrase = formData.get('passphrase');

		if (!(file instanceof File)) {
			return json({ error: 'Export file is required' }, { status: 400 });
		}
		if (typeof passphrase !== 'string' || passphrase.length < 8) {
			return json({ error: 'Passphrase must be at least 8 characters' }, { status: 400 });
		}

		const fileBytes = new Uint8Array(await file.arrayBuffer());
		const headers = buildApiHeaders(session, {
			extraHeaders: {
				'Content-Type': 'application/octet-stream',
				'X-Guild-Export-Passphrase': passphrase
			}
		});

		const response = await fetch(
			`${getApiBaseUrl()}/owner/guilds/${encodeURIComponent(params.guildId)}/full-import`,
			{
				method: 'POST',
				headers,
				body: fileBytes
			}
		);

		const text = await response.text();
		let data: unknown;
		try {
			data = JSON.parse(text);
		} catch {
			data = { error: text };
		}

		return json(data, { status: response.status });
	} catch (err: unknown) {
		console.error('[POST /api/owner/guild-data/import] Error:', err);
		return json(
			{ error: err instanceof Error ? err.message : 'Internal server error' },
			{ status: 500 }
		);
	}
};
