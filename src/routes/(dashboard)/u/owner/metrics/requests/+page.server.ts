import type { PageServerLoad } from './$types';
import {
	buildOwnerHeaders,
	getRangeDurationMs,
	metricsFetch,
	parseTimeParam
} from '../api';
import { getApiJWTFromSession } from '$lib/server/jwt';

interface RequestEventsResponse<TEvent = Record<string, unknown>> {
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
	const endpoint = url.searchParams.get('endpoint') ?? '';
	const userId = url.searchParams.get('userId') ?? '';

	const startTimeParam = parseTimeParam(url.searchParams.get('startTime'));
	const endTimeParam = parseTimeParam(url.searchParams.get('endTime'));

	const now = Date.now();
	const rangeDuration = getRangeDurationMs(range);
	const startTime =
		range === 'custom' ? startTimeParam : startTimeParam ?? (rangeDuration ? now - rangeDuration : undefined);
	const endTime = range === 'custom' ? endTimeParam : endTimeParam ?? now;

	const limit = Math.min(Math.max(Number.parseInt(limitParam ?? '', 10) || 250, 1), 1000);

	// Backend supports: startTime, endTime, limit, endpoint, userId (no user or status params)
	const baseParams: Record<string, unknown> = {
		startTime,
		endTime,
		limit,
		endpoint: endpoint || undefined,
		userId: userId || undefined
	};

	// Build headers with JWT token
	const ownerHeaders = {
		...buildOwnerHeaders(session.user.id),
		Authorization: `Bearer ${jwtToken}`
	};

	const [requestsResult, aggregatesResult] = await Promise.all([
		metricsFetch<RequestEventsResponse>(fetch, '/metrics/requests', {
			params: baseParams,
			headers: ownerHeaders
		}),
		// Get aggregates for requests only
		metricsFetch<Record<string, unknown>>(fetch, '/metrics/aggregates', {
			params: {
				startTime,
				endTime,
				eventType: 'REQUEST',
				endpoint: endpoint || undefined
			},
			headers: ownerHeaders
		})
	]);

	const errors = [requestsResult.error, aggregatesResult.error].filter(
		(err): err is string => Boolean(err)
	);

	const requestsPayload = requestsResult.data ?? {};

	return {
		filters: {
			range,
			limit,
			endpoint,
			userId,
			startTime: startTime ?? null,
			endTime: endTime ?? null
		},
		events: Array.isArray(requestsPayload.events) ? requestsPayload.events : [],
		count:
			typeof requestsPayload.count === 'number'
				? requestsPayload.count
				: Array.isArray(requestsPayload.events)
					? requestsPayload.events.length
					: 0,
		meta: {
			requestUrl: requestsResult.url,
			status: requestsResult.status
		},
		aggregates: aggregatesResult.data ?? {},
		errors
	};
};

