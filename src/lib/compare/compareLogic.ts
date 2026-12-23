/**
 * Shared compare logic for RSI Compare (backend compare path).
 * Used by compare/v2. Initialize with initCompareLogic(data) from page load.
 */

import { writable, derived, get } from 'svelte/store';
import type { CompareTableRow, ComparePageData } from './compareTypes';
import { rsiExtensionInstalled } from '$lib/stores/rsiExtension';
import { toastStore } from '$lib/stores/toastStore';
import { kickRsiCompareMember } from '$lib/client/compareRealtime';

const AUTO_FETCH_INTERVAL_MS = 24 * 60 * 60 * 1000;
const CACHE_KEY_PREFIX = 'rsi-compare-cache-';

// Config snapshot (set by init)
let config: {
	serverId: string;
	orgSlug: string;
	rankMappings: Record<string, string>;
	roleMappings: Record<string, string>; // rank name -> Discord role id
	members: any[];
	roles: any[];
	botMember: any;
	inactiveRoleId: string | null;
} = {
	serverId: '',
	orgSlug: '',
	rankMappings: {},
	roleMappings: {},
	members: [],
	roles: [],
	botMember: null,
	inactiveRoleId: null
};

export function initCompareLogic(data: ComparePageData) {
	const serverId = (data.server as any)?.object_id || data.serverId || '';
	const rsiCompareConfig = data.rsiCompareConfig as any;
	config = {
		serverId,
		orgSlug: rsiCompareConfig?.orgSlug ?? '',
		rankMappings: rsiCompareConfig?.rankMappings ?? {},
		roleMappings: rsiCompareConfig?.roleMappings ?? {},
		members: data.members || [],
		roles: data.roles || [],
		botMember: data.botMember ?? null,
		inactiveRoleId: data.inactiveRoleId ?? null
	};
	// Sync timestamps from page data so header shows current values
	compareConfigTimestamps.set({
		storedRosterAt: typeof rsiCompareConfig?.storedRosterAt === 'number' ? rsiCompareConfig.storedRosterAt : null,
		storedHtmlAt: typeof rsiCompareConfig?.storedHtmlAt === 'number' ? rsiCompareConfig.storedHtmlAt : null
	});
	// So guild.member.updated WS events trigger runCompare() for this server even before first run/cache
	compareGuildId.set(serverId || null);
}

// --- State (writable) ---
export const compareRows = writable<any[]>([]);
export const compareSummary = writable<Record<string, number>>({});
export const compareFetching = writable(false);
export const compareError = writable('');

export const searchQuery = writable('');

/** Status filter options (multi-select, all by default). */
export const STATUS_FILTER_OPTIONS = ['perfect', 'role-mismatch', 'name-mismatch', 'rsi-only', 'discord-only'] as const;
/** Org status filter options (multi-select, all by default). */
export const ORG_FILTER_OPTIONS = ['main', 'affiliate'] as const;
/** Visibility filter options (multi-select, all by default). */
export const VISIBILITY_FILTER_OPTIONS = ['visible', 'hidden', 'redacted'] as const;

export const statusFilter = writable<Set<string>>(new Set(STATUS_FILTER_OPTIONS));
export const orgStatusFilter = writable<Set<string>>(new Set(ORG_FILTER_OPTIONS));
export const visibilityFilter = writable<Set<string>>(new Set(VISIBILITY_FILTER_OPTIONS));
export const ignoreInactive = writable(false);
export const sortColumn = writable('name');
export const sortDirection = writable<'asc' | 'desc'>('asc');

/** Single selection: set of row keys. Bulk actions are enabled based on what's selected. */
export const selectedRowKeys = writable<Set<string>>(new Set());

export const setRankLoadingRowKey = writable<string | null>(null);
export const setRankMessage = writable('');
export const kickLoadingRowKey = writable<string | null>(null);
export const kickMessage = writable('');
export const setDiscordRoleLoadingRowKey = writable<string | null>(null);
export const setDiscordRoleMessage = writable('');
export const bulkDiscordRoleUpdating = writable(false);
export const bulkDiscordRoleAddChoice = writable('');
export const bulkRankChoice = writable('');
export const bulkRankUpdating = writable(false);
export const bulkKickUpdating = writable(false);

export const extensionFetching = writable(false);
export const extensionMessage = writable('');
export const autoFetchChecked = writable(false);

export const isUpdatingNicknames = writable(false);
export const updateError = writable('');
export const updateSuccess = writable('');

/** Last run compare timestamp (ms) for this browser/user; set from cache on load and after runCompare success. */
export const lastCompareRunAt = writable<number | null>(null);

/** Config timestamps (from server); updated after run compare, upload, or refetch so header stays current. */
export const compareConfigTimestamps = writable<{
	storedRosterAt: number | null;
	storedHtmlAt: number | null;
}>({ storedRosterAt: null, storedHtmlAt: null });

/** Guild ID for which compareRows are currently loaded; used by WS to apply only relevant events. */
export const compareGuildId = writable<string | null>(null);

/** Ticks every 60s so relative time strings ("X min ago") update without refetching. Set up in page onMount. */
export const relativeTimeTick = writable<number>(Date.now());

// --- Helpers ---
export function normalizeBackendStatus(s: string): string {
	if (s === 'wrong_role') return 'role-mismatch';
	if (s === 'name_mismatch') return 'name-mismatch';
	if (s === 'rsi_only') return 'rsi-only';
	if (s === 'discord_only') return 'discord-only';
	return s ?? 'discord-only';
}

/** Normalize a raw report/API row to CompareTableRow for use in the shared table viewer. */
export function normalizeReportRowToTableRow(row: any): CompareTableRow {
	const status = normalizeBackendStatus(row?.status ?? '');
	const rowType: 'matched' | 'rsi-only' | 'discord-only' =
		status === 'rsi-only' ? 'rsi-only' : status === 'discord-only' ? 'discord-only' : 'matched';
	return {
		type: rowType,
		status,
		rsiMemberId: row?.rsiMemberId ?? null,
		discord:
			row?.discordId || row?.discordName
				? {
						object_id: row.discordId ?? '',
						object_name: row.discordName ?? '',
						global_name: row.discordGlobalName ?? row.discordName ?? '',
						user_name: row.discordGlobalName ?? row.discordName ?? '',
						avatar_url: row.discordAvatarUrl ?? null,
						roleIds: []
					}
				: null,
		rsi:
			row?.rsiHandle || row?.rsiRank
				? {
						handle: row.rsiHandle ?? '',
						rank: row.rsiRank ?? '',
						orgStatus: row.orgStatus,
						visibility: row.visibility,
						memberId: row.rsiMemberId
					}
				: null,
		hasRankRole: false,
		exactMatch: false,
		_backendRaw: {
			discordConfiguredRoleNames: row?.discordConfiguredRoleNames,
			verified: row?.verified,
			reportFlag: row?.reportFlag,
			hasInactiveRole: row?.hasInactiveRole,
			engagementScore: row?.engagementScore,
			suggestedRank: row?.suggestedRank
		}
	};
}

const RSI_RANK_MAP: Record<string, string> = { '1': '6', '2': '5', '3': '4', '4': '3', '5': '2', '6': '1' };

