import type { PageServerLoad } from './$types';
import {
	buildOwnerHeaders,
	getRangeDurationMs,
	metricsFetch,
	parseTimeParam
} from '../api';
import { getApiJWTFromSession } from '$lib/server/jwt';

interface EndpointsResponse {
	endpoints?: Record<string, unknown>[];
}

export const load: PageServerLoad = async ({ locals, url, fetch }) => {
	const session = await locals.getSession();
	if (!session?.user?.id) {
		throw new Error('Unauthorized');
	}

	const jwtToken = getApiJWTFromSession(session);
	if (!jwtToken) {
		throw new Error('Failed to generate authentication token');
	}

	const range = url.searchParams.get('range') ?? '24h';

	const startTimeParam = parseTimeParam(url.searchParams.get('startTime'));
	const endTimeParam = parseTimeParam(url.searchParams.get('endTime'));

	const now = Date.now();
	const rangeDuration = getRangeDurationMs(range);

	let startTime: number | undefined = undefined;
	let endTime: number | undefined = undefined;

	if (range === 'custom') {
		startTime = startTimeParam;
		endTime = endTimeParam;
	} else if (range === 'all') {
		// All time: do not set startTime/endTime
		startTime = undefined;
		endTime = undefined;
	} else {
		startTime = startTimeParam ?? (rangeDuration ? now - rangeDuration : undefined);
		endTime = endTimeParam ?? now;
	}

	// Only include startTime/endTime if defined
	const baseParams: Record<string, unknown> = {};
	if (startTime !== undefined) baseParams.startTime = startTime;
	if (endTime !== undefined) baseParams.endTime = endTime;

	const ownerHeaders = {
		...buildOwnerHeaders(session.user.id),
		Authorization: `Bearer ${jwtToken}`
	};

	const endpointsResult = await metricsFetch<EndpointsResponse>(fetch, '/metrics/endpoints', {
		params: baseParams,
		headers: ownerHeaders
	});

	return {
		filters: {
			range,
			startTime: startTime ?? null,
			endTime: endTime ?? null
		},
		endpoints: Array.isArray(endpointsResult.data?.endpoints) ? endpointsResult.data.endpoints : [],
		errors: endpointsResult.error ? [endpointsResult.error] : []
	};
};

