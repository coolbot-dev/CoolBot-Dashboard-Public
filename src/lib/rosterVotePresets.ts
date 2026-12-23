/**
 * Preset timeslots for roster voting. No freeform IDs—admins pick from this list.
 * IDs are stable (day-hour) so backend can match.
 */
export interface PresetTimeslot {
  id: string;
  label: string;
  day: string; // short day name for layout
  hour: number;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const HOURS = [14, 18, 20] as const; // 2pm, 6pm, 8pm UTC
const HOUR_LABELS: Record<number, string> = { 14: '2pm', 18: '6pm', 20: '8pm' };

export const PRESET_TIMESLOTS: PresetTimeslot[] = DAYS.flatMap((day) =>
  HOURS.map((hour) => ({
    id: `${day.toLowerCase()}-${hour}`,
    label: `${day} ${HOUR_LABELS[hour]} UTC`,
    day,
    hour
  }))
);

/** Vote end presets: label and ms from now when chosen. */
export interface VoteEndPreset {
  id: 'none' | '24h' | '1w' | '2w';
  label: string;
  /** ms from now, or undefined for "no end" */
  offsetMs?: number;
}

export const VOTE_END_PRESETS: VoteEndPreset[] = [
  { id: 'none', label: 'No end' },
  { id: '24h', label: '24 hours', offsetMs: 24 * 60 * 60 * 1000 },
  { id: '1w', label: '1 week', offsetMs: 7 * 24 * 60 * 60 * 1000 },
  { id: '2w', label: '2 weeks', offsetMs: 14 * 24 * 60 * 60 * 1000 }
];

export function voteEndTimeFromPreset(presetId: VoteEndPreset['id']): number | undefined {
  const p = VOTE_END_PRESETS.find((x) => x.id === presetId);
  if (!p?.offsetMs) return undefined;
  return Date.now() + p.offsetMs;
}

/** Best-guess preset from a stored voteEndTime (e.g. when loading config). */
export function presetIdFromVoteEndTime(ms: number | undefined): VoteEndPreset['id'] {
  if (ms == null || ms <= 0) return 'none';
  const now = Date.now();
  if (ms <= now) return 'none'; // already closed
  const remaining = ms - now;
  for (const p of VOTE_END_PRESETS) {
    if (!p.offsetMs) continue;
    const half = p.offsetMs * 0.5;
    if (remaining >= half && remaining <= p.offsetMs * 1.5) return p.id;
  }
  return 'none';
}