export function getRankIdForName(rankName: string, rankMappings: Record<string, string>): string | null {
	for (const [id, name] of Object.entries(rankMappings)) {
		if (name === rankName) return id;
	}
	return null;
}

/** Stable key for a row; used for single selection. */
export function getRowKey(row: CompareTableRow): string {
	const rsiId = row.rsi?.memberId ?? row.rsiMemberId;
	const discordId = row.discord?.object_id;
	if (rsiId) return `rsi-${rsiId}`;
	if (discordId) return `discord-${discordId}`;
	return `row-${discordId ?? 'x'}-${row.rsi?.handle ?? 'x'}`;
}

const RSI_COMPARE_KICK_ERROR_MAP: Record<string, string> = {
	NOT_AUTHENTICATED: 'Session expired. Reconnect and try again.',
	VALIDATION_ERROR: 'Invalid kick request. Refresh and try again.',
	FORBIDDEN: 'You do not have permission to kick this member.',
	ROLE_HIERARCHY: 'You cannot kick a member with a higher role than yours (Discord role hierarchy).',
	NOT_FOUND: 'Target member or guild not found.',
	APPLY_FAILED: 'Kick could not be applied due to Discord permissions/hierarchy.',
	INTERNAL_ERROR: 'Unexpected error while kicking member.'
};

function resolveWsKickErrorCode(error: unknown): string {
	const code = (error as { code?: unknown } | null)?.code;
	if (typeof code === 'string' && code.trim().length > 0) return code.trim();
	const message =
		typeof (error as { message?: unknown } | null)?.message === 'string'
			? (error as { message: string }).message
			: String(error ?? '');
	const match = message.match(/^([A-Z_]+):/);
	if (match && match[1]) return match[1];
	return 'INTERNAL_ERROR';
}

function getFriendlyWsKickErrorMessage(error: unknown): string {
	const code = resolveWsKickErrorCode(error);
	const message =
		typeof (error as { message?: unknown } | null)?.message === 'string'
			? (error as { message: string }).message
			: '';
	// Prefer explicit role hierarchy message when backend returns FORBIDDEN with this text
	if (code === 'FORBIDDEN' && message.toLowerCase().includes('higher role')) {
		return RSI_COMPARE_KICK_ERROR_MAP.ROLE_HIERARCHY;
	}
	return RSI_COMPARE_KICK_ERROR_MAP[code] ?? RSI_COMPARE_KICK_ERROR_MAP.INTERNAL_ERROR;
}

function memberHasInactiveRole(member: any): boolean {
	if (!config.inactiveRoleId) return false;
	return member?.roleIds?.includes(config.inactiveRoleId) ?? false;
}

type RoleData = { name: string; colorRaw: number; position: number };

function getRoleDataMap(): Map<string, RoleData> {
	return new Map(
		(config.roles || []).map((role: any) => [
			role.object_id,
			{ name: role.object_name, colorRaw: role.colorRaw || 0, position: role.position || 0 }
		])
	);
}

function getBotHighestRolePosition(): number {
	const bot = config.botMember;
	if (!bot?.roleIds || !config.roles) return 0;
	const roleDataMap = getRoleDataMap();
	let maxPosition = 0;
	(bot.roleIds as string[]).forEach((roleId: string) => {
		const role = roleDataMap.get(roleId);
		if (role && role.position > maxPosition) maxPosition = role.position;
	});
	return maxPosition;
}

function getMemberHighestRolePosition(member: any): number {
	if (!member?.roleIds || !config.roles) return 0;
	const roleDataMap = getRoleDataMap();
	let maxPosition = 0;
	(member.roleIds as string[]).forEach((roleId: string) => {
		const role = roleDataMap.get(roleId);
		if (role && role.position > maxPosition) maxPosition = role.position;
	});
	return maxPosition;
}

export function canBotChangeNickname(member: any): boolean {
	if (!config.botMember) return true;
	const memberHighestPosition = getMemberHighestRolePosition(member);
	const botHighest = getBotHighestRolePosition();
	return memberHighestPosition < botHighest;
}

const normalizeSpaces = (str: string) => str.toLowerCase().trim().replace(/\s+/g, ' ');

export function getRoleInfoFromNames(roleNames: string[]): Array<{ name: string; color: string; isRankRole: boolean }> {
	const serverRoles = config.roles || [];
	if (!roleNames?.length || !serverRoles.length) return [];
	const rankRoleNames = new Set(Object.values(config.rankMappings).map((n) => normalizeSpaces(n)));
	const nameToRole = new Map<string, { name: string; color: string; position: number; isRankRole: boolean }>();
	for (const r of serverRoles) {
		const name = r.object_name || '';
		const hexColor = r.colorRaw ? '#' + Number(r.colorRaw).toString(16).padStart(6, '0') : '#99aab5';
		nameToRole.set(normalizeSpaces(name), {
			name,
			color: hexColor,
			position: r.position ?? 0,
			isRankRole: rankRoleNames.has(normalizeSpaces(name))
		});
	}
	const rolesWithData = roleNames
		.map((name) => nameToRole.get(normalizeSpaces(name)))
		.filter((r): r is { name: string; color: string; position: number; isRankRole: boolean } => r != null)
		.sort((a, b) => b.position - a.position);
	return rolesWithData.slice(0, 5).map((r) => ({ name: r.name, color: r.color, isRankRole: r.isRankRole }));
}

/** Resolve Discord role id from role name (for remove role). Uses config.roles. */
export function getRoleIdByName(roleName: string): string | null {
	const serverRoles = config.roles || [];
	const key = normalizeSpaces(roleName);
	for (const r of serverRoles) {
		if (normalizeSpaces(r.object_name || '') === key) return r.object_id || null;
	}
	return null;
}

/** Resolve Discord role id for a suggested rank name using role mappings (rank name -> role id). */
export function getRoleIdForSuggestedRank(suggestedRank: string): string | null {
	if (!suggestedRank?.trim()) return null;
	const roleMappings = config.roleMappings;
	const key = Object.keys(roleMappings).find((k) => normalizeSpaces(k) === normalizeSpaces(suggestedRank));
	return key != null ? roleMappings[key] ?? null : null;
}

// --- Derived: backend table data ---
export const backendTableData = derived(compareRows, ($rows) => {
	return $rows.map((row: any) => {
		const status = normalizeBackendStatus(row.status);
		const rowType: 'matched' | 'rsi-only' | 'discord-only' =
			status === 'rsi-only' ? 'rsi-only' : status === 'discord-only' ? 'discord-only' : 'matched';
		return {
			type: rowType,
			status,
			rsiMemberId: row.rsiMemberId ?? null,
			discord:
				row.discordId || row.discordName
					? {
							object_id: row.discordId,
							object_name: row.discordName,
							global_name: row.discordGlobalName ?? row.discordName,
							user_name: row.discordGlobalName ?? row.discordName,
							avatar_url: row.discordAvatarUrl ?? null,
							roleIds: []
						}
					: null,
			rsi:
				row.rsiHandle || row.rsiRank
					? {
							handle: row.rsiHandle,
							rank: row.rsiRank,
							orgStatus: row.orgStatus,
							visibility: row.visibility,
							memberId: row.rsiMemberId
						}
					: null,
			hasRankRole: false,
			exactMatch: false,
			_backendRaw: {
				discordConfiguredRoleNames: row.discordConfiguredRoleNames,
				verified: row.verified,
				reportFlag: row.reportFlag,
				hasInactiveRole: row.hasInactiveRole,
				engagementScore: row.engagementScore,
				suggestedRank: row.suggestedRank
			}
		};
	}) as CompareTableRow[];
});

