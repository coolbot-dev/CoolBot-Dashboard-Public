import { API_BASE_URL_V2 } from '$lib/server/apiClient';

const API_BEARER_TOKEN = process.env.API_BEARER_TOKEN || '';

export async function load({ params, fetch }) {
	const guildId = params.guildId;
	if (!guildId) {
		return { guild: null };
	}
	const headers: Record<string, string> = {};
	if (API_BEARER_TOKEN) headers['Authorization'] = `Bearer ${API_BEARER_TOKEN}`;
	try {
		const res = await fetch(`${API_BASE_URL_V2}/public/guilds/${guildId}`, { headers });
		if (!res.ok) return { guild: null };
		const json = await res.json();
		const guild = json?.data ?? json;
		return { guild };
	} catch {
		return { guild: null };
	}
}
