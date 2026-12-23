import { json } from '@sveltejs/kit';
import { apiFetch } from '$lib/server/apiClient';
import type { RequestHandler } from './$types';

const updateKey: RequestHandler = async ({ request, url, locals, cookies }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) return json({ error: 'Unauthorized' }, { status: 401 });

	const guildId = url.searchParams.get('guild');
	if (!guildId || !/^\d{17,20}$/.test(guildId)) return json({ error: 'Invalid guild' }, { status: 400 });

	let body: string | undefined;
	if (request.method === 'PUT') {
		const input = await request.json().catch(() => null);
		if (typeof input?.apiKey !== 'string' || !/^sk-or-[A-Za-z0-9_-]{16,250}$/.test(input.apiKey)) {
			return json({ error: 'Enter a valid OpenRouter API key.' }, { status: 400 });
		}
		body = JSON.stringify({ apiKey: input.apiKey });
	}

	try {
		const response = await apiFetch(fetch, `/guilds/ai/openrouter-key?guild=${guildId}`, session, {
			method: request.method,
			body
		}, cookies);
		const result = await response.json().catch(() => ({}));
		return response.ok
			? json({ byokEnabled: result.data?.byokEnabled === true })
			: json({ error: result.error?.message ?? 'Could not update the OpenRouter key.' }, { status: response.status });
	} catch {
		return json({ error: 'Could not reach CoolBot to update the key.' }, { status: 502 });
	}
};

export const PUT = updateKey;
export const DELETE = updateKey;
