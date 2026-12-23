/** Helpers for CoolBot analytics buckets (standard + roster voice split). */

export function totalStandardVoiceSeconds(b: Record<string, unknown> | null | undefined): number {
  if (!b) return 0;
  return (
    Number(b.voiceSeconds ?? 0) +
    Number(b.voiceDeafMutedSeconds ?? 0) +
    Number(b.voiceAloneSeconds ?? 0)
  );
}

export function totalRosterVoiceSeconds(b: Record<string, unknown> | null | undefined): number {
  if (!b) return 0;
  return (
    Number(b.rosterVoiceSeconds ?? 0) +
    Number(b.rosterVoiceDeafMutedSeconds ?? 0) +
    Number(b.rosterVoiceAloneSeconds ?? 0)
  );
}

export function voiceMinutes(fieldSeconds: number): number {
  return Math.round(fieldSeconds / 60);
}

/** Seconds accumulator matching CoolBot legacy vs split bucket scoring. */
export interface VoiceScoreAcc {
  va: number;
  vd: number;
  vl: number;
  ra: number;
  rd: number;
  rl: number;
}

export function accumulateVoiceForScore(bucket: Record<string, unknown>, acc: VoiceScoreAcc): void {
  const vd = Number(bucket.voiceDeafMutedSeconds ?? 0);
  const vl = Number(bucket.voiceAloneSeconds ?? 0);
  const rd = Number(bucket.rosterVoiceDeafMutedSeconds ?? 0);
  const rl = Number(bucket.rosterVoiceAloneSeconds ?? 0);
  if (vd > 0 || vl > 0 || rd > 0 || rl > 0) {
    acc.va += Number(bucket.voiceSeconds ?? 0);
    acc.vd += vd;
    acc.vl += vl;
    acc.ra += Number(bucket.rosterVoiceSeconds ?? 0);
    acc.rd += rd;
    acc.rl += rl;
  } else {
    acc.va += Number(bucket.voiceSeconds ?? 0);
    acc.ra += Number(bucket.rosterVoiceSeconds ?? 0);
  }
}
