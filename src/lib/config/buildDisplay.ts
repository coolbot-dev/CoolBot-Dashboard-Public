/** Normalize a build label like `OSS` or `(OSS)` for display suffix. */
export function normalizeBuildLabel(raw: string | null | undefined): string {
	if (typeof raw !== 'string') return '';
	const trimmed = raw.trim();
	if (!trimmed) return '';
	return trimmed.startsWith('(') ? trimmed : `(${trimmed.replace(/^\(|\)$/g, '')})`;
}

/** Append an optional build label to a version or commit string, e.g. `abc1234 (OSS)`. */
export function formatBuildDisplay(value: string | null | undefined, buildLabel: string | null | undefined): string {
	if (!value?.trim()) return value?.trim() ?? '';
	const label = normalizeBuildLabel(buildLabel);
	if (!label) return value.trim();
	return `${value.trim()} ${label}`;
}

/** Prefer API display version, then format with dashboard build label fallback. */
export function formatApiVersion(
	version: string | null | undefined,
	versionDisplay: string | null | undefined,
	buildLabel: string | null | undefined
): string {
	if (versionDisplay?.trim()) return versionDisplay.trim();
	if (version?.trim()) return formatBuildDisplay(version, buildLabel);
	return 'Unknown';
}
