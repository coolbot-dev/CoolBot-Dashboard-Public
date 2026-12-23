/**
 * Human-readable labels for CoolBot moderation trust `signalType` strings.
 * Keep in sync with Java: ModerationAnomalyDetectionService, ModerationTrustScoringService,
 * ModerationSignalRecorder, MessageListener.
 */
export type ModerationSignalTypeInfo = {
  title: string;
  description: string;
};

const FALLBACK: ModerationSignalTypeInfo = {
  title: 'Signal',
  description:
    'A trust or risk signal stored for this member. The raw type is a machine identifier from CoolBot; if this looks unfamiliar, it may be a newer or legacy variant.'
};

const EXACT: Record<string, ModerationSignalTypeInfo> = {
  // --- ModerationAnomalyDetectionService (message heuristics) ---
  burst_messaging: {
    title: 'Burst messaging',
    description:
      'At least 14 qualifying messages within about a 3-minute rolling window, and that burst is high vs this member’s stored average messages/day (or an absolute hard cap for raids). Habitual posters are compared on a lenient multiple of their expected rate so “always on” users are not flagged merely for staying active.'
  },
  mention_link_spike: {
    title: 'Mention or link spike',
    description:
      'One message contains many user mentions (≥14) and/or several links (≥8). Often used for spam or raid-style posts.'
  },
  repetition_wave: {
    title: 'Repetition wave',
    description:
      'The same normalized message text appeared many times (≥8) in this user’s recent history (within about an hour). Suggests copy-paste spam.'
  },
  coordination_pattern: {
    title: 'Coordination pattern',
    description:
      'The same long normalized message (≥48 chars) was posted by 5 or more different accounts in the server within a short window—possible coordinated posting.'
  },
  channel_hopping_spike: {
    title: 'Channel hopping spike',
    description:
      'High message volume (≥16 in 10m) across many distinct channels (≥6 in 10m), and that 10m intensity is high vs the member’s stored average rate (or crosses an absolute cap). Reduces false positives for members who routinely post across many channels.'
  },
  fresh_join_burst: {
    title: 'Fresh join burst',
    description:
      'Account joined within the last ~3 days and already has very high short-term message volume (≥14 messages counted in a 10m buffer). Worth a quick human look.'
  },
  cohort_activity_outlier: {
    title: 'Cohort activity outlier',
    description:
      'Guild check: stored ~30d avg messages/day is ≥50 and above 3.5× cohort p90 and 6× cohort median (median/p90 from up to 2000 members, ≥25 samples). Personal weighting: also requires a spike vs that member’s own pace—either current 10m volume well above what their stored avg implies, or daily message buckets show recent days much higher than an older baseline—except a narrow band of lower stored averages where guild-relative signal alone can still fire. Very high stored averages (~“power user”) are suppressed unless those personal escalation checks trip, so steady loud members are not flagged only for being louder than the rest of the guild. Does not reduce the numeric trust score (informational for staff visibility).'
  },
  engagement_instability: {
    title: 'Engagement instability',
    description:
      'Weekly engagement consistency (from analytics) is very low (under 10%) while the user also shows risky volume (≥18 messages in a 10m buffer or ≥14 mentions in one message). Suggests erratic or spiky behavior vs normal patterns.'
  },

  // --- MessageListener soft automation ---
  soft_cooldown_trigger: {
    title: 'Soft cooldown trigger',
    description:
      'Automated slow-down was applied when a message had ≥4 user mentions (mention-spam shape) and trust gates requested cooldown; any link in the message still triggers a trust re-score but not cooldown by itself. Records that the soft cooldown path fired.'
  },

  // --- ModerationTrustScoringService ---
  moderation_case_opened: {
    title: 'Moderation case opened',
    description: 'A formal moderation case exists (or existed) involving this member—feeds trust/risk context for reviewers.'
  },

  // --- ModerationSignalRecorder ---
  lifecycle_application_rejected: {
    title: 'Lifecycle application rejected',
    description:
      'An organization/lifecycle-style application for this user was rejected; reviewer context may be in metadata.'
  },
  roster_federation_cap_blocked: {
    title: 'Roster federation cap blocked',
    description:
      'A federation roster join was blocked because a per-user or org cap was reached.'
  },
  ticket_open_moderation_adjacent: {
    title: 'Moderation-related ticket opened',
    description:
      'User opened a ticket in a category tagged as moderation-related (e.g. appeals, staff reports)—light workload signal, not proof of wrongdoing.'
  }
};

const MOD_ACTION_VERBS: Record<string, ModerationSignalTypeInfo> = {
  ban: {
    title: 'Staff action: ban',
    description: 'A ban was recorded against this member; strong negative trust weight.'
  },
  kick: {
    title: 'Staff action: kick',
    description: 'A kick was recorded; elevated trust impact.'
  },
  timeout: {
    title: 'Staff action: timeout',
    description: 'A timeout (mute) was recorded.'
  },
  warn: {
    title: 'Staff action: warn',
    description: 'A warning was recorded.'
  }
};

const RSI_STATUS: Record<string, ModerationSignalTypeInfo> = {
  name_mismatch: {
    title: 'RSI compare: name mismatch',
    description:
      'Legacy signal: compare reported a name mismatch (new reports do not add this to trust — mapping is a server config concern).'
  },
  wrong_role: {
    title: 'RSI compare: wrong role',
    description:
      'Legacy signal: role did not match roster mapping (new reports do not add this to trust — fix role rules instead).'
  },
  discord_only: {
    title: 'RSI compare: Discord only',
    description:
      'RSI Compare flagged a Discord-only roster discrepancy for this member (the only RSI compare outcome currently fed into trust). See report metadata; other compare statuses are informational in the compare UI only.'
  }
};

export function getModerationSignalTypeInfo(signalType: string | undefined): ModerationSignalTypeInfo {
  if (signalType == null || signalType.trim() === '') {
    return { title: '—', description: 'No signal type on this row.' };
  }
  const key = signalType.trim();
  const direct = EXACT[key];
  if (direct) return direct;

  if (key.startsWith('moderation_action_')) {
    const action = key.slice('moderation_action_'.length).toLowerCase();
    return (
      MOD_ACTION_VERBS[action] ?? {
        title: `Staff action: ${action}`,
        description: `A moderation action of type “${action}” was recorded for this member.`
      }
    );
  }

  if (key.startsWith('rsi_compare_')) {
    const sub = key.slice('rsi_compare_'.length).toLowerCase();
    return (
      RSI_STATUS[sub] ?? {
        title: 'RSI roster compare',
        description: `RSI Compare reported status “${sub}” for this member (org roster audit). Open the linked report in metadata when available.`
      }
    );
  }

  return {
    title: key.replace(/_/g, ' '),
    description: FALLBACK.description
  };
}
