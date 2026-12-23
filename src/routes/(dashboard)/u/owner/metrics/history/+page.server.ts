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

	const range = url.searchParams.get('range') ?? '24h';
	const startTimeParam = parseTimeParam(url.searchParams.get('startTime'));
	const endTimeParam = parseTimeParam(url.searchParams.get('endTime'));
	const limitParam = url.searchParams.get('limit');

	const now = Date.now();
	const rangeDuration = getRangeDurationMs(range);
	const startTime =
		range === 'custom' ? startTimeParam : startTimeParam ?? (rangeDuration ? now - rangeDuration : undefined);
	const endTime = range === 'custom' ? endTimeParam : endTimeParam ?? now;

	const limit = Math.min(Math.max(Number.parseInt(limitParam ?? '', 10) || 100, 1), 1000);

	const baseParams: Record<string, unknown> = {
		startTime,
		endTime,
		limit
	};

	// Fetch historical snapshots
	const [snapshotsResult, latestResult] = await Promise.all([
		metricsFetch<{ snapshots?: Record<string, unknown>[]; count?: number }>(fetch, '/metrics/history/snapshots', {
			params: baseParams,
			session,
			cookies
		}),
		metricsFetch<{ snapshots?: Record<string, unknown>[]; count?: number }>(fetch, '/metrics/history/snapshots/latest', {
			params: { limit: 60 },
			session,
			cookies
		})
	]);

	const errors = [snapshotsResult.error, latestResult.error].filter((err): err is string => Boolean(err));

	return {
		filters: {
			range,
			startTime: startTime ?? null,
			endTime: endTime ?? null,
			limit
		},
		snapshots: Array.isArray(snapshotsResult.data?.snapshots) ? snapshotsResult.data.snapshots : [],
		latest: Array.isArray(latestResult.data?.snapshots) ? latestResult.data.snapshots : [],
		errors
	};
};
