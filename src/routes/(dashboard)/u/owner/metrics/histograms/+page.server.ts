import type { PageServerLoad } from './$types';
import { metricsFetch } from '../api';

export const load: PageServerLoad = async ({ locals, fetch, cookies }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		throw new Error('Unauthorized');
	}

	// Fetch all histograms
	const histogramsResult = await metricsFetch<{ histograms?: Record<string, unknown>[]; count?: number }>(
		fetch,
		'/metrics/histograms',
		{
			session,
			cookies
		}
	);

	const errors = [histogramsResult.error].filter((err): err is string => Boolean(err));

	return {
		histograms: Array.isArray(histogramsResult.data?.histograms) ? histogramsResult.data.histograms : [],
		errors
	};
};
