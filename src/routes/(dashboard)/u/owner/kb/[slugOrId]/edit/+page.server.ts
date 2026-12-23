import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

const API_BASE_URL_V2 = process.env.API_BASE_URL_V2 || 'http://localhost:8080/api/v2';

export const load: PageServerLoad = async ({ params, fetch, url }) => {
	const slugOrId = params.slugOrId;
	if (!slugOrId) throw error(400, 'Missing slug or id');

	const isCreate = slugOrId === 'new';
	const titleFromQuery = url.searchParams.get('title') ?? undefined;

	if (isCreate) {
		return { article: null, slugOrId: 'new', isCreate: true, titleFromQuery };
	}

	try {
		const response = await fetch(`${API_BASE_URL_V2}/kb/${encodeURIComponent(slugOrId)}`, {
			method: 'GET',
			headers: { 'Content-Type': 'application/json' }
		});
		if (response.status === 404) throw error(404, 'Article not found');
		if (!response.ok) throw error(response.status, 'Failed to load article');
		const data = await response.json();
		const article = data?.data ?? data;
		if (!article) throw error(404, 'Article not found');
		return { article, slugOrId, isCreate: false, titleFromQuery };
	} catch (e) {
		if (e && typeof e === 'object' && 'status' in e) throw e;
		throw error(500, 'Failed to load article');
	}
};
