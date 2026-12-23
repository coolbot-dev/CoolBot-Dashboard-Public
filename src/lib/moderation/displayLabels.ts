/** Title Case for enums / snake_case (e.g. `in_review` → `In Review`). */
export function toTitleCaseLabel(raw: string | undefined | null): string {
  const s = String(raw ?? '').trim();
  if (!s) return '—';
  return s
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/** Row class for moderation cases list (see moderationStatusRows.css). */
export function moderationCaseTableRowClass(status: string | undefined | null): string {
  const s = String(status ?? '').toLowerCase();
  if (s === 'closed') return 'mod-table-row mod-case-closed';
  if (s === 'open') return 'mod-table-row mod-case-open';
  if (s === 'new') return 'mod-table-row mod-case-new';
  return 'mod-table-row mod-case-default';
}

/** Row class for moderation reports list. */
export function moderationReportTableRowClass(status: string | undefined | null): string {
  const s = String(status ?? '').toLowerCase();
  if (s === 'new') return 'mod-table-row mod-report-new';
  if (s === 'in_review') return 'mod-table-row mod-report-in-review';
  if (s === 'resolved') return 'mod-table-row mod-report-resolved';
  if (s === 'dismissed') return 'mod-table-row mod-report-dismissed';
  return 'mod-table-row mod-report-default';
}
