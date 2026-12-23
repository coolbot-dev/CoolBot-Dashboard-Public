import type { PageServerLoad } from './$types';
import {
	getRangeDurationMs,
	metricsFetch,
	parseTimeParam
} from './api';

export const load: PageServerLoad = async ({ locals, url, fetch, cookies }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		throw new Error('Unauthorized');
	}

	const range = url.searchParams.get('range') ?? '24h';
	const startTimeParam = parseTimeParam(url.searchParams.get('startTime'));
	const endTimeParam = parseTimeParam(url.searchParams.get('endTime'));

	const now = Date.now();
	const rangeDuration = getRangeDurationMs(range);
	const startTime =
		range === 'custom' ? startTimeParam : startTimeParam ?? (rangeDuration ? now - rangeDuration : undefined);
	const endTime = range === 'custom' ? endTimeParam : endTimeParam ?? now;

	const baseParams: Record<string, unknown> = {
		startTime,
		endTime
	};

	// Load aggregates and recent events for overview
	const [aggregatesResult, recentEventsResult, recentRequestsResult, recentDatabaseResult, recentCommandsResult, endpointStatsResult, systemResult] =
		await Promise.all([
			// Get aggregates for all event types (no eventType filter means all types)
			metricsFetch<Record<string, unknown>>(fetch, '/metrics/aggregates', {
				params: baseParams,
				session,
				cookies
			}),
			// Get recent events (last 10)
			metricsFetch<{ events?: Record<string, unknown>[]; count?: number }>(fetch, '/metrics/events', {
				params: {
					...baseParams,
					limit: 10
				},
				session,
				cookies
			}),
			// Get recent requests (last 10)
			metricsFetch<{ events?: Record<string, unknown>[]; count?: number }>(fetch, '/metrics/requests', {
				params: {
					...baseParams,
					limit: 10
				},
				session,
				cookies
			}),
			// Get recent database operations (last 10)
			metricsFetch<{ events?: Record<string, unknown>[]; count?: number }>(fetch, '/metrics/database', {
				params: {
					...baseParams,
					limit: 10
				},
				session,
				cookies
			}),
			// Get recent commands (last 10)
			metricsFetch<{ events?: Record<string, unknown>[]; count?: number }>(fetch, '/metrics/commands', {
				params: {
					...baseParams,
					limit: 10
				},
				session,
				cookies
			}),
			// Get top endpoints
			metricsFetch<{ endpoints?: Record<string, unknown>[] }>(fetch, '/metrics/endpoints', {
				params: baseParams,
				session,
				cookies
			}),
			// Get system metrics for overview
			metricsFetch<Record<string, unknown>>(fetch, '/metrics/system', {
				session,
				cookies
			})
		]);

	const errors = [
		aggregatesResult.error,
		recentEventsResult.error,
		recentRequestsResult.error,
		recentDatabaseResult.error,
		recentCommandsResult.error,
		endpointStatsResult.error,
		systemResult.error
	].filter((err): err is string => Boolean(err));

	return {
		filters: {
			range,
			startTime: startTime ?? null,
			endTime: endTime ?? null
		},
		summary: {
			lastUpdated: new Date().toISOString(),
			errors,
			aggregates: aggregatesResult.data ?? {},
			recentEvents: Array.isArray(recentEventsResult.data?.events) ? recentEventsResult.data.events : [],
			recentRequests: Array.isArray(recentRequestsResult.data?.events) ? recentRequestsResult.data.events : [],
			recentDatabase: Array.isArray(recentDatabaseResult.data?.events) ? recentDatabaseResult.data.events : [],
			recentCommands: Array.isArray(recentCommandsResult.data?.events) ? recentCommandsResult.data.events : [],
			endpointStats: Array.isArray(endpointStatsResult.data?.endpoints)
				? endpointStatsResult.data.endpoints.slice(0, 10)
				: [],
			system: systemResult.data ?? {}
		}
	};
};
