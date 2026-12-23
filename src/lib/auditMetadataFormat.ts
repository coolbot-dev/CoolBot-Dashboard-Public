import type { GuildAuditEntry, GuildAuditChange } from '$lib/stores/guildAuditStore';

/** One formatted change: a short field label and one or more readable lines (no JSON) */
export type FormattedChange = { fieldLabel: string; lines: string[] };

/**
 * Format audit timestamp for display. Handles both Unix seconds and milliseconds
 * (backend or API may send either).
 */
export function formatAuditTimestamp(createdAt: number | undefined | null): string {
  if (createdAt == null || Number.isNaN(Number(createdAt))) return '—';
  const ms = Number(createdAt);
  const inMs = ms < 1e12 ? ms * 1000 : ms;
  return new Date(inMs).toLocaleString(undefined, {
    dateStyle: 'short',
    timeStyle: 'short'
  });
}

/** Human-readable labels for common metadata keys */
const KEY_LABELS: Record<string, string> = {
  name: 'Name',
  status: 'Status',
  state: 'State',
  template: 'Template',
  entryCount: 'Entries',
  channelId: 'Channel ID',
  templateId: 'Template',
  winners: 'Winners'
};

function label(key: string): string {
  const k = key.replace(/_/g, ' ');
  return KEY_LABELS[key] ?? k.charAt(0).toUpperCase() + k.slice(1);
}

function formatPrimitive(value: unknown): string {
  if (value == null) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value;
  return String(value);
}

function parseTimestampValue(value: unknown): number | null {
  if (value == null) return null;
  const numeric = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return numeric < 1e12 ? numeric * 1000 : numeric;
}

function formatTimestampValue(value: unknown): string | null {
  const ms = parseTimestampValue(value);
  if (ms == null) return null;
  return new Date(ms).toLocaleString(undefined, {
    dateStyle: 'short',
    timeStyle: 'short'
  });
}

function isTimestampField(field: string): boolean {
  const normalized = field.trim().toLowerCase();
  return normalized.endsWith('at') || normalized.endsWith('time') || normalized.endsWith('timestamp');
}

/** Flatten nested objects into readable "Label: value" lines (no JSON) */
function flattenToLines(
  obj: Record<string, unknown>,
  prefix = '',
  depth = 0,
  maxDepth = 2
): string[] {
  if (depth > maxDepth) return [];
  const lines: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    if (key.startsWith('_') || value == null) continue;
    const lineLabel = prefix ? `${prefix} · ${label(key)}` : label(key);
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      const nested = value as Record<string, unknown>;
      if (depth < maxDepth && Object.keys(nested).length <= 8) {
        lines.push(...flattenToLines(nested, lineLabel, depth + 1, maxDepth));
      } else {
        lines.push(`${lineLabel}: ${formatPrimitive(value)}`);
      }
    } else if (Array.isArray(value)) {
      if (value.length === 0) {
        lines.push(`${lineLabel}: —`);
      } else if (value.every((v) => typeof v === 'string' || typeof v === 'number')) {
        lines.push(`${lineLabel}: ${value.slice(0, 5).join(', ')}${value.length > 5 ? ` (+${value.length - 5} more)` : ''}`);
      } else {
        lines.push(`${lineLabel}: ${value.length} item(s)`);
      }
    } else {
      lines.push(`${lineLabel}: ${formatPrimitive(value)}`);
    }
  }
  return lines;
}

/** Format generic metadata into readable lines (no JSON) */
function formatGenericMetadata(metadata: Record<string, unknown>): string[] {
  return flattenToLines(metadata);
}

