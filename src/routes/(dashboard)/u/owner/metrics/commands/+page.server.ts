import type { PageServerLoad } from './$types';
import {
	buildOwnerHeaders,
	getRangeDurationMs,
	metricsFetch,
	parseTimeParam
} from '../api';
import { getApiJWTFromSession } from '$lib/server/jwt';

interface CommandEventsResponse<TEvent = Record<string, unknown>> {
	events?: TEvent[];
	count?: number;
	limit?: number;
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
	const limitParam = url.searchParams.get('limit');
	const commandName = url.searchParams.get('commandName') ?? '';
	const userId = url.searchParams.get('userId') ?? '';
	const guildId = url.searchParams.get('guildId') ?? '';

	const startTimeParam = parseTimeParam(url.searchParams.get('startTime'));
	const endTimeParam = parseTimeParam(url.searchParams.get('endTime'));

	const now = Date.now();
	const rangeDuration = getRangeDurationMs(range);
	const startTime =
		range === 'custom' ? startTimeParam : startTimeParam ?? (rangeDuration ? now - rangeDuration : undefined);
	const endTime = range === 'custom' ? endTimeParam : endTimeParam ?? now;

	const limit = Math.min(Math.max(Number.parseInt(limitParam ?? '', 10) || 250, 1), 1000);

	// Backend supports: startTime, endTime, limit, commandName, userId, guildId (no user param)
	const baseParams: Record<string, unknown> = {
		startTime,
		endTime,
		limit,
		commandName: commandName || undefined,
		userId: userId || undefined,
		guildId: guildId || undefined
	};

	const ownerHeaders = {
		...buildOwnerHeaders(session.user.id),
		Authorization: `Bearer ${jwtToken}`
	};

	const [commandsResult, aggregatesResult] = await Promise.all([
		metricsFetch<CommandEventsResponse>(fetch, '/metrics/commands', {
			params: baseParams,
			headers: ownerHeaders
		}),
		// Get aggregates for commands only
		metricsFetch<Record<string, unknown>>(fetch, '/metrics/aggregates', {
			params: {
				startTime,
				endTime,
				eventType: 'COMMAND',
				commandName: commandName || undefined
			},
			headers: ownerHeaders
		})
	]);

	const errors = [commandsResult.error, aggregatesResult.error].filter(
		(err): err is string => Boolean(err)
	);

	const commandsPayload = commandsResult.data ?? {};

	return {
		filters: {
			range,
			limit,
			commandName,
			userId,
			guildId,
			startTime: startTime ?? null,
			endTime: endTime ?? null
		},
		events: Array.isArray(commandsPayload.events) ? commandsPayload.events : [],
		count:
			typeof commandsPayload.count === 'number'
				? commandsPayload.count
				: Array.isArray(commandsPayload.events)
					? commandsPayload.events.length
					: 0,
		aggregates: aggregatesResult.data ?? {},
		errors
	};
};

