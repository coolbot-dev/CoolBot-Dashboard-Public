import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { API_BASE_URL_V2 } from '$lib/server/apiClient';

export const load: PageServerLoad = async ({ params, fetch }) => {
	const slugOrId = params.slugOrId;
	if (!slugOrId) {
		throw error(400, 'Missing article slug or id');
	}
	try {
		const response = await fetch(`${API_BASE_URL_V2}/kb/${encodeURIComponent(slugOrId)}`, {
			method: 'GET',
			headers: { 'Content-Type': 'application/json' }
		});
		if (response.status === 404) {
			throw error(404, 'Article not found');
		}
		if (!response.ok) {
			throw error(response.status, 'Failed to load article');
		}
		const data = await response.json();
		const article = data?.data ?? data;
		if (!article) throw error(404, 'Article not found');
		return { article };
	} catch (e) {
		if (e && typeof e === 'object' && 'status' in e) throw e;
		throw error(500, 'Failed to load article');
	}
};
