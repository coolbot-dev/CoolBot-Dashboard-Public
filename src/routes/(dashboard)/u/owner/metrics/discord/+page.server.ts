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
	const shardIdParam = url.searchParams.get('shardId');

	const now = Date.now();
	const rangeDuration = getRangeDurationMs(range);
	const startTime =
		range === 'custom' ? startTimeParam : startTimeParam ?? (rangeDuration ? now - rangeDuration : undefined);
	const endTime = range === 'custom' ? endTimeParam : endTimeParam ?? now;

	const baseParams: Record<string, unknown> = {
		startTime,
		endTime
	};

	if (shardIdParam) {
		baseParams.shardId = shardIdParam;
	}

	// Fetch Discord ping metrics
	const [historyResult, statsResult, incidentsResult, histogramResult] =
		await Promise.all([
			metricsFetch<{ events?: Record<string, unknown>[]; count?: number }>(fetch, '/metrics/discord/ping/history', {
				params: {
					...baseParams,
					limit: 100
				},
				session,
				cookies
			}),
			metricsFetch<Record<string, unknown>>(fetch, '/metrics/discord/ping/stats', {
				params: baseParams,
				session,
				cookies
			}),
			metricsFetch<Record<string, unknown>>(fetch, '/metrics/discord/ping/incidents', {
				params: {
					...baseParams,
					limit: 50
				},
				session,
				cookies
			}),
			metricsFetch<Record<string, unknown>>(fetch, '/metrics/discord/ping/histogram', {
				params: shardIdParam ? { shardId: shardIdParam } : {},
				session,
				cookies
			})
		]);

	const errors = [
		historyResult.error,
		statsResult.error,
		incidentsResult.error,
		histogramResult.error
	].filter((err): err is string => Boolean(err));

	return {
		filters: {
			range,
			startTime: startTime ?? null,
			endTime: endTime ?? null,
			shardId: shardIdParam ?? null
		},
		history: Array.isArray(historyResult.data?.events) ? historyResult.data.events : [],
		stats: statsResult.data ?? {},
		incidents: incidentsResult.data ?? {},
		histogram: histogramResult.data?.histogram ?? null,
		errors
	};
};
