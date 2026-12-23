/**
 * Detect if a roster name refers to an "exec" / "executive" / "exec hangar" style event,
 * so we can show the executive hangar opening/closing schedule.
 */
const EXEC_HANGAR_PATTERNS = [
	/exec\s*hangar/i,
	/executive\s*hangar/i,
	/^executive$/i,
	/^exec$/i,
	/\bexec\b/i,
	/\bexecutive\b/i,
	/hangar\s*exec/i,
];

export function isExecHangarRoster(name: string | null | undefined): boolean {
	if (name == null || typeof name !== 'string') return false;
	const trimmed = name.trim();
	if (!trimmed) return false;
	return EXEC_HANGAR_PATTERNS.some((re) => re.test(trimmed));
}