/** Try to parse a change value as JSON (array or object) */
function tryParseJson(value: string | null | undefined): unknown {
  if (value == null || typeof value !== 'string' || value.trim() === '') return undefined;
  const t = value.trim();
  if ((t.startsWith('[') && t.endsWith(']')) || (t.startsWith('{') && t.endsWith('}'))) {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Format winner/entry list into names and odds lines.
 * totalPoolWeight: if set, odds are % of full pool (everyone's possible odds); else % among this list.
 */
function formatWinnersWithOdds(
  items: Array<Record<string, unknown>>,
  totalPoolWeight?: number
): { names: string[]; oddsLines: string[]; skipOddsSection: boolean } {
  const names: string[] = [];
  const oddsLines: string[] = [];
  if (!items.length) return { names, oddsLines: ['No winners'], skipOddsSection: true };

  const withWeight = items.map((item) => {
    const displayName = String(item.displayName ?? item.userId ?? '?').trim();
    const weight = Number(item.weight ?? item.effectiveWeight ?? 1);
    const pct = item.historicalParticipationPercent != null
      ? Number(item.historicalParticipationPercent)
      : null;
    return { displayName, weight, pct };
  });

  const totalWeight = withWeight.reduce((s, w) => s + w.weight, 0);
  const denominator = totalPoolWeight != null && totalPoolWeight > 0 ? totalPoolWeight : totalWeight;
  const hasPct = withWeight.some((w) => w.pct != null && !Number.isNaN(w.pct));
  const singleWinner = items.length === 1;
  const allSameWeight = totalWeight > 0 && withWeight.every((w) => w.weight === withWeight[0].weight);

  for (const w of withWeight) {
    names.push(w.displayName);
    if (hasPct && w.pct != null && !Number.isNaN(w.pct)) {
      oddsLines.push(`${w.displayName}: ${Number(w.pct).toFixed(1)}%`);
    } else if (denominator > 0) {
      const pct = (100 * w.weight) / denominator;
      oddsLines.push(`${w.displayName}: ${pct.toFixed(1)}%`);
    }
  }

  // Don't show "Final odds: 100%" for one winner or when all had equal share and it's obvious
  const skipOddsSection = singleWinner || (allSameWeight && items.length > 0 && oddsLines.length > 0 && oddsLines.every((l) => l.endsWith('%')));
  return { names, oddsLines, skipOddsSection };
}

const CHANGE_FIELD_LABELS: Record<string, string> = {
  winnerSnapshots: 'Winners',
  winnerUserIds: 'Winner IDs',
  signupUserIds: 'Entries',
  status: 'Status',
  name: 'Name',
  drawnAt: 'Drawn at',
  closedAt: 'Closed at',
  publishedAt: 'Published at'
};

function changeFieldLabel(field: string): string {
  return CHANGE_FIELD_LABELS[field] ?? field.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Format a single audit change into readable lines (no raw JSON).
 */
export function formatAuditChange(
  change: GuildAuditChange,
  entityType: string,
  entry?: GuildAuditEntry
): FormattedChange {
  const field = change.field ?? '';
  const fieldLabel = changeFieldLabel(field);
  const oldVal = change.oldValue ?? '';
  const newVal = change.newValue ?? '';

  if (isTimestampField(field)) {
    const oldFormatted = formatTimestampValue(oldVal);
    const newFormatted = formatTimestampValue(newVal);
    if (oldFormatted && newFormatted && oldFormatted !== newFormatted) {
      return { fieldLabel, lines: [`${oldFormatted} ? ${newFormatted}`] };
    }
    if (!oldFormatted && newFormatted) {
      return { fieldLabel, lines: [newFormatted] };
    }
  }

  const parsed = tryParseJson(newVal);
  if (Array.isArray(parsed)) {
    const objects = parsed
      .map((value) => {
        if (value != null && typeof value === 'object') return value as Record<string, unknown>;
        if (typeof value === 'string' || typeof value === 'number') return { userId: String(value), displayName: String(value) };
        return null;
      })
      .filter((value): value is Record<string, unknown> => value != null);
    if (objects.length > 0 && objects.some((object) => object.displayName != null || object.userId != null)) {
      const { names, oddsLines, skipOddsSection } = formatWinnersWithOdds(objects);
      const lines: string[] = [`${objects.length}: ${names.join(', ')}`];
      if (!skipOddsSection && oddsLines.length > 0) lines.push(...oddsLines.map((line) => `  ${line}`));
      return { fieldLabel, lines };
    }
    if (parsed.every((value) => typeof value === 'string' || typeof value === 'number')) {
      return { fieldLabel, lines: [`${parsed.length} item(s): ${parsed.slice(0, 5).join(', ')}${parsed.length > 5 ? ` +${parsed.length - 5} more` : ''}`] };
    }
  }

  const looksLikeJson = (text: string) => (text.trim().startsWith('[') || text.trim().startsWith('{')) && text.length > 20;
  if (looksLikeJson(newVal) && !Array.isArray(tryParseJson(newVal))) {
    return { fieldLabel, lines: ['Updated'] };
  }
  if (looksLikeJson(oldVal) && looksLikeJson(newVal)) {
    return { fieldLabel, lines: ['Updated'] };
  }

  if (oldVal === '' && newVal !== '') {
    const show = newVal.length > 80 ? `${newVal.slice(0, 77)}?` : newVal;
    return { fieldLabel, lines: [show] };
  }
  if (oldVal !== '' && newVal === '') {
    return { fieldLabel, lines: ['Cleared'] };
  }
  if (oldVal !== '' && newVal !== '' && oldVal !== newVal) {
    const a = oldVal.length > 50 ? `${oldVal.slice(0, 47)}?` : oldVal;
    const b = newVal.length > 50 ? `${newVal.slice(0, 47)}?` : newVal;
    return { fieldLabel, lines: [`${a} ? ${b}`] };
  }
  return { fieldLabel, lines: [formatPrimitive(newVal || oldVal)] };
}

/**
 * Returns formatted changes for the audit entry (winners, final odds, etc.; no raw JSON).
 */
export function formatAuditChanges(entry: GuildAuditEntry): FormattedChange[] {
  const changes = entry.changes;
  if (!changes?.length) return [];
  return changes.map((c) => formatAuditChange(c, entry.entityType ?? '', entry));
}

/**
 * Returns human-readable lines for the audit entry's metadata.
 * No raw JSON is shown; nested objects are flattened into readable labels and values.
 */
export function formatAuditMetadata(entry: GuildAuditEntry): string[] {
  const meta = entry.metadata;
  if (!meta || typeof meta !== 'object' || Object.keys(meta).length === 0) {
    return [];
  }
  const record = meta as Record<string, unknown>;
  return formatGenericMetadata(record);
}
