import type {
	CcuCommunityFeed,
	CcuListing,
	CcuPricingPolicy,
	CcuShipCatalogPayload,
	CcuUploadDraft,
	CcuUploadRequest,
	CcuUserListingProfile
} from './ccuTypes';
import { applyShipCatalogAliasesToRows } from './ccuShipNameResolve';

const CCU_HEADERS = [
	'count',
	'from',
	'to',
	'insurance',
	'fromMsrp',
	'toMsrp',
	'pledge',
	'saving',
	'title'
] as const;

type CcuHeader = (typeof CCU_HEADERS)[number];

export const DEFAULT_PRICING_POLICY: CcuPricingPolicy = {
	pledgeCutoffUsd: 15,
	baseFeeLowUsd: 1,
	baseFeeHighUsd: 2,
	savingsThresholds: [
		{ maxSavingInclusive: 20, rate: 0.1 },
		{ maxSavingInclusive: Number.POSITIVE_INFINITY, rate: 0.15 }
	],
	roundToHalfDollar: true
};

const FETCH_ERR_MAX = 1200;

function truncateFetchErr(s: string): string {
	if (s.length <= FETCH_ERR_MAX) return s;
	return `${s.slice(0, FETCH_ERR_MAX)}…`;
}

/** Pull a human-readable message from JSON error bodies (dashboard proxy or upstream CoolBot). */
function extractApiErrorMessage(body: unknown, fallback: string): string {
	if (body == null || typeof body !== 'object') return fallback;
	const rec = body as Record<string, unknown>;
	const err = rec.error;
	if (typeof err === 'string') {
		const t = err.trim();
		if (t.startsWith('{')) {
			try {
				const nested = JSON.parse(t) as unknown;
				const inner = extractApiErrorMessage(nested, '');
				if (inner) return truncateFetchErr(inner);
			} catch {
				/* keep outer string */
			}
		}
		return truncateFetchErr(t || fallback);
	}
	if (err && typeof err === 'object') {
		const msg = (err as Record<string, unknown>).message;
		if (typeof msg === 'string' && msg.trim()) return truncateFetchErr(msg.trim());
	}
	if (typeof rec.message === 'string' && rec.message.trim()) return truncateFetchErr(rec.message.trim());
	return fallback;
}

async function parseJsonBody(response: Response): Promise<unknown> {
	try {
		return await response.json();
	} catch {
		return null;
	}
}

function parseCsvLine(line: string): string[] {
	const out: string[] = [];
	let cur = '';
	let i = 0;
	let inQuotes = false;

	while (i < line.length) {
		const ch = line[i];
		if (ch === '"') {
			if (inQuotes && line[i + 1] === '"') {
				cur += '"';
				i += 2;
				continue;
			}
			inQuotes = !inQuotes;
			i += 1;
			continue;
		}
		if (ch === ',' && !inQuotes) {
			out.push(cur);
			cur = '';
			i += 1;
			continue;
		}
		cur += ch;
		i += 1;
	}
	out.push(cur);
	return out;
}

function parseNumber(raw: string, fallback = 0): number {
	const n = Number(raw.trim());
	return Number.isFinite(n) ? n : fallback;
}

function toListing(row: Record<string, string>, idx: number): CcuListing {
	const from = row.from?.trim() ?? '';
	const to = row.to?.trim() ?? '';
	const id = `${from}->${to}:${idx + 1}`;
	return {
		id,
		count: Math.max(1, parseNumber(row.count, 1)),
		from,
		to,
		insurance: row.insurance?.trim() ? row.insurance.trim() : null,
		fromMsrp: parseNumber(row.fromMsrp),
		toMsrp: parseNumber(row.toMsrp),
		pledge: parseNumber(row.pledge),
		saving: parseNumber(row.saving),
		title: row.title?.trim() || `Upgrade - ${from} to ${to}`
	};
}

