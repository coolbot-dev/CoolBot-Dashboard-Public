import type { CcuListing, CcuShipPickNeeded } from './ccuTypes';

/**
 * Heuristic + fuzzy ship-name matching for CSV ↔ runtime catalog.
 * Keep heuristic rules aligned with {@code ShipCatalogResolver} in CoolBot {@code CcuService.java}.
 */

/** NBSP / narrow no-break space → normal space so Mk-I patterns match RSI exports. */
function normalizeShipNameSpaces(s: string): string {
	return s
		.replace(/\u00a0/g, ' ')
		.replace(/\u202f/g, ' ')
		.replace(/\u2007/g, ' ')
		.replace(/\u2009/g, ' ')
		.trim();
}

/** Lowercase, collapsed spaces — used for fuzzy distance. */
function normalizeKey(s: string): string {
	return normalizeShipNameSpaces(s)
		.toLowerCase()
		.replace(/\s+/g, ' ')
		.trim();
}

export function generateShipNameVariants(raw: string): string[] {
	const t = normalizeShipNameSpaces(raw.trim());
	if (!t) return [];
	const collapsed = t.replace(/\s+/g, ' ').trim();
	const out = new Set<string>([t, collapsed]);

	const stripTrailingStarlifter = (s: string) => s.replace(/\s+Starlifter\s*$/i, '').trim();
	const stripped = stripTrailingStarlifter(t);
	if (stripped && stripped !== t) {
		out.add(stripped);
		out.add(stripped.replace(/\s+/g, ' ').trim());
	}

	/** Trailing Mk I / Mk 1 (end-of-string); avoids \\b-after-final-letter edge cases. */
	const stripTrailingMk1 = (s: string) =>
		s
			.replace(/\s+Mk\.?\s*[I1]\s*$/gi, '')
			.replace(/\s+/g, ' ')
			.trim();
	const noTrailMk = stripTrailingMk1(t);
	if (noTrailMk && noTrailMk !== collapsed) out.add(noTrailMk);

	const stripMk = (s: string) =>
		s
			.replace(/\bMk\.?\s*I\b/gi, '')
			.replace(/\bMk\.?\s*1\b/gi, '')
			.replace(/\bMk\.?\s*II\b/gi, '')
			.replace(/\s+/g, ' ')
			.trim();
	const noMk = stripMk(t);
	if (noMk && noMk !== collapsed) out.add(noMk);
	const noMkFromTrail = stripMk(noTrailMk);
	if (noMkFromTrail && noMkFromTrail !== noTrailMk && noMkFromTrail !== collapsed) out.add(noMkFromTrail);

	return [...out].filter(Boolean);
}

/** Map lower(name) → canonical name from catalog. */
export function buildLowercaseShipIndex(catalogNames: readonly string[]): Map<string, string> {
	const m = new Map<string, string>();
	for (const n of catalogNames) {
		const t = n.trim();
		if (!t) continue;
		m.set(t.toLowerCase(), t);
	}
	return m;
}

function uniqueSingle(hits: string[]): string | null {
	const u = [...new Set(hits)];
	return u.length === 1 ? u[0]! : null;
}

/**
 * e.g. "M50" → "M50 Interceptor", "Mercury" → "Mercury Star Runner" when only one catalog row matches.
 */
function uniquePrefixCatalogMatch(raw: string, catalogNames: readonly string[]): string | null {
	const key = normalizeKey(raw);
	if (key.length < 2) return null;
	const hits: string[] = [];
	for (const name of catalogNames) {
		const t = name.trim();
		if (!t) continue;
		const nk = normalizeKey(t);
		if (nk === key || nk.startsWith(`${key} `) || nk.startsWith(`${key}-`)) hits.push(t);
	}
	return uniqueSingle(hits);
}

/**
 * When the CSV uses a distinctive substring (e.g. "hornet heartseeker") that appears in exactly one catalog name.
 * Min length avoids weak matches like "hornet".
 */
function uniqueContainingCatalogMatch(key: string, catalogNames: readonly string[]): string | null {
	if (key.length < 10) return null;
	const hits: string[] = [];
	for (const name of catalogNames) {
		const t = name.trim();
		if (!t) continue;
		const nk = normalizeKey(t);
		if (!nk || nk.length < key.length) continue;
		if (nk.includes(key)) hits.push(t);
	}
	return uniqueSingle(hits);
}

function levenshtein(a: string, b: string): number {
	if (a === b) return 0;
	const m = a.length;
	const n = b.length;
	if (m === 0) return n;
	if (n === 0) return m;
	let prev = new Array<number>(n + 1);
	let cur = new Array<number>(n + 1);
	for (let j = 0; j <= n; j += 1) prev[j] = j;
	for (let i = 1; i <= m; i += 1) {
		cur[0] = i;
		const ca = a.charCodeAt(i - 1);
		for (let j = 1; j <= n; j += 1) {
			const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
			cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
		}
		[cur, prev] = [prev, cur];
	}
	return prev[n];
}