// When we only use backend compare, unified = backend (use backendTableData directly to avoid stale reads)
export const unifiedTableData = backendTableData;

// Filtered and sorted (depends on backendTableData so table body updates when compare loads)
export const filteredAndSortedData = derived(
	[
		backendTableData,
		searchQuery,
		statusFilter,
		orgStatusFilter,
		visibilityFilter,
		ignoreInactive,
		sortColumn,
		sortDirection
	],
	([$backend, $search, $status, $org, $vis, $ignoreInactive, $sortCol, $sortDir]) => {
		return $backend
			.filter((row) => {
				if ($ignoreInactive) {
					if (row._backendRaw?.hasInactiveRole === true) return false;
					if (row.discord && memberHasInactiveRole(row.discord)) return false;
				}
				if (!$status.has(row.status)) return false;
				if (row.rsi?.orgStatus != null && row.rsi.orgStatus !== '' && !$org.has(row.rsi.orgStatus)) return false;
				if (row.rsi?.visibility != null && row.rsi.visibility !== '' && !$vis.has(row.rsi.visibility)) return false;
				if ($search) {
					const q = $search.toLowerCase();
					const discordName = row.discord?.object_name?.toLowerCase() || '';
					const discordUser = (row.discord?.global_name || row.discord?.user_name)?.toLowerCase() || '';
					const rsiHandle = row.rsi?.handle?.toLowerCase() || '';
					const rsiRank = row.rsi?.rank?.toLowerCase() || '';
					if (
						!discordName.includes(q) &&
						!discordUser.includes(q) &&
						!rsiHandle.includes(q) &&
						!rsiRank.includes(q)
					)
						return false;
				}
				return true;
			})
			.sort((a, b) => {
				let aVal: string, bVal: string;
				if ($sortCol === 'name') {
					aVal = (a.discord?.object_name || a.rsi?.handle || '').toLowerCase();
					bVal = (b.discord?.object_name || b.rsi?.handle || '').toLowerCase();
				} else if ($sortCol === 'status') {
					aVal = a.status;
					bVal = b.status;
				} else if ($sortCol === 'rsi-rank') {
					aVal = (a.rsi?.rank || '').toLowerCase();
					bVal = (b.rsi?.rank || '').toLowerCase();
				} else {
					return 0;
				}
				const comparison = aVal.localeCompare(bVal);
				return $sortDir === 'asc' ? comparison : -comparison;
			});
	}
);

// Counts
export const unifiedPerfectCount = derived(backendTableData, ($b) => $b.filter((r) => r.status === 'perfect').length);
export const unifiedRoleMismatchCount = derived(
	backendTableData,
	($b) => $b.filter((r) => r.status === 'role-mismatch').length
);
export const unifiedNameMismatchCount = derived(
	backendTableData,
	($b) => $b.filter((r) => r.status === 'name-mismatch').length
);
export const unifiedRsiOnlyCount = derived(backendTableData, ($b) => $b.filter((r) => r.status === 'rsi-only').length);
export const unifiedDiscordOnlyCount = derived(
	backendTableData,
	($b) => $b.filter((r) => r.status === 'discord-only').length
);
export const unifiedTotalCount = derived(
	[unifiedPerfectCount, unifiedRoleMismatchCount, unifiedNameMismatchCount, unifiedRsiOnlyCount, unifiedDiscordOnlyCount],
	([$p, $r, $n, $ro, $d]) => $p + $r + $n + $ro + $d
);

export const sortedRankEntries = derived(compareRows, () => {
	const rankMappings = config.rankMappings;
	return Object.entries(rankMappings).sort(([a], [b]) => Number(a) - Number(b));
});

/** [roleId, roleName] for Discord roles in RSI Compare roleMappings (for Set Discord role dropdown). */
export const sortedRoleEntriesForSetDiscordRole = derived(compareRows, () => {
	const roleMappings = config.roleMappings;
	const roles = config.roles || [];
	const roleIds = new Set(Object.values(roleMappings).filter(Boolean));
	return roles
		.filter((r: any) => roleIds.has(r.object_id))
		.map((r: any) => [r.object_id, r.object_name || r.object_id] as [string, string])
		.sort(([, a], [, b]) => (a || '').localeCompare(b || ''));
});

export const showSelectionColumn = derived(compareRows, ($rows) => $rows.length > 0);

/** Whether the set-rank dropdown is available (extension + org + rank mappings). */
export const canSetRankOnRsi = derived(
	[compareRows, rsiExtensionInstalled],
	([$rows, $ext]) =>
		$rows.length > 0 &&
		!!config.orgSlug &&
		Object.keys(config.rankMappings).length > 0 &&
		$ext === true
);

export const rowsWithWrongRankCount = derived(filteredAndSortedData, ($data) =>
	$data.filter(
		(r) =>
			r.rsi?.memberId &&
			r._backendRaw?.suggestedRank &&
			r.rsi.rank !== r._backendRaw.suggestedRank
	).length
);

/** Selected rows (from filtered data) for use in bulk actions. */
function getSelectedRows(): CompareTableRow[] {
	const data = get(filteredAndSortedData);
	const keys = get(selectedRowKeys);
	return data.filter((row) => keys.has(getRowKey(row)));
}

export const selectedCount = derived(selectedRowKeys, ($k) => $k.size);

/** Number of selected rows that have RSI and can get rank set. */
export const selectedSetRankCount = derived(
	[filteredAndSortedData, selectedRowKeys],
	([$data, $keys]) => $data.filter((r) => $keys.has(getRowKey(r)) && r.rsi?.memberId).length
);

/** Number of selected rows that are RSI-only (can be kicked). */
export const selectedKickCount = derived(
	[filteredAndSortedData, selectedRowKeys],
	([$data, $keys]) =>
		$data.filter((r) => $keys.has(getRowKey(r)) && r.status === 'rsi-only' && r.rsi?.memberId).length
);

/** Number of selected rows that are Discord-only with discord id (can be kicked via WS). */
export const selectedDiscordOnlyKickCount = derived(
	[filteredAndSortedData, selectedRowKeys],
	([$data, $keys]) =>
		$data.filter(
			(r) =>
				$keys.has(getRowKey(r)) &&
				r.status === 'discord-only' &&
				r.discord?.object_id
		).length
);

/** Number of selected rows that have a suggested rank and current RSI rank differs (for "Set to suggested" in bulk bar). */
export const selectedSuggestedRankCount = derived(
	[filteredAndSortedData, selectedRowKeys],
	([$data, $keys]) =>
		$data.filter(
			(r) =>
				$keys.has(getRowKey(r)) &&
				r.rsi?.memberId &&
				r._backendRaw?.suggestedRank &&
				r.rsi.rank !== r._backendRaw.suggestedRank
		).length
);

/** Number of selected rows that have Discord + bot can manage (for bulk add Discord role). */
export const selectedDiscordRoleAddCount = derived(
	[filteredAndSortedData, selectedRowKeys],
	([$data, $keys]) =>
		$data.filter((r) => $keys.has(getRowKey(r)) && r.discord && canBotChangeNickname(r.discord)).length
);

