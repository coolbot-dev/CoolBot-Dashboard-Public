export interface HighlightSegment {
	text: string;
	matches: boolean;
}

function escapeRegex(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function highlightLogText(text: string, search: string): HighlightSegment[] {
	if (!text) {
		return [];
	}

	const normalizedSearch = search.trim();
	if (!normalizedSearch) {
		return [{ text, matches: false }];
	}

	const regex = new RegExp(escapeRegex(normalizedSearch), 'gi');
	const segments: HighlightSegment[] = [];
	let lastIndex = 0;

	for (const match of text.matchAll(regex)) {
		const start = match.index ?? 0;
		const matchedText = match[0] ?? '';
		if (!matchedText) {
			continue;
		}

		if (start > lastIndex) {
			segments.push({
				text: text.slice(lastIndex, start),
				matches: false
			});
		}

		segments.push({
			text: matchedText,
			matches: true
		});
		lastIndex = start + matchedText.length;
	}

	if (lastIndex < text.length) {
		segments.push({
			text: text.slice(lastIndex),
			matches: false
		});
	}

	return segments.length > 0 ? segments : [{ text, matches: false }];
}
