import type { ModerationSignalRow } from '$lib/stores/moderationStore';

function numMeta(m: Record<string, unknown>, k: string): number | undefined {
  const v = m[k];
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function strMeta(m: Record<string, unknown>, k: string): string | undefined {
  const v = m[k];
  return typeof v === 'string' && v.trim() ? v : undefined;
}

function boolMeta(m: Record<string, unknown>, k: string): boolean | undefined {
  const v = m[k];
  if (typeof v === 'boolean') return v;
  return undefined;
}

function channelSuffix(
  m: Record<string, unknown>,
  resolve?: (channelId: string | undefined | null) => string | undefined | null
): string {
  const raw = strMeta(m, 'channelId');
  if (!raw) return '';
  const named = resolve?.(raw);
  const disp =
    named && named.trim() && named !== '—' && named !== 'Unknown channel'
      ? named.trim()
      : `…${String(raw).slice(-6)}`;
  const withHash = disp.startsWith('#') ? disp : `#${disp}`;
  return ` · ${withHash}`;
}

/**
 * One-line, human-readable “why this row exists” from `metadata` + type.
 * For dashboard / member workspace; channel names optional.
 */
export function describeModerationSignalEvidence(
  row: ModerationSignalRow,
  channelName?: (channelId: string | undefined | null) => string | undefined | null
): string {
  const m = (row.metadata ?? {}) as Record<string, unknown>;

  const t = (row.signalType ?? '').toLowerCase();

  if (t === 'soft_cooldown_trigger') {
    const mentions = numMeta(m, 'mentionCount');
    const link = boolMeta(m, 'containsLink');
    const coolMs = numMeta(m, 'cooldownRemainingMs');
    const parts: string[] = [
      'Soft cooldown after trust re-score (only when ≥4 user mentions in one message and gates leave cooldown > 0)'
    ];
    if (mentions != null) parts.push(`${mentions} mention(s) in that message`);
    if (link === true) parts.push('message had a URL (re-score only; cooldown needs ≥4 mentions)');
    if (coolMs != null) parts.push(`~${Math.max(5, Math.round(coolMs / 1000))}s remaining`);
    return parts.join(' · ') + channelSuffix(m, channelName);
  }

  if (t === 'repetition_wave') {
    const d = numMeta(m, 'duplicateCount1h');
    const parts = ['Same normalized text repeated in recent history (anti-copy-paste / spam burst)'];
    if (d != null) parts.push(`${d} hits in window (threshold ≥8)`);
    return parts.join(' · ') + channelSuffix(m, channelName);
  }

  if (t === 'burst_messaging') {
    const c = numMeta(m, 'messageCountBurst');
    const w = numMeta(m, 'burstWindowMs');
    const parts: string[] = [];
    if (c != null) parts.push(`~${c} messages`);
    if (w != null) parts.push(`in ${Math.round(w / 60000)} min window`);
    return (parts.length ? parts.join(' ') : 'Short-window burst rate') + channelSuffix(m, channelName);
  }

  if (t === 'mention_link_spike') {
    const mc = numMeta(m, 'mentionCount');
    const lc = numMeta(m, 'linkCount');
    const parts: string[] = [];
    if (mc != null) parts.push(`${mc} mentions`);
    if (lc != null) parts.push(`${lc} links`);
    return (parts.length ? 'Single message: ' + parts.join(', ') : 'Heavy mentions/links in one message') + channelSuffix(
      m,
      channelName
    );
  }

  if (t === 'channel_hopping_spike') {
    const dm = numMeta(m, 'distinctChannels10m');
    const tm = numMeta(m, 'messageCount10m');
    const parts: string[] = [];
    if (tm != null) parts.push(`${tm} msgs in ~10m`);
    if (dm != null) parts.push(`${dm} channels`);
    return (parts.length ? parts.join(', ') : 'High volume across many channels') + channelSuffix(m, channelName);
  }

  if (t === 'cohort_activity_outlier') {
    const ua = numMeta(m, 'userAvgMessagesPerDay');
    const med = numMeta(m, 'cohortMedianMessagesPerDay');
    const p9 = numMeta(m, 'cohortP90MessagesPerDay');
    const live = numMeta(m, 'tenMinuteVsPersonalExpectedRatio');
    const parts: string[] = ['Activity vs guild cohort (stored avg/day + live 10m / personal expectation)'];
    if (ua != null) parts.push(`stored ~${ua.toFixed(0)} msg/d`);
    if (med != null && p9 != null) parts.push(`guild median ${med.toFixed(0)}, p90 ${p9.toFixed(0)}`);
    if (live != null) parts.push(`10m ratio ×${live.toFixed(2)} vs expected`);
    return parts.join(' · ');
  }

  if (t === 'coordination_pattern') {
    const u = numMeta(m, 'distinctUsers');
    return u != null
      ? `Same long text posted by ${u} accounts in a short window` + channelSuffix(m, channelName)
      : 'Possible coordinated posting' + channelSuffix(m, channelName);
  }

  if (t === 'fresh_join_burst') {
    const d = numMeta(m, 'serverAgeDays');
    const parts: string[] = [];
    if (d != null) parts.push(`account joined ~${d}d ago`);
    parts.push('high short-term message volume');
    return parts.join(' · ') + channelSuffix(m, channelName);
  }

  if (t === 'engagement_instability') {
    const c = numMeta(m, 'consistencyPercent');
    const parts: string[] = [];
    if (c != null) parts.push(`weekly consistency ${c.toFixed(0)}%`);
    return (parts.length ? parts.join(' · ') : 'Erratic engagement vs volume') + channelSuffix(m, channelName);
  }

  if (t === 'rsi_compare_discord_only' || t.startsWith('rsi_compare')) {
    const rid = strMeta(m, 'reportId');
    const st = strMeta(m, 'compareStatus');
    const parts: string[] = ['RSI Compare roster discrepancy'];
    if (st) parts.push(`status ${st}`);
    if (rid) parts.push(`report ${rid.slice(0, 8)}…`);
    return parts.join(' · ');
  }

  if (t.startsWith('moderation_action')) {
    const at = strMeta(m, 'actionType');
    return at ? `Recorded moderation action: ${at}` : 'Linked moderation action signal';
  }

  if (strMeta(m, 'caseId')) {
    return `case ${strMeta(m, 'caseId')}`;
  }

  if (strMeta(m, 'ticketChannelId')) {
    return `ticket ${strMeta(m, 'ticketChannelId')?.slice(-8)}`;
  }

  /* Fallback: short dump of JSON-like metadata for staff */
  const flat: string[] = [];
  for (const [k, v] of Object.entries(m)) {
    if (k === 'feature' && typeof v === 'string') flat.push(v);
    else if (typeof v === 'number' && k !== 'scoreImpact') flat.push(`${k}=${Number.isInteger(v) ? v : v.toFixed(1)}`);
    else if (typeof v === 'boolean') flat.push(`${k}=${v}`);
    else if (typeof v === 'string' && v.length < 80) flat.push(`${k}=${v}`);
  }
  return flat.slice(0, 6).join(' · ') || 'See raw metadata in API / DB';
}
