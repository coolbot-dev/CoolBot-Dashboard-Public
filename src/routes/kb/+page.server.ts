import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { API_BASE_URL_V2 } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ fetch }) => {
	try {
		const response = await fetch(`${API_BASE_URL_V2}/kb`, {
			method: 'GET',
			headers: { 'Content-Type': 'application/json' }
		});
		if (!response.ok) {
			throw error(response.status, 'Failed to load knowledge base');
		}
		const data = await response.json();
		const articles = data?.data ?? data ?? [];
		return { articles: Array.isArray(articles) ? articles : [] };
	} catch (e) {
		if (e && typeof e === 'object' && 'status' in e) throw e;
		throw error(500, 'Failed to load knowledge base');
	}
};
