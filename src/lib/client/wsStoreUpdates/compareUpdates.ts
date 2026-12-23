/**
 * Handles WebSocket events for RSI Compare: merge/remove rows and refetch on member updates.
 */

import {
	compareGuildId,
	applyRsiCompareMemberUpdated,
	applyGuildMemberLeft,
	runCompare
} from '$lib/compare/compareLogic';
import { get } from 'svelte/store';

function norm(payload: Record<string, unknown>, key: string): string | undefined {
	const v = payload[key];
	return v != null ? String(v) : undefined;
}

export function handleRsiCompareMemberUpdated(payload: Record<string, unknown>): void {
	const guildId = norm(payload, 'guildId');
	const action = norm(payload, 'action');
	const rsiMemberId = norm(payload, 'rsiMemberId');
	const discordUserId = norm(payload, 'discordUserId');
	const status = norm(payload, 'status');
	const row = payload.row as Record<string, unknown> | undefined;
	applyRsiCompareMemberUpdated({
		guildId: guildId ?? undefined,
		action: action ?? undefined,
		rsiMemberId: rsiMemberId ?? undefined,
		discordUserId: discordUserId ?? undefined,
		status: status ?? undefined,
		row
	});
}

export function handleGuildMemberUpdated(payload: Record<string, unknown>): void {
	const guildId = norm(payload, 'guildId');
	if (!guildId) return;
	if (get(compareGuildId) !== guildId) return;
	// Fallback: backend couldn't compute a single row (e.g. discord-only user), so refetch the table
	runCompare();
}

export function handleGuildMemberLeft(payload: Record<string, unknown>): void {
	const guildId = norm(payload, 'guildId');
	const userId = norm(payload, 'userId');
	if (!guildId || !userId) return;
	applyGuildMemberLeft(guildId, userId);
}
