import type { PageServerLoad } from './$types';
import {
	buildOwnerHeaders,
	getRangeDurationMs,
	metricsFetch,
	parseTimeParam
} from '../api';
import { getApiJWTFromSession } from '$lib/server/jwt';

interface DatabaseEventsResponse<TEvent = Record<string, unknown>> {
	events?: TEvent[];
	count?: number;
	limit?: number;
}

export const load: PageServerLoad = async ({ locals, url, fetch }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		throw new Error('Unauthorized');
	}

	// Generate JWT token for API authentication
	const jwtToken = getApiJWTFromSession(session);
	if (!jwtToken) {
		throw new Error('Failed to generate authentication token');
	}

	const range = url.searchParams.get('range') ?? '24h';
	const limitParam = url.searchParams.get('limit');
	const collection = url.searchParams.get('collection') ?? '';

	const startTimeParam = parseTimeParam(url.searchParams.get('startTime'));
	const endTimeParam = parseTimeParam(url.searchParams.get('endTime'));

	const now = Date.now();
	const rangeDuration = getRangeDurationMs(range);
	const startTime =
		range === 'custom' ? startTimeParam : startTimeParam ?? (rangeDuration ? now - rangeDuration : undefined);
	const endTime = range === 'custom' ? endTimeParam : endTimeParam ?? now;

	const limit = Math.min(Math.max(Number.parseInt(limitParam ?? '', 10) || 250, 1), 1000);

	// Backend supports: startTime, endTime, limit, collection (no user param)
	const baseParams: Record<string, unknown> = {
		startTime,
		endTime,
		limit,
		collection: collection || undefined
	};

	// Build headers with JWT token
	const ownerHeaders = {
		...buildOwnerHeaders(session.user.id),
		Authorization: `Bearer ${jwtToken}`
	};

	const [databaseResult, aggregatesResult] = await Promise.all([
		metricsFetch<DatabaseEventsResponse>(fetch, '/metrics/database', {
			params: baseParams,
			headers: ownerHeaders
		}),
		// Get aggregates for database operations only
		metricsFetch<Record<string, unknown>>(fetch, '/metrics/aggregates', {
			params: {
				startTime,
				endTime,
				eventType: 'DATABASE_OPERATION',
				collection: collection || undefined
			},
			headers: ownerHeaders
		})
	]);

	const errors = [databaseResult.error, aggregatesResult.error].filter(
		(err): err is string => Boolean(err)
	);

	const databasePayload = databaseResult.data ?? {};

	return {
		filters: {
			range,
			limit,
			collection,
			startTime: startTime ?? null,
			endTime: endTime ?? null
		},
		events: Array.isArray(databasePayload.events) ? databasePayload.events : [],
		count:
			typeof databasePayload.count === 'number'
				? databasePayload.count
				: Array.isArray(databasePayload.events)
					? databasePayload.events.length
					: 0,
		meta: {
			requestUrl: databaseResult.url,
			status: databaseResult.status
		},
		aggregates: aggregatesResult.data ?? {},
		errors
	};
};

