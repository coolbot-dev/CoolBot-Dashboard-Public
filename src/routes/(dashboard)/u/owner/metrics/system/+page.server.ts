import type { PageServerLoad } from './$types';
import {
	getRangeDurationMs,
	metricsFetch,
	parseTimeParam
} from '../api';

export const load: PageServerLoad = async ({ locals, url, fetch, cookies }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		throw new Error('Unauthorized');
	}

	// Fetch system metrics and historical snapshots for graphs
	const [systemResult, memoryResult, threadsResult, gcResult, discordResult, historyResult] =
		await Promise.all([
			metricsFetch<Record<string, unknown>>(fetch, '/metrics/system', {
				session,
				cookies
			}),
			metricsFetch<Record<string, unknown>>(fetch, '/metrics/system/memory', {
				session,
				cookies
			}),
			metricsFetch<Record<string, unknown>>(fetch, '/metrics/system/threads', {
				params: { detailed: 'false' },
				session,
				cookies
			}),
			metricsFetch<Record<string, unknown>>(fetch, '/metrics/system/gc', {
				session,
				cookies
			}),
			metricsFetch<Record<string, unknown>>(fetch, '/metrics/system/discord', {
				session,
				cookies
			}),
			// Get latest snapshots for memory graph (last 60 = 1 hour at 1/min)
			metricsFetch<{ snapshots?: Record<string, unknown>[] }>(fetch, '/metrics/history/snapshots/latest', {
				params: { limit: 60 },
				session,
				cookies
			})
		]);

	const errors = [
		systemResult.error,
		memoryResult.error,
		threadsResult.error,
		gcResult.error,
		discordResult.error,
		historyResult.error
	].filter((err): err is string => Boolean(err));

	return {
		system: systemResult.data ?? {},
		memory: memoryResult.data ?? {},
		threads: threadsResult.data ?? {},
		gc: gcResult.data ?? {},
		discord: discordResult.data ?? {},
		history: Array.isArray(historyResult.data?.snapshots) ? historyResult.data.snapshots : [],
		errors
	};
};
