import { CCU_IMAGE_BY_TO_SHIP } from './ccuExtras';
import type { CcuShipCatalogEntry } from './ccuTypes';

export type ParseObservationDeckOptions = {
	/** When true (default), fill empty imageUrl from {@link CCU_IMAGE_BY_TO_SHIP} when names match. */
	fillFromCcuImageMap?: boolean;
};

/** Canonical hero image URLs on Observation Deck (same files as saved HTML, served from odeck.space). */
export const ODECK_SHIP_IMAGE_BASE = 'https://odeck.space/ships';

function decodeHtmlEntities(s: string): string {
	return s
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>');
}

function basenameFromSrc(src: string): string {
	const t = src.replace(/^\.\//, '').trim();
	const parts = t.split(/[/\\]/);
	return (parts[parts.length - 1] ?? t).trim();
}

function slugToDisplayName(slug: string): string {
	try {
		slug = decodeURIComponent(slug);
	} catch {
		/* keep */
	}
	return slug
		.split('-')
		.filter(Boolean)
		.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
		.join(' ')
		.replace(/\bMk\b/g, 'Mk');
}

/**
 * Observation Deck serves ship hero images at `https://odeck.space/ships/{filename}` (e.g. `misc_freelancer_01.webp`),
 * matching the basenames in saved-page relative `src` paths.
 */
function resolveOdeckShipImageUrl(rawSrc: string): string {
	const src = rawSrc.trim();
	if (!src) return '';
	if (/^https?:\/\//i.test(src)) return src;
	const file = basenameFromSrc(src);
	if (!file) return '';
	// Filenames from exports are ASCII; encode for safety.
	const safe = encodeURIComponent(file).replace(/%2F/g, '/');
	return `${ODECK_SHIP_IMAGE_BASE}/${safe}`;
}

/** Fill missing images from static CCU map (exact ship name keys). */
export function fillShipCatalogImagesFromCcuMap(entries: CcuShipCatalogEntry[]): void {
	const map = CCU_IMAGE_BY_TO_SHIP as Record<string, string | undefined>;
	for (const e of entries) {
		if (e.imageUrl?.trim()) continue;
		const hit = map[e.name];
		if (hit) e.imageUrl = hit;
	}
}

/**
 * Parse a saved "Observation Deck" page (odeck.space) HTML export: ship cards use
 * `https://odeck.space/ships/{slug}` links and a following hero `<img src="…">`.
 * Relative image paths are rewritten to `https://odeck.space/ships/{basename}` (live CDN).
 * Works offline without DOMParser. Deduplicates by slug.
 */
export function parseObservationDeckShipListHtml(
	html: string,
	options?: ParseObservationDeckOptions
): CcuShipCatalogEntry[] {
	const fillMap = options?.fillFromCcuImageMap !== false;

	const needles = ['https://odeck.space/ships/', 'https://www.odeck.space/ships/'];
	const bySlug = new Map<string, CcuShipCatalogEntry>();

	let scan = 0;
	while (scan < html.length) {
		let bestPos = -1;
		let needle = '';
		for (const n of needles) {
			const p = html.indexOf(n, scan);
			if (p >= 0 && (bestPos < 0 || p < bestPos)) {
				bestPos = p;
				needle = n;
			}
		}
		if (bestPos < 0) break;

		let i = bestPos + needle.length;
		const rest = html.slice(i);
		const q = rest.indexOf('"');
		if (q < 0) {
			scan = i + 1;
			continue;
		}
		let slug = rest.slice(0, q).replace(/^\/+/, '').replace(/\/+$/, '');
		try {
			slug = decodeURIComponent(slug);
		} catch {
			/* keep */
		}
		if (!slug) {
			scan = i + q;
			continue;
		}

		const anchorClose = rest.indexOf('</a>');
		const segment = rest.slice(0, anchorClose >= 0 ? anchorClose : 4000);
		const imgPos = segment.indexOf('<img');
		if (imgPos < 0) {
			scan = i + q;
			continue;
		}
		const imgChunk = segment.slice(imgPos, imgPos + 1200);
		const srcM = imgChunk.match(/\bsrc="([^"]*)"/);
		const altM = imgChunk.match(/\balt="([^"]*)"/);
		const rawSrc = srcM?.[1] ?? '';
		const alt = decodeHtmlEntities(altM?.[1] ?? '');

		let name = '';
		const beforeImg = segment.slice(0, imgPos);
		const ariaM = beforeImg.match(/aria-label="View details for ([^"]+)"/);
		if (ariaM) name = decodeHtmlEntities(ariaM[1].trim());
		if (!name && alt) {
			const dash = alt.indexOf(' - ');
			name = dash > 0 ? alt.slice(0, dash).trim() : alt.trim();
		}
		if (!name) name = slugToDisplayName(slug);

		let imageUrl = '';
		if (rawSrc?.trim()) {
			imageUrl = resolveOdeckShipImageUrl(rawSrc);
		}

		const entry: CcuShipCatalogEntry = {
			name,
			imageUrl,
			allowedAsSource: true,
			allowedAsTarget: true
		};
		bySlug.set(slug.toLowerCase(), entry);
		scan = i + q + 1;
	}

	const list = [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name));
	if (fillMap) fillShipCatalogImagesFromCcuMap(list);
	return list;
}
