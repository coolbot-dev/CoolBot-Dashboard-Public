import type { CcuShipCatalogEntry } from './ccuTypes';
import { CCU_IMAGE_BY_TO_SHIP } from './ccuExtras';

/** Ship names with a built-in display image (starter set for owner catalog seeding). */
export const BUILTIN_SHIP_NAMES: string[] = Object.keys(CCU_IMAGE_BY_TO_SHIP).sort((a, b) =>
	a.localeCompare(b)
);

/** Default runtime catalog rows from the built-in image map (one pool for from/to). */
export function buildDefaultShipCatalogEntries(): CcuShipCatalogEntry[] {
	return BUILTIN_SHIP_NAMES.map((name) => ({
		name,
		imageUrl: (CCU_IMAGE_BY_TO_SHIP as Record<string, string | undefined>)[name] ?? '',
		allowedAsSource: true,
		allowedAsTarget: true
	}));
}

function escapeCsvCell(value: string): string {
	if (/[",\n\r]/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`;
	}
	return value;
}

const CSV_HEADER = 'name,imageUrl,allowedAsSource,allowedAsTarget';

export function shipCatalogEntriesToCsv(entries: CcuShipCatalogEntry[]): string {
	const lines = [
		CSV_HEADER,
		...entries.map((e) =>
			[
				escapeCsvCell(e.name ?? ''),
				escapeCsvCell((e.imageUrl ?? '').toString()),
				e.allowedAsSource !== false ? 'true' : 'false',
				e.allowedAsTarget !== false ? 'true' : 'false'
			].join(',')
		)
	];
	return lines.join('\r\n') + '\r\n';
}

function parseBool(raw: string): boolean {
	const t = raw.trim().toLowerCase();
	return t === 'true' || t === '1' || t === 'yes' || t === 'y';
}

function splitCsvLine(line: string): string[] {
	const out: string[] = [];
	let cur = '';
	let inQuotes = false;
	for (let i = 0; i < line.length; i++) {
		const ch = line[i];
		if (ch === '"') {
			if (inQuotes && line[i + 1] === '"') {
				cur += '"';
				i++;
				continue;
			}
			inQuotes = !inQuotes;
			continue;
		}
		if (ch === ',' && !inQuotes) {
			out.push(cur);
			cur = '';
			continue;
		}
		cur += ch;
	}
	out.push(cur);
	return out;
}

/** Parses ship-catalog CSV (header required). Throws on invalid rows. */
export function parseShipCatalogCsv(text: string): CcuShipCatalogEntry[] {
	const lines = text
		.replace(/^\uFEFF/, '')
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
	if (lines.length === 0) {
		throw new Error('CSV is empty.');
	}
	const header = splitCsvLine(lines[0]).map((c) => c.trim().toLowerCase());
	const nameIdx = header.indexOf('name');
	const imgIdx = header.indexOf('imageurl');
	const srcIdx = header.indexOf('allowedassource');
	const tgtIdx = header.indexOf('allowedastarget');
	if (nameIdx < 0) {
		throw new Error('CSV must include a "name" column.');
	}
	const out: CcuShipCatalogEntry[] = [];
	for (let i = 1; i < lines.length; i++) {
		const cells = splitCsvLine(lines[i]);
		while (cells.length < header.length) {
			cells.push('');
		}
		const name = (cells[nameIdx] ?? '').trim();
		if (!name) continue;
		out.push({
			name,
			imageUrl: imgIdx >= 0 ? (cells[imgIdx] ?? '').trim() : '',
			allowedAsSource: srcIdx >= 0 ? parseBool(cells[srcIdx] ?? 'true') : true,
			allowedAsTarget: tgtIdx >= 0 ? parseBool(cells[tgtIdx] ?? 'true') : true
		});
	}
	return out;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8') {
	const blob = new Blob([content], { type: mime });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	a.rel = 'noopener';
	document.body.appendChild(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(url);
}