export function parseCcuCsv(text: string, sourceFileName: string): CcuUploadDraft {
	const lines = text
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean);
	if (lines.length === 0) {
		throw new Error('The CSV file appears to be empty.');
	}

	const rawHeaders = parseCsvLine(lines[0]).map((h) => h.replace(/^"|"$/g, '').trim());
	const normalizedHeaderIndex = new Map<string, number>();
	rawHeaders.forEach((header, idx) => normalizedHeaderIndex.set(header, idx));

	const missing = CCU_HEADERS.filter((header) => !normalizedHeaderIndex.has(header));
	if (missing.length > 0) {
		throw new Error(`CSV is missing required columns: ${missing.join(', ')}`);
	}

	const warnings: string[] = [];
	const rows: CcuListing[] = [];

	for (let i = 1; i < lines.length; i += 1) {
		const values = parseCsvLine(lines[i]);
		const rowRecord: Record<CcuHeader, string> = {
			count: '',
			from: '',
			to: '',
			insurance: '',
			fromMsrp: '',
			toMsrp: '',
			pledge: '',
			saving: '',
			title: ''
		};

		for (const header of CCU_HEADERS) {
			const index = normalizedHeaderIndex.get(header);
			rowRecord[header] = index == null ? '' : (values[index] ?? '').replace(/^"|"$/g, '').trim();
		}

		if (!rowRecord.from || !rowRecord.to) {
			warnings.push(`Skipped line ${i + 1}: missing from/to ship name.`);
			continue;
		}
		rows.push(toListing(rowRecord, i - 1));
	}

	if (rows.length === 0) {
		throw new Error('No valid CCU rows were parsed from this CSV.');
	}

	return {
		rows,
		warnings,
		sourceFileName,
		parsedAt: new Date().toISOString()
	};
}

/**
 * Parse CCU CSV entirely in the browser, then normalize `from` / `to` against the ship catalog
 * (heuristic aliases + fuzzy match). When {@code catalogShipNames} is empty or omitted, behavior matches {@link parseCcuCsv}.
 */
export function parseCcuCsvForUpload(
	text: string,
	sourceFileName: string,
	catalogShipNames?: readonly string[] | null
): CcuUploadDraft {
	const draft = parseCcuCsv(text, sourceFileName);
	const names = (catalogShipNames ?? []).map((s) => s.trim()).filter(Boolean);
	if (names.length === 0) return draft;
	const { rows, shipPicksNeeded } = applyShipCatalogAliasesToRows(draft.rows, names);
	return {
		...draft,
		rows,
		warnings: [...draft.warnings],
		shipPicksNeeded: shipPicksNeeded.length > 0 ? shipPicksNeeded : undefined
	};
}

/** CCU “saving” vs melt: upgrade value step minus pledge, i.e. (to MSRP − from MSRP) − pledge. */
export function computeSavingFromMsrpAndPledge(fromMsrp: number, toMsrp: number, pledge: number): number {
	return toMsrp - fromMsrp - pledge;
}

export function computePurchaseFromPolicy(pledge: number, saving: number, policy: CcuPricingPolicy): number {
	const base = pledge <= policy.pledgeCutoffUsd ? policy.baseFeeLowUsd : policy.baseFeeHighUsd;
	let share = 0;
	if (saving > 0) {
		const sorted = [...policy.savingsThresholds].sort((a, b) => a.maxSavingInclusive - b.maxSavingInclusive);
		const selected = sorted.find((t) => saving <= t.maxSavingInclusive) ?? sorted[sorted.length - 1];
		share = Math.ceil(saving * (selected?.rate ?? 0));
	}
	const raw = pledge + base + share;
	if (!policy.roundToHalfDollar) return raw;
	return Math.round(raw * 2) / 2;
}

export async function fetchCommunityFeed(options: {
	scope: 'public' | 'servers' | 'mine';
	serverIds?: string[];
	includeOfficial?: boolean;
}): Promise<CcuCommunityFeed> {
	const params = new URLSearchParams({
		scope: options.scope,
		includeOfficial: options.includeOfficial ? '1' : '0'
	});
	for (const serverId of options.serverIds ?? []) {
		params.append('serverId', serverId);
	}
	const response = await fetch(`/api/ccus/community?${params.toString()}`);
	if (!response.ok) throw new Error('Failed to load CCU community listings.');
	const raw = await response.json();
	return normalizeCommunityFeed(raw);
}

function normalizeCommunityFeed(raw: Record<string, unknown>): CcuCommunityFeed {
	const listings = (raw.listings ?? []) as CcuCommunityFeed['listings'];
	const availableServers = ((raw.availableServers ?? []) as Record<string, unknown>[]).map((s) => ({
		serverId: String(s.serverId ?? ''),
		serverName: String(s.serverName ?? s.name ?? ''),
		iconUrl: (s.iconUrl as string | null) ?? null,
		serverListingEnabled:
			typeof s.serverListingEnabled === 'boolean' ? s.serverListingEnabled : Boolean(s.listingEnabled),
		userHasListingInServer: Boolean(s.userHasListingInServer),
		memberCount: typeof s.memberCount === 'number' ? s.memberCount : undefined
	}));
	const viewerDiscord =
		typeof raw.viewerDiscordUserId === 'string' && raw.viewerDiscordUserId.trim()
			? raw.viewerDiscordUserId.trim()
			: null;
	return {
		listings,
		total: typeof raw.total === 'number' ? raw.total : listings.length,
		availableServers,
		viewerDiscordUserId: viewerDiscord
	};
}