function containsLoose(a: string, b: string): boolean {
	return a.includes(b) || b.includes(a);
}

/**
 * Best catalog name by normalized Levenshtein similarity, with containment bonus.
 * Returns null when nothing clears the bar or the best match is ambiguous.
 */
export function fuzzyBestShipMatch(raw: string, catalogNames: readonly string[]): string | null {
	const key = normalizeKey(raw);
	if (key.length < 3) return null;

	type Row = { name: string; nk: string; dist: number; score: number };
	const rows: Row[] = [];

	for (const name of catalogNames) {
		const t = name.trim();
		if (!t) continue;
		const nk = normalizeKey(t);
		if (!nk) continue;
		const lenDiff = Math.abs(key.length - nk.length);
		if (lenDiff > Math.max(key.length, nk.length) * 0.55 && Math.max(key.length, nk.length) > 14) {
			continue;
		}
		const dist = levenshtein(key, nk);
		const maxLen = Math.max(key.length, nk.length, 1);
		let score = 1 - dist / maxLen;
		if (containsLoose(key, nk) && Math.min(key.length, nk.length) >= 10) {
			score += 0.045;
		}
		rows.push({ name: t, nk, dist, score });
	}

	if (rows.length === 0) return null;

	rows.sort((a, b) => b.score - a.score || a.dist - b.dist);
	const best = rows[0];
	const second = rows[1];

	if (best.score < 0.82) return null;
	if (best.dist > Math.max(2, Math.floor(Math.max(key.length, best.nk.length) * 0.28))) return null;

	if (second && second.score >= 0.82 && best.score - second.score < 0.028) {
		return null;
	}

	return best.name;
}

/**
 * Resolve to a catalog display name: exact/variant, unique prefix, unique substring, then fuzzy.
 */
export function resolveShipNameForCatalog(
	raw: string,
	lowerToCanon: Map<string, string>,
	catalogNames?: readonly string[]
): string | null {
	const trimmed = normalizeShipNameSpaces(raw.trim());
	if (!trimmed) return null;
	for (const cand of generateShipNameVariants(trimmed)) {
		const hit = lowerToCanon.get(cand.toLowerCase());
		if (hit) return hit;
	}
	if (!catalogNames?.length) return null;

	const variantSet = [trimmed, ...generateShipNameVariants(trimmed)];
	const seen = new Set<string>();
	for (const cand of variantSet) {
		const c = cand.trim();
		if (!c || seen.has(c)) continue;
		seen.add(c);
		const pref = uniquePrefixCatalogMatch(c, catalogNames);
		if (pref) return pref;
		const sub = uniqueContainingCatalogMatch(normalizeKey(c), catalogNames);
		if (sub) return sub;
	}

	return fuzzyBestShipMatch(trimmed, catalogNames);
}

export type ShipAliasApplyResult = {
	rows: CcuListing[];
	shipPicksNeeded: CcuShipPickNeeded[];
};

/**
 * Rewrites {@link CcuListing.from} / {@link CcuListing.to} to catalog casing when auto-match succeeds;
 * otherwise leaves the CSV value and records {@link CcuShipPickNeeded}.
 */
export function applyShipCatalogAliasesToRows(
	rows: CcuListing[],
	catalogNames: readonly string[]
): ShipAliasApplyResult {
	if (!catalogNames.length) return { rows, shipPicksNeeded: [] };
	const lowerToCanon = buildLowercaseShipIndex(catalogNames);
	const shipPicksNeeded: CcuShipPickNeeded[] = [];
	const out = rows.map((row, idx) => {
		const nf = resolveShipNameForCatalog(row.from, lowerToCanon, catalogNames);
		const nt = resolveShipNameForCatalog(row.to, lowerToCanon, catalogNames);
		let from = row.from;
		let to = row.to;
		let id = row.id;
		if (nf) from = nf;
		if (nt) to = nt;
		if (!nf && row.from.trim()) {
			shipPicksNeeded.push({ rowIndex: idx, field: 'from', csvValue: row.from });
		}
		if (!nt && row.to.trim()) {
			shipPicksNeeded.push({ rowIndex: idx, field: 'to', csvValue: row.to });
		}
		if ((nf && nf !== row.from) || (nt && nt !== row.to)) {
			const m = id.match(/:(\d+)$/);
			if (id.includes('->') && m) {
				id = `${from}->${to}:${m[1]}`;
			}
		}
		return { ...row, from, to, id };
	});
	return { rows: out, shipPicksNeeded };
}
