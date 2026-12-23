import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { metricsFetch } from '../../api';

export const load: PageServerLoad = async ({ locals, params, fetch, cookies }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		throw error(401, 'Unauthorized');
	}

	const requestId = params.requestId;
	if (!requestId) {
		throw error(400, 'Request ID is required');
	}

	// Backend doesn't use query params for request detail - just the requestId in path
	// UUIDs are URL-safe and don't need encoding
	const result = await metricsFetch<Record<string, unknown>>(fetch, `/metrics/requests/${requestId}`, {
		session,
		cookies
	});

	if (result.error) {
		// Log the error for debugging
		console.error('Request detail fetch error:', {
			requestId,
			status: result.status,
			error: result.error,
			url: result.url
		});
		
		// If status is 0, it's likely a network error - return 500
		// Otherwise use the actual status from the API
		const errorStatus = result.status === 0 ? 500 : result.status;
		throw error(errorStatus, result.error);
	}

	if (result.status === 404 || !result.data) {
		throw error(404, `Request not found: ${requestId}`);
	}

	return {
		event: result.data,
		meta: {
			requestUrl: result.url,
			status: result.status
		}
	};
};

