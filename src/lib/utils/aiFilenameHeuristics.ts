/** Case-insensitive filename hints before Sightengine (instant UX). Extend as needed. */
const AI_FILENAME_HINTS = ['chatgpt'] as const;

export function filenameSuggestsAiGenerated(fileName: string): boolean {
	const lower = fileName.trim().toLowerCase();
	return AI_FILENAME_HINTS.some((hint) => lower.includes(hint));
}