/** Number of selected rows that have suggestedRank and (can set RSI to suggested or can set Discord role to suggested) for combined bulk action. */
export const selectedSetRankAndDiscordToSuggestedCount = derived(
	[filteredAndSortedData, selectedRowKeys],
	([$data, $keys]) => {
		let n = 0;
		$data.forEach((row) => {
			if (!$keys.has(getRowKey(row))) return;
			const suggested = row._backendRaw?.suggestedRank?.trim();
			if (!suggested) return;
			const canRsi = row.rsi?.memberId && getRankIdForName(suggested, config.rankMappings);
			const canDiscord =
				row.discord &&
				canBotChangeNickname(row.discord) &&
				getRoleIdForSuggestedRank(suggested);
			if (canRsi || canDiscord) n++;
		});
		return n;
	}
);

/** Stub: remove-role UI was removed; always 0 so any lingering template reference compiles. */
export const selectedDiscordRoleRemoveCount = derived(
	[filteredAndSortedData, selectedRowKeys],
	() => 0
);

/** Number of selected rows that have suggestedRank, Discord, bot can manage, and a role mapping for that rank (for bulk "Set Discord role to suggested"). */
export const selectedSetDiscordRoleToSuggestedCount = derived(
	[filteredAndSortedData, selectedRowKeys],
	([$data, $keys]) => {
		let n = 0;
		$data.forEach((row) => {
			if (!$keys.has(getRowKey(row))) return;
			if (!row.discord || !canBotChangeNickname(row.discord)) return;
			const suggested = row._backendRaw?.suggestedRank;
			if (!suggested?.trim()) return;
			if (getRoleIdForSuggestedRank(suggested)) n++;
		});
		return n;
	}
);

/** Number of selected rows that can have nickname updated (name-mismatch, both sides, bot can change). */
export const selectedNicknameCount = derived(
	[filteredAndSortedData, selectedRowKeys],
	([$data, $keys]) => {
		let n = 0;
		$data.forEach((row) => {
			if (!$keys.has(getRowKey(row))) return;
			if (row.discord && row.rsi && row.status === 'name-mismatch' && canBotChangeNickname(row.discord)) n++;
		});
		return n;
	}
);

export const nicknameUpdateMap = derived(
	[filteredAndSortedData, selectedRowKeys],
	([$data, $keys]) => {
		const map: Record<string, string> = {};
		$data.forEach((row) => {
			if (
				row.discord &&
				row.rsi &&
				$keys.has(getRowKey(row)) &&
				canBotChangeNickname(row.discord)
			) {
				map[row.discord.object_id] = row.rsi.handle;
			}
		});
		return map;
	}
);

export const blockedByRoleCount = derived(
	[filteredAndSortedData, selectedRowKeys],
	([$data, $keys]) => {
		let count = 0;
		$data.forEach((row) => {
			if (
				row.discord &&
				row.rsi &&
				$keys.has(getRowKey(row)) &&
				!canBotChangeNickname(row.discord)
			)
				count++;
		});
		return count;
	}
);

// --- Actions ---
export function toggleSort(column: string) {
	const current = get(sortColumn);
	if (current === column) {
		sortDirection.update((d) => (d === 'asc' ? 'desc' : 'asc'));
	} else {
		sortColumn.set(column);
		sortDirection.set('asc');
	}
}

export function toggleRowSelection(key: string) {
	selectedRowKeys.update((s) => {
		const next = new Set(s);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		return next;
	});
}

export function toggleSelectAllRows() {
	const data = get(filteredAndSortedData);
	const keys = new Set(data.map((r) => getRowKey(r)));
	const sel = get(selectedRowKeys);
	if (sel.size >= keys.size) {
		selectedRowKeys.set(new Set());
	} else {
		selectedRowKeys.set(new Set(keys));
	}
}

export function clearSelection() {
	selectedRowKeys.set(new Set());
}

export async function runCompare() {
	const serverId = config.serverId;
	if (!serverId || get(compareFetching)) return;
	compareFetching.set(true);
	compareError.set('');
	try {
		const res = await fetch(`/api/compare/compare?guild=${encodeURIComponent(serverId)}`);
		const json = await res.json();
		if (!res.ok) throw new Error(json?.error || 'Failed to run compare');
		const rows = json?.data?.rows ?? [];
		const summary = json?.data?.summary ?? {};
		compareRows.set(rows);
		compareSummary.set(summary);
		const now = Date.now();
		lastCompareRunAt.set(now);
		compareGuildId.set(serverId);
		saveCompareCache(serverId, rows, summary, now);
		// Update timestamps from server so "Roster updated" / "HTML uploaded" stay current
		const data = json?.data;
		if (data && (typeof data.storedRosterAt === 'number' || typeof data.storedHtmlAt === 'number')) {
			compareConfigTimestamps.update((t) => ({
				storedRosterAt: typeof data.storedRosterAt === 'number' ? data.storedRosterAt : t.storedRosterAt,
				storedHtmlAt: typeof data.storedHtmlAt === 'number' ? data.storedHtmlAt : t.storedHtmlAt
			}));
		}
	} catch (e: any) {
		compareError.set(e?.message || 'Compare failed');
		compareRows.set([]);
		compareSummary.set({});
	} finally {
		compareFetching.set(false);
	}
}

function getCacheKey(serverId: string): string {
	return CACHE_KEY_PREFIX + serverId;
}

function saveCompareCache(serverId: string, rows: any[], summary: Record<string, number>, runAt: number): void {
	if (typeof window === 'undefined') return;
	try {
		const key = getCacheKey(serverId);
		window.localStorage.setItem(key, JSON.stringify({ rows, summary, lastRunAt: runAt }));
	} catch {
		// ignore quota / private mode
	}
}

/** Load cached compare data for this server; call after initCompareLogic when in browser. */
export function loadCompareCache(serverId: string): boolean {
	if (typeof window === 'undefined' || !serverId) return false;
	try {
		const key = getCacheKey(serverId);
		const raw = window.localStorage.getItem(key);
		if (!raw) return false;
		const data = JSON.parse(raw) as { rows?: any[]; summary?: Record<string, number>; lastRunAt?: number };
		if (!data || !Array.isArray(data.rows)) return false;
		compareRows.set(data.rows);
		compareSummary.set(data.summary ?? {});
		if (typeof data.lastRunAt === 'number') lastCompareRunAt.set(data.lastRunAt);
		compareGuildId.set(serverId);
		return true;
	} catch {
		return false;
	}
}

