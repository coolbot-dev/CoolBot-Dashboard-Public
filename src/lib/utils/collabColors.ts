/**
 * Deterministic color from a string id (e.g. userId) using HSL for distinct hues.
 */
export function colorFromId(id: string): string {
  if (!id || id.length === 0) return 'hsl(200, 65%, 55%)';
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = ((hash << 5) - hash + id.charCodeAt(i)) | 0;
  }
  const hue = ((hash % 360) + 360) % 360;
  return `hsl(${hue}, 65%, 55%)`;
}

/**
 * Same hue as colorFromId but with alpha (e.g. for highlight backgrounds).
 */
export function colorFromIdWithAlpha(id: string, alpha: number): string {
  if (!id || id.length === 0) return `hsla(200, 65%, 55%, ${alpha})`;
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = ((hash << 5) - hash + id.charCodeAt(i)) | 0;
  }
  const hue = ((hash % 360) + 360) % 360;
  return `hsla(${hue}, 65%, 55%, ${alpha})`;
}
