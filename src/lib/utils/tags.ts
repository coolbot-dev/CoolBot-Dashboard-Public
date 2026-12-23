/**
 * Normalizes a single tag to match backend (Roster.normalizeTag):
 * trim, uppercase, replace spaces with dashes, collapse/trim dashes.
 */
export function normalizeTag(tag: string | null | undefined): string | null {
  if (tag == null || typeof tag !== 'string') return null;
  const t = tag.trim();
  if (!t) return null;
  const normalized = t
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized === '' ? null : normalized;
}

/**
 * Parses a comma-separated tag string and returns normalized tags (max 10, 20 chars each).
 * Used for live preview in forms; actual persistence is normalized on the backend.
 */
export function normalizedTagPreview(input: string, maxTags = 10, maxLength = 20): string[] {
  if (!input || typeof input !== 'string') return [];
  return input
    .split(',')
    .map((s) => normalizeTag(s))
    .filter((s): s is string => s != null && s.length > 0 && s.length <= maxLength)
    .slice(0, maxTags);
}