/** Notify backend of an RSI action so it can update the stored computed roster (fire-and-forget). Include discordUserId when available for status recompute and WS. */
function notifyBackendRsiAction(
	serverId: string,
	action: 'set_rank' | 'kick',
	memberId: string,
	rank?: string,
	discordUserId?: string | null
): void {
	if (!serverId || !memberId) return;
	const body: Record<string, string> = { action, memberId };
	if (action === 'set_rank' && rank) body.rank = rank;
	if (discordUserId) body.discordUserId = discordUserId;
	fetch(`/api/compare/action?guild=${encodeURIComponent(serverId)}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	})
		.then(async (res) => {
			if (!res.ok) return;
			const json = await res.json().catch(() => null);
			const data = json?.data ?? json;
			const row = data?.row;
			const status = data?.status;
			if (row && typeof status === 'string') {
				compareRows.update((rows) =>
					rows.map((r: any) =>
						r.rsiMemberId === memberId ? { ...r, ...row, status } : r
					)
				);
				persistCompareCache();
			}
		})
		.catch(() => {});
}

const PERSIST_DEBOUNCE_MS = 200;
let persistCompareCacheTimeout: ReturnType<typeof setTimeout> | null = null;

function flushCompareCache(): void {
	persistCompareCacheTimeout = null;
	const serverId = config.serverId;
	const runAt = get(lastCompareRunAt);
	if (!serverId || runAt == null) return;
	saveCompareCache(serverId, get(compareRows), get(compareSummary), runAt);
}

/** Persist current compare rows/summary to cache. Debounced so rapid WS/updates don't hammer localStorage. */
export function persistCompareCache(): void {
	if (typeof window === 'undefined') return;
	if (persistCompareCacheTimeout != null) clearTimeout(persistCompareCacheTimeout);
	persistCompareCacheTimeout = setTimeout(flushCompareCache, PERSIST_DEBOUNCE_MS);
}

/** Apply rsi_compare.member.updated WS event: merge row or remove row. Only applies if payload.guildId matches current compare guild. */
export function applyRsiCompareMemberUpdated(payload: {
	guildId?: string;
	action?: string;
	rsiMemberId?: string;
	discordUserId?: string;
	status?: string;
	row?: Record<string, unknown>;
}): void {
	const currentGuild = get(compareGuildId);
	if (!currentGuild || payload.guildId !== currentGuild) return;
	const action = payload.action;
	const rsiMemberId = payload.rsiMemberId;
	const discordUserId = payload.discordUserId;
	const row = payload.row;
	const status = payload.status;
	if (action === 'kick' || action === 'removed') {
		compareRows.update((rows) =>
			rows.filter(
				(r: any) => r.rsiMemberId !== rsiMemberId && r.discordId !== discordUserId
			)
		);
		persistCompareCache();
		return;
	}
	if (row && typeof status === 'string') {
		compareRows.update((rows) =>
			rows.map((r: any) => {
				if (r.rsiMemberId !== rsiMemberId && r.discordId !== discordUserId) return r;
				const merged = { ...r, ...row, status } as any;
				// Single-row payload doesn't include suggestedRank; keep from previous full run
				if ((merged.suggestedRank == null || merged.suggestedRank === '') && r.suggestedRank != null && r.suggestedRank !== '') {
					merged.suggestedRank = r.suggestedRank;
				}
				return merged;
			})
		);
		persistCompareCache();
	}
}

/** Apply guild.member.left WS event: remove row for that userId. Only applies if guildId matches current compare guild. */
export function applyGuildMemberLeft(guildId: string, userId: string): void {
	const currentGuild = get(compareGuildId);
	if (!currentGuild || guildId !== currentGuild) return;
	compareRows.update((rows) => rows.filter((r: any) => r.discordId !== userId));
	persistCompareCache();
}

/** Refetch config timestamps from server (e.g. after extension upload). */
export async function refetchCompareConfigTimestamps(serverId: string): Promise<void> {
	if (!serverId || typeof window === 'undefined') return;
	try {
		const res = await fetch(`/api/compare/config?guild=${encodeURIComponent(serverId)}`);
		const json = await res.json();
		if (!res.ok || !json?.data) return;
		const d = json.data as { storedRosterAt?: number; storedHtmlAt?: number };
		compareConfigTimestamps.update((t) => ({
			storedRosterAt: typeof d.storedRosterAt === 'number' ? d.storedRosterAt : t.storedRosterAt,
			storedHtmlAt: typeof d.storedHtmlAt === 'number' ? d.storedHtmlAt : t.storedHtmlAt
		}));
	} catch {
		// ignore
	}
}

function listenForExtensionResult() {
	if (typeof window === 'undefined') return;
	const serverId = config.serverId;
	const handler = (event: MessageEvent) => {
		if (event.data?.type !== 'COOLBOT_RSI_FETCH_RESULT') return;
		window.removeEventListener('message', handler);
		rsiExtensionInstalled.set(true);
		extensionMessage.set(event.data.ok ? 'RSI admin roster uploaded successfully.' : (event.data.error || 'Upload failed.'));
		setTimeout(() => extensionMessage.set(''), 6000);
		if (event.data.ok && serverId) refetchCompareConfigTimestamps(serverId);
	};
	window.addEventListener('message', handler);
	setTimeout(() => window.removeEventListener('message', handler), 120000);
}

export async function fetchAdminHtmlFromExtension() {
	if (typeof window === 'undefined') return;
	const serverId = config.serverId;
	const orgSlug = config.orgSlug;
	if (!serverId || !orgSlug?.trim()) {
		extensionMessage.set('Set org slug in Config first.');
		return;
	}
	extensionFetching.set(true);
	extensionMessage.set('');
	try {
		const res = await fetch(`/api/compare/upload-token?guild=${encodeURIComponent(serverId)}`);
		const json = await res.json();
		if (!res.ok) throw new Error(json?.error || 'Failed to get upload token');
		const d = json.data;
		if (!d?.token) throw new Error('No token in response');
		window.postMessage(
			{ type: 'COOLBOT_RSI_FETCH', token: d.token, guildId: d.guildId, orgSlug: d.orgSlug, apiBaseUrl: d.apiBaseUrl },
			'*'
		);
		extensionMessage.set('Request sent to extension. It will open RSI admin members and upload the roster.');
		setTimeout(() => extensionMessage.set(''), 8000);
		listenForExtensionResult();
	} catch (e: any) {
		extensionMessage.set(e?.message || 'Extension fetch failed');
	} finally {
		extensionFetching.set(false);
	}
}

export function checkAutoFetch() {
	if (typeof window === 'undefined') return;
	if (get(autoFetchChecked) || !config.serverId || !config.orgSlug?.trim()) return;
	autoFetchChecked.set(true);
	const handler = (event: MessageEvent) => {
		if (event.data?.type !== 'COOLBOT_RSI_LAST_RUN') return;
		window.removeEventListener('message', handler);
		rsiExtensionInstalled.set(true);
		const lastRunAt = event.data?.lastRunAt ?? null;
		const now = Date.now();
		if (lastRunAt == null || now - lastRunAt > AUTO_FETCH_INTERVAL_MS) {
			fetchAdminHtmlFromExtension();
		}
	};
	window.addEventListener('message', handler);
	setTimeout(() => window.removeEventListener('message', handler), 5000);
	window.postMessage({ type: 'COOLBOT_RSI_GET_LAST_RUN' }, '*');
}

/** When bulkMode is true, skips per-row loading indicator (used by bulk set rank). */
export function setRankOnRsi(
	row: { rsi?: { memberId?: string } | null; status?: string; discord?: { object_id?: string } | null; discordId?: string },
	rankId: string,
	bulkMode = false
): Promise<boolean> {
	if (typeof window === 'undefined') return Promise.resolve(false);
	if (get(rsiExtensionInstalled) !== true) return Promise.resolve(false);
	const memberId = row.rsi?.memberId;
	const orgSlug = config.orgSlug;
	if (!memberId || !orgSlug) return Promise.resolve(false);
	const key = `${memberId}`;
	if (!bulkMode) {
		setRankLoadingRowKey.set(key);
		setRankMessage.set('');
	}
	const rankMappings = config.rankMappings;
	const rankNum = Number(rankId);
	const oneBased = rankNum >= 0 && rankNum <= 5 ? rankNum + 1 : rankNum;
	const rankForApi = RSI_RANK_MAP[String(oneBased)] ?? rankId;
	const newRankDisplayName = rankMappings[rankId];
	// Optimistic update: show new rank immediately so the row doesn't feel stuck while the extension runs
	if (newRankDisplayName) {
		compareRows.update((rows) => {
			if (rows.length === 0) return rows;
			return rows.map((r: any) =>
				r.rsiMemberId === memberId
					? { ...r, rsiRank: newRankDisplayName, status: r.status === 'wrong_role' || r.status === 'role-mismatch' ? 'perfect' : r.status }
					: r
			);
		});
		persistCompareCache();
	}

	return new Promise((resolve) => {
		const handler = (event: MessageEvent) => {
			if (event.data?.type !== 'COOLBOT_RSI_SET_RANK_RESULT') return;
			window.removeEventListener('message', handler);
			if (!bulkMode) setRankLoadingRowKey.set(null);
			if (event.data.ok) {
				if (!bulkMode) setRankMessage.set('Rank updated on RSI.');
				// Ensure final state (in case backend returns different status)
				compareRows.update((rows) => {
					if (rows.length === 0 || !newRankDisplayName) return rows;
					return rows.map((r: any) =>
						r.rsiMemberId === memberId
							? { ...r, rsiRank: newRankDisplayName, status: r.status === 'role-mismatch' ? 'perfect' : r.status }
							: r
					);
				});
				persistCompareCache();
				const discordUserId = row.discord?.object_id ?? row.discordId ?? null;
				notifyBackendRsiAction(config.serverId, 'set_rank', memberId, newRankDisplayName, discordUserId);
				resolve(true);
			} else {
				// Revert optimistic update on failure
				if (newRankDisplayName) {
					const oldRank = row.rsi?.rank;
					compareRows.update((rows) =>
						rows.map((r: any) =>
							r.rsiMemberId === memberId ? { ...r, rsiRank: oldRank, status: row.status } : r
						)
					);
					persistCompareCache();
				}
				if (!bulkMode) setRankMessage.set(event.data.error || 'Set rank failed.');
				resolve(false);
			}
			if (!bulkMode) setTimeout(() => setRankMessage.set(''), 5000);
		};
		window.addEventListener('message', handler);
		setTimeout(() => {
			window.removeEventListener('message', handler);
			if (get(setRankLoadingRowKey) === key) {
				setRankLoadingRowKey.set(null);
				// Revert on timeout
				if (newRankDisplayName) {
					const oldRank = row.rsi?.rank;
					compareRows.update((rows) =>
						rows.map((r: any) =>
							r.rsiMemberId === memberId ? { ...r, rsiRank: oldRank, status: row.status } : r
						)
					);
					persistCompareCache();
				}
				resolve(false);
			}
		}, 15000);
		window.postMessage({ type: 'COOLBOT_RSI_SET_RANK', orgSlug, memberId, rank: rankForApi }, '*');
	});
}

export function kickFromRsi(row: { rsi?: { memberId?: string } | null }): Promise<boolean> {
	if (typeof window === 'undefined') return Promise.resolve(false);
	if (get(rsiExtensionInstalled) !== true) return Promise.resolve(false);
	const memberId = row.rsi?.memberId;
	const orgSlug = config.orgSlug;
	if (!memberId || !orgSlug) return Promise.resolve(false);
	const key = `kick-${memberId}`;
	kickLoadingRowKey.set(key);
	kickMessage.set('');
	return new Promise((resolve) => {
		const handler = (event: MessageEvent) => {
			if (event.data?.type !== 'COOLBOT_RSI_KICK_RESULT') return;
			window.removeEventListener('message', handler);
			kickLoadingRowKey.set(null);
			if (event.data.ok) {
				kickMessage.set('Kicked from RSI org.');
				compareRows.update((rows) => rows.filter((r: any) => r.rsiMemberId !== memberId));
				persistCompareCache();
				const discordUserId = row.discord?.object_id ?? row.discordId ?? null;
				notifyBackendRsiAction(config.serverId, 'kick', memberId, undefined, discordUserId);
				resolve(true);
			} else {
				kickMessage.set(event.data.error || 'Kick failed.');
				resolve(false);
			}
			setTimeout(() => kickMessage.set(''), 5000);
		};
		window.addEventListener('message', handler);
		setTimeout(() => {
			window.removeEventListener('message', handler);
			if (get(kickLoadingRowKey) === key) kickLoadingRowKey.set(null);
			resolve(false);
		}, 15000);
		window.postMessage({ type: 'COOLBOT_RSI_KICK', orgSlug, memberId }, '*');
	});
}

export async function kickDiscordOnlyMember(row: CompareTableRow): Promise<boolean> {
	if (typeof window === 'undefined') return false;

	const guildId = config.serverId;
	const discordUserId = row.discord?.object_id;
	const rsiMemberId = row.rsiMemberId ?? row.rsi?.memberId;
	
	if (!guildId || !discordUserId) {
		const invalidMessage = RSI_COMPARE_KICK_ERROR_MAP.VALIDATION_ERROR;
		kickMessage.set(invalidMessage);
		toastStore.show(invalidMessage, 'error');
		setTimeout(() => kickMessage.set(''), 5000);
		return false;
	}

	const targetName = row.discord?.object_name || row.discord?.global_name || discordUserId;
	const key = `ws-kick-${discordUserId}`;
	kickLoadingRowKey.set(key);
	kickMessage.set('');

	try {
		const { data } = await kickRsiCompareMember({
			guildId,
			discordUserId,
			rsiMemberId: rsiMemberId || undefined
		});
		kickMessage.set('Kick applied. Waiting for realtime row update...');
		const rsiInfo = rsiMemberId
			? ` Removed from RSI cache: ${data.removedFromRsiRoster ? 'yes' : 'no'}.`
			: '';
		toastStore.show(`Kicked ${targetName}.${rsiInfo}`, 'success');
		if (data.alreadyMissingFromRsiRoster) {
			toastStore.show('Member was already missing from RSI cache.', 'info');
		}
		setTimeout(() => kickMessage.set(''), 5000);
		return true;
	} catch (error) {
		const code = resolveWsKickErrorCode(error);
		const message = getFriendlyWsKickErrorMessage(error);
		console.warn('[RSI Compare] Discord kick failure', {
			guildId,
			rsiMemberId,
			discordUserId,
			code,
			error
		});
		kickMessage.set(message);
		toastStore.show(message, 'error');
		setTimeout(() => kickMessage.set(''), 5000);
		return false;
	} finally {
		if (get(kickLoadingRowKey) === key) {
			kickLoadingRowKey.set(null);
		}
	}
}

/** Delay between each RSI API call in bulk to avoid hitting RSI rate limits. */
const BULK_RSI_DELAY_MS = 500;

export async function bulkSetRankOnRsi(rankId: string) {
	const rows = getSelectedRows().filter((r) => r.rsi?.memberId);
	if (rows.length === 0) return;
	bulkRankUpdating.set(true);
	setRankMessage.set(`Updating ${rows.length} member(s)…`);
	let ok = 0;
	let fail = 0;
	for (let i = 0; i < rows.length; i++) {
		if (i > 0) await new Promise((r) => setTimeout(r, BULK_RSI_DELAY_MS));
		const success = await setRankOnRsi(rows[i], rankId, true);
		if (success) ok++;
		else fail++;
	}
	clearSelection();
	bulkRankUpdating.set(false);
	setRankMessage.set(
		ok > 0 ? `Updated ${ok} rank(s) on RSI.` + (fail > 0 ? ` ${fail} failed.` : '') : `Set rank failed for all.`
	);
	setTimeout(() => setRankMessage.set(''), 5000);
}

export async function bulkKickFromRsi() {
	const rows = getSelectedRows().filter((r) => r.status === 'rsi-only' && r.rsi?.memberId);
	if (rows.length === 0) return;
	bulkKickUpdating.set(true);
	kickMessage.set(`Kicking ${rows.length} member(s)…`);
	let ok = 0;
	let fail = 0;
	for (let i = 0; i < rows.length; i++) {
		if (i > 0) await new Promise((r) => setTimeout(r, BULK_RSI_DELAY_MS));
		const success = await kickFromRsi(rows[i]);
		if (success) ok++;
		else fail++;
	}
	clearSelection();
	bulkKickUpdating.set(false);
	kickMessage.set(ok > 0 ? `Kicked ${ok} from RSI.` + (fail > 0 ? ` ${fail} failed.` : '') : `Kick failed for all.`);
	setTimeout(() => kickMessage.set(''), 5000);
}

export async function bulkKickDiscordOnly() {
	const rows = getSelectedRows().filter(
		(r) => r.status === 'discord-only' && r.discord?.object_id
	);
	if (rows.length === 0) return;
	bulkKickUpdating.set(true);
	kickMessage.set(`Kicking ${rows.length} member(s) from Discord…`);
	let ok = 0;
	let fail = 0;
	for (let i = 0; i < rows.length; i++) {
		if (i > 0) await new Promise((r) => setTimeout(r, BULK_RSI_DELAY_MS));
		const success = await kickDiscordOnlyMember(rows[i]);
		if (success) ok++;
		else fail++;
	}
	clearSelection();
	bulkKickUpdating.set(false);
	kickMessage.set(
		ok > 0 ? `Kicked ${ok} from Discord.` + (fail > 0 ? ` ${fail} failed.` : '') : `Kick failed for all.`
	);
	setTimeout(() => kickMessage.set(''), 5000);
}

/** Set selected rows (with wrong rank) to their suggested rank. Used from bulk action bar. */
export async function bulkSetSuggestedRankOnRsiForSelected() {
	const rowsToFix = getSelectedRows().filter(
		(r: any) =>
			r.rsi?.memberId && r._backendRaw?.suggestedRank && r.rsi.rank !== r._backendRaw.suggestedRank
	);
	if (rowsToFix.length === 0) return;
	bulkRankUpdating.set(true);
	setRankMessage.set(`Setting ${rowsToFix.length} to suggested rank…`);
	let ok = 0;
	let fail = 0;
	const rankMappings = config.rankMappings;
	for (let i = 0; i < rowsToFix.length; i++) {
		if (i > 0) await new Promise((r) => setTimeout(r, BULK_RSI_DELAY_MS));
		const row = rowsToFix[i];
		const suggested = row._backendRaw?.suggestedRank;
		const rankId = suggested != null ? getRankIdForName(suggested, rankMappings) : null;
		if (rankId) {
			const success = await setRankOnRsi(row, rankId, true);
			if (success) ok++;
			else fail++;
		} else fail++;
	}
	clearSelection();
	bulkRankUpdating.set(false);
	setRankMessage.set(
		ok > 0 ? `Updated ${ok} to suggested rank.` + (fail > 0 ? ` ${fail} failed.` : '') : `Set rank failed.`
	);
	setTimeout(() => setRankMessage.set(''), 4000);
}

/** Set Discord role (add/remove/set) for a member. Use 'set' for rank roles so member has only one. When bulkMode is true, skips per-row loading. */
export async function setDiscordRole(
	row: { discord?: { object_id: string } | null; rsi?: { memberId?: string } | null; _backendRaw?: { discordConfiguredRoleNames?: string[] } },
	roleId: string,
	action: 'add' | 'remove' | 'set',
	bulkMode = false
): Promise<boolean> {
	const discordUserId = row.discord?.object_id;
	if (!discordUserId || !config.serverId) return false;
	const roleEntries = get(sortedRoleEntriesForSetDiscordRole);
	const roleName = roleEntries.find(([id]) => id === roleId)?.[1];
	const rankRoleIds = new Set(Object.values(config.roleMappings).filter(Boolean));
	const isRankRole = rankRoleIds.has(roleId);
	// Backend: "add" for a rank role becomes set (only one rank role); send "set" so backend clears others
	const apiAction = action === 'set' || (action === 'add' && isRankRole) ? 'set' : action;
	const key = `discord-role-${discordUserId}`;
	if (!bulkMode) {
		setDiscordRoleLoadingRowKey.set(key);
		setDiscordRoleMessage.set('');
	}

	// Snapshot current row for revert on failure
	let previousRow: any = null;
	compareRows.update((rows) => {
		const r = rows.find((x: any) => x.discordId === discordUserId);
		if (r) previousRow = { ...r };
		return rows;
	});

	// Optimistic update: for set/rank add replace any rank roles with this one; for add (non-rank) append; for remove drop this role
	const rankRoleNames = new Set(roleEntries.filter(([id]) => rankRoleIds.has(id)).map(([, n]) => normalizeSpaces(n)));
	if (roleName) {
		compareRows.update((rows) =>
			rows.map((r: any) => {
				if (r.discordId !== discordUserId) return r;
				const names = r.discordConfiguredRoleNames ?? [];
				if (apiAction === 'set' || (action === 'add' && isRankRole)) {
					// Only one rank role: remove any existing rank role names, add this one
					const withoutRank = names.filter((n: string) => !rankRoleNames.has(normalizeSpaces(n)));
					return { ...r, discordConfiguredRoleNames: [...withoutRank, roleName] };
				}
				if (action === 'add') {
					if (names.some((n: string) => normalizeSpaces(n) === normalizeSpaces(roleName))) return r;
					return { ...r, discordConfiguredRoleNames: [...names, roleName] };
				}
				return {
					...r,
					discordConfiguredRoleNames: names.filter((n: string) => normalizeSpaces(n) !== normalizeSpaces(roleName))
				};
			})
		);
		persistCompareCache();
	}

	try {
		const res = await fetch(
			`/api/compare/set-discord-role?guild=${encodeURIComponent(config.serverId)}`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ userId: discordUserId, roleId, action: apiAction })
			}
		);
		const json = await res.json().catch(() => null);
		if (!res.ok) {
			if (previousRow) {
				compareRows.update((rows) =>
					rows.map((r: any) => (r.discordId === discordUserId ? previousRow : r))
				);
				persistCompareCache();
			}
			const errMsg = (json?.error as string) || (json?.message as string) || 'Set role failed';
			const roleHierarchyMsg =
				res.status === 403 && errMsg.toLowerCase().includes('higher role')
					? 'You cannot set or remove roles for a member with a higher role than yours (Discord role hierarchy).'
					: errMsg;
			if (!bulkMode) setDiscordRoleMessage.set(roleHierarchyMsg);
			return false;
		}
		const data = json?.data ?? json;
		const updatedRow = data?.row;
		const status = data?.status;
		if (updatedRow && typeof status === 'string') {
			const rsiMemberId = row.rsi?.memberId;
			compareRows.update((rows) =>
				rows.map((r: any) =>
					r.rsiMemberId === rsiMemberId || r.discordId === discordUserId
						? { ...r, ...updatedRow, status }
						: r
				)
			);
			persistCompareCache();
		}
		if (!bulkMode) {
			setDiscordRoleMessage.set(apiAction === 'set' ? 'Role set.' : action === 'add' ? 'Role added.' : 'Role removed.');
			setTimeout(() => setDiscordRoleMessage.set(''), 3000);
		}
		return true;
	} catch (e: any) {
		if (previousRow) {
			compareRows.update((rows) =>
				rows.map((r: any) => (r.discordId === discordUserId ? previousRow : r))
			);
			persistCompareCache();
		}
		if (!bulkMode) setDiscordRoleMessage.set(e?.message || 'Set role failed');
		return false;
	} finally {
		if (!bulkMode) setDiscordRoleLoadingRowKey.set(null);
	}
}

/** Bulk add a Discord role to all selected members (who have Discord and bot can manage). Runs all requests in parallel for snappy updates. */
export async function bulkAddDiscordRole(roleId: string) {
	const rows = getSelectedRows().filter((r) => r.discord && canBotChangeNickname(r.discord));
	if (rows.length === 0) return;
	bulkDiscordRoleUpdating.set(true);
	setDiscordRoleMessage.set(`Adding role to ${rows.length} member(s)…`);
	const results = await Promise.allSettled(rows.map((row) => setDiscordRole(row, roleId, 'add', true)));
	const ok = results.filter((r) => r.status === 'fulfilled' && r.value).length;
	const fail = results.length - ok;
	clearSelection();
	bulkDiscordRoleUpdating.set(false);
	setDiscordRoleMessage.set(
		ok > 0 ? `Added role to ${ok} member(s).` + (fail > 0 ? ` ${fail} failed.` : '') : 'Add role failed.'
	);
	setTimeout(() => setDiscordRoleMessage.set(''), 4000);
}

/** Bulk set Discord role to suggested rank for all selected members (using role mappings). Runs in parallel. */
export async function bulkSetDiscordRoleToSuggested() {
	const rows = getSelectedRows().filter(
		(r) =>
			r.discord &&
			canBotChangeNickname(r.discord) &&
			r._backendRaw?.suggestedRank?.trim()
	);
	const withRoleId = rows
		.map((row) => {
			const roleId = getRoleIdForSuggestedRank(row._backendRaw?.suggestedRank ?? '');
			return roleId ? { row, roleId } : null;
		})
		.filter((x): x is { row: any; roleId: string } => x != null);
	if (withRoleId.length === 0) return;
	bulkDiscordRoleUpdating.set(true);
	setDiscordRoleMessage.set(`Setting Discord role to suggested for ${withRoleId.length} member(s)…`);
	const results = await Promise.allSettled(
		withRoleId.map(({ row, roleId }) => setDiscordRole(row, roleId, 'set', true))
	);
	const ok = results.filter((r) => r.status === 'fulfilled' && r.value).length;
	const fail = results.length - ok;
	clearSelection();
	bulkDiscordRoleUpdating.set(false);
	setDiscordRoleMessage.set(
		ok > 0
			? `Set Discord role to suggested for ${ok} member(s).` + (fail > 0 ? ` ${fail} failed.` : '')
			: 'Set role failed.'
	);
	setTimeout(() => setDiscordRoleMessage.set(''), 4000);
}

/** Bulk set both RSI rank and Discord role to suggested. Processes rows sequentially with delay to avoid RSI rate limits. */
export async function bulkSetRankAndDiscordToSuggested() {
	const rows = getSelectedRows().filter((r) => r._backendRaw?.suggestedRank?.trim());
	if (rows.length === 0) return;
	const rankMappings = config.rankMappings;
	bulkRankUpdating.set(true);
	bulkDiscordRoleUpdating.set(true);
	setRankMessage.set(`Setting rank and Discord role to suggested for ${rows.length}…`);
	setDiscordRoleMessage.set('');
	let rsiOk = 0,
		discordOk = 0;
	for (let i = 0; i < rows.length; i++) {
		if (i > 0) await new Promise((r) => setTimeout(r, BULK_RSI_DELAY_MS));
		const row = rows[i];
		const suggested = row._backendRaw?.suggestedRank ?? '';
		const rankId = getRankIdForName(suggested, rankMappings) ?? null;
		const roleId = getRoleIdForSuggestedRank(suggested);
		const [rsiResult, discordResult] = await Promise.all([
			row.rsi?.memberId && rankId ? setRankOnRsi(row, rankId, true) : Promise.resolve(false),
			row.discord && canBotChangeNickname(row.discord) && roleId
				? setDiscordRole(row, roleId, 'set', true)
				: Promise.resolve(false)
		]);
		if (rsiResult) rsiOk++;
		if (discordResult) discordOk++;
	}
	clearSelection();
	bulkRankUpdating.set(false);
	bulkDiscordRoleUpdating.set(false);
	const msg = [rsiOk > 0 && `RSI: ${rsiOk}`, discordOk > 0 && `Discord: ${discordOk}`].filter(Boolean).join('; ');
	setRankMessage.set(msg ? `Set to suggested: ${msg}.` : 'No updates applied.');
	setTimeout(() => setRankMessage.set(''), 4000);
}

export async function bulkUpdateNicknames(serverIdForApi: string) {
	const map = get(nicknameUpdateMap);
	if (Object.keys(map).length === 0) return;
	isUpdatingNicknames.set(true);
	updateError.set('');
	updateSuccess.set('');
	try {
		const res = await fetch(`/api/bulk-nicknames?guild=${encodeURIComponent(serverIdForApi)}`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(map)
		});
		const result = await res.json().catch(() => ({}));
		if (!res.ok) {
			const msg = result?.message || result?.error || 'Failed to update nicknames';
			throw new Error(typeof msg === 'string' ? msg : msg?.message || 'Failed to update nicknames');
		}
		if (result?.success) {
			const successCount = result.data?.successCount ?? 0;
			const failureCount = result.data?.failureCount ?? 0;
			updateSuccess.set(
				`Successfully updated ${successCount} nickname(s).` + (failureCount > 0 ? ` ${failureCount} failed.` : '')
			);
			clearSelection();
			setTimeout(() => updateSuccess.set(''), 5000);
		} else {
			updateError.set(result?.message || result?.error || 'Failed to update nicknames');
		}
	} catch (e: any) {
		updateError.set(e?.message || 'Failed to update nicknames. Please try again.');
	} finally {
		isUpdatingNicknames.set(false);
	}
}

// Export config getters for v2 page (e.g. serverRoles for getRoleInfoFromNames)
export function getConfig() {
	return config;
}