export async function uploadCcuCatalog(
	payload: CcuUploadRequest
): Promise<{ uploadId: string; listingCount?: number; skippedCount?: number }> {
	const response = await fetch('/api/ccus/uploads', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(payload)
	});
	const body = await parseJsonBody(response);
	if (!response.ok) {
		throw new Error(
			extractApiErrorMessage(body, `Upload failed (HTTP ${response.status}).`)
		);
	}
	return body as { uploadId: string; listingCount?: number; skippedCount?: number };
}

export async function savePricingPolicy(policy: CcuPricingPolicy): Promise<{ updatedAt: string }> {
	const response = await fetch('/api/ccus/pricing', {
		method: 'PUT',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ pricingPolicy: policy })
	});
	const body = await parseJsonBody(response);
	if (!response.ok) {
		throw new Error(
			extractApiErrorMessage(body, `Could not save pricing policy (HTTP ${response.status}).`)
		);
	}
	return body as { updatedAt: string };
}

export async function setServerListingVisibility(serverId: string, enabled: boolean): Promise<{ updatedAt: string }> {
	const response = await fetch(`/api/ccus/server-visibility/${encodeURIComponent(serverId)}`, {
		method: 'PUT',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ enabled })
	});
	if (!response.ok) throw new Error('Could not update server listing visibility.');
	return response.json();
}

export async function fetchShipCatalog(): Promise<CcuShipCatalogPayload> {
	const response = await fetch('/api/ccus/ship-catalog');
	if (!response.ok) throw new Error('Failed to load ship catalog.');
	const raw = (await response.json()) as Partial<CcuShipCatalogPayload> | null;
	if (!raw || typeof raw !== 'object') {
		return { ships: [], enforced: false };
	}
	return {
		ships: Array.isArray(raw.ships) ? raw.ships : [],
		enforced: Boolean(raw.enforced)
	};
}

export async function upsertShipCatalog(entries: Array<Record<string, unknown>>): Promise<{ upserted: number }> {
	const response = await fetch('/api/ccus/ship-catalog', {
		method: 'PUT',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ entries })
	});
	if (!response.ok) throw new Error('Ship catalog update failed (bot owner access required on API).');
	return response.json();
}

export async function deleteShipCatalogShip(name: string): Promise<void> {
	const params = new URLSearchParams({ name });
	const response = await fetch(`/api/ccus/ship-catalog?${params.toString()}`, { method: 'DELETE' });
	if (!response.ok) throw new Error('Could not delete ship catalog entry.');
}

export async function createListing(body: Record<string, unknown>): Promise<{ listingId: string }> {
	const response = await fetch('/api/ccus/listings', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
	const parsed = await parseJsonBody(response);
	if (!response.ok) {
		throw new Error(
			extractApiErrorMessage(parsed, `Could not create listing (HTTP ${response.status}).`)
		);
	}
	return parsed as { listingId: string };
}

export async function patchListing(
	listingId: string,
	body: {
		purchaseUsdOverride?: number | null;
		title?: string;
		count?: number;
		visibility?: 'public' | 'server';
		serverIds?: string[];
		pledge?: number;
		saving?: number;
		fromMsrp?: number;
		toMsrp?: number;
	}
): Promise<void> {
	const response = await fetch(`/api/ccus/listings/${encodeURIComponent(listingId)}`, {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
	const parsed = await parseJsonBody(response);
	if (!response.ok) {
		throw new Error(
			extractApiErrorMessage(parsed, `Could not update listing (HTTP ${response.status}).`)
		);
	}
}

export async function deleteListing(listingId: string): Promise<void> {
	const response = await fetch(`/api/ccus/listings/${encodeURIComponent(listingId)}`, {
		method: 'DELETE'
	});
	const parsed = await parseJsonBody(response);
	if (!response.ok) {
		throw new Error(
			extractApiErrorMessage(parsed, `Could not delete listing (HTTP ${response.status}).`)
		);
	}
}
