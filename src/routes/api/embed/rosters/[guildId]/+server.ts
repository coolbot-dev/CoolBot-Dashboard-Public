import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { API_BASE_URL_V2 } from '$lib/server/apiClient';

const API_BEARER_TOKEN = process.env.API_BEARER_TOKEN || '';
const GUILD_ID_PATTERN = /^\d{17,20}$/;

export const GET: RequestHandler = async ({ params }) => {
	const guildId = params.guildId;
	if (!guildId) {
		return json({ error: 'Missing guildId' }, { status: 400 });
	}
	if (!GUILD_ID_PATTERN.test(guildId)) {
		return json({ error: 'Invalid guildId' }, { status: 400 });
	}
	const headers: Record<string, string> = {};
	if (API_BEARER_TOKEN) headers['Authorization'] = `Bearer ${API_BEARER_TOKEN}`;
	try {
		const res = await fetch(`${API_BASE_URL_V2}/public/guilds/${guildId}/rosters`, { headers });
		if (!res.ok) {
			return json({ error: res.status === 404 ? 'Not found' : 'Failed to load' }, { status: res.status });
		}
		const data = await res.json();
		return json(data);
	} catch (e) {
		console.error('Embed rosters API error:', e);
		return json({ error: 'Failed to load' }, { status: 500 });
	}
};
