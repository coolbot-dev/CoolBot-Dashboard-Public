export interface TimelineDomain {
  startMs: number;
  endMs: number;
  durationMs: number;
}

export interface TimelineZoomPreset {
  key: string;
  label: string;
  durationMs: number | null;
}

export interface TimelineViewport {
  startMs: number;
  endMs: number;
  durationMs: number;
  contentWidth: number;
  containerWidth: number;
  pixelsPerMs: number;
  scrollLeft: number;
}

export interface TimelineTick {
  id: string;
  timestampMs: number;
  leftPx: number;
  label: string;
}

export interface TimelineTooltipData {
  title: string;
  subtitle?: string;
  lines?: string[];
  avatar?: string | null;
}

export interface TimelineLane {
  id: string;
  label: string;
  compactLabel?: string;
  avatar?: string;
  accentColor?: string;
  secondaryLabel?: string;
  isActive?: boolean;
}

export interface TimelineRangeItem {
  id: string;
  laneId: string;
  startMs: number;
  endMs: number;
  color?: string;
  isActive?: boolean;
  tooltip: TimelineTooltipData;
}

export interface TimelinePointItem {
  id: string;
  laneId: string;
  timestampMs: number;
  color?: string;
  tooltip: TimelineTooltipData;
}

export interface TimelineWindow {
  startMs: number;
  endMs: number;
}

export interface VoiceTimelineEvent {
  id?: number;
  type: 'join' | 'leave';
  username: string;
  avatar: string;
  timestamp: Date | string | number;
  channel: string;
  userId?: string;
  latestUsername?: string;
  latestAvatar?: string;
}

export interface VoiceTimelineSession {
  id: string;
  startMs: number;
  endMs: number;
  isActive: boolean;
  originalJoinEvent?: VoiceTimelineEvent;
  originalLeaveEvent?: VoiceTimelineEvent;
}

export interface VoiceTimelineLane extends TimelineLane {
  userId: string;
  sessions: VoiceTimelineSession[];
}

export interface VoiceTimelineModel {
  domain: TimelineDomain;
  lanes: VoiceTimelineLane[];
  ranges: TimelineRangeItem[];
  joinCount: number;
  leaveCount: number;
  activeCount: number;
  uniqueCount: number;
  lastEventMs: number | null;
}

export interface AnalyticsTimelineEvent {
  type: string;
  channelId?: string;
  timestamp: Date | string | number;
}

export interface EventTimelineModel {
  domain: TimelineDomain;
  lanes: TimelineLane[];
  points: TimelinePointItem[];
}

export const FIVE_MINUTES_MS = 5 * 60 * 1000;
export const THIRTY_MINUTES_MS = 30 * 60 * 1000;
export const ONE_HOUR_MS = 60 * 60 * 1000;
export const VOICE_ZOOM_PRESETS: TimelineZoomPreset[] = [
  { key: '15m', label: '15m', durationMs: 15 * 60 * 1000 },
  { key: '1h', label: '1h', durationMs: ONE_HOUR_MS },
  { key: '6h', label: '6h', durationMs: 6 * ONE_HOUR_MS },
  { key: '24h', label: '24h', durationMs: 24 * ONE_HOUR_MS },
  { key: 'all', label: 'All', durationMs: null }
];
export const EVENT_ZOOM_PRESETS: TimelineZoomPreset[] = [
  { key: '1h', label: '1h', durationMs: ONE_HOUR_MS },
  { key: '6h', label: '6h', durationMs: 6 * ONE_HOUR_MS },
  { key: '24h', label: '24h', durationMs: 24 * ONE_HOUR_MS },
  { key: '48h', label: '48h', durationMs: 48 * ONE_HOUR_MS },
  { key: 'all', label: 'All', durationMs: null }
];

const DEFAULT_ACTIVE_COLOR = 'hsl(var(--chart-2))';
const DEFAULT_ENDED_COLOR = 'hsl(var(--chart-4))';
const DEFAULT_POINT_COLOR = 'hsl(var(--primary))';
const EVENT_TYPE_ORDER = ['voicejoin', 'voiceleave', 'basicmessage', 'reactionadd'];

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

export function normalizeTimestamp(value: Date | string | number | null | undefined): number | null {
  if (value == null) return null;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const parsed = new Date(value.split('[')[0]);
    const ms = parsed.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  return null;
}

export function buildTimelineDomain(startMs: number, endMs: number): TimelineDomain {
  const safeStart = Math.min(startMs, endMs);
  const safeEnd = Math.max(startMs, endMs);
  const durationMs = Math.max(safeEnd - safeStart, 1);
  return { startMs: safeStart, endMs: safeEnd, durationMs };
}

export function computeTimelineScale(
  domain: TimelineDomain,
  containerWidth: number,
  requestedDurationMs: number | null
): Pick<TimelineViewport, 'contentWidth' | 'containerWidth' | 'pixelsPerMs' | 'durationMs'> {
  const safeContainerWidth = Math.max(containerWidth, 1);
  const visibleDurationMs = requestedDurationMs == null
    ? domain.durationMs
    : clamp(requestedDurationMs, 1, domain.durationMs);
  const pixelsPerMs = safeContainerWidth / visibleDurationMs;
  const contentWidth = Math.max(safeContainerWidth, Math.ceil(domain.durationMs * pixelsPerMs));
  return {
    contentWidth,
    containerWidth: safeContainerWidth,
    pixelsPerMs,
    durationMs: visibleDurationMs
  };
}

export function getViewportFromScroll(
  domain: TimelineDomain,
  containerWidth: number,
  requestedDurationMs: number | null,
  scrollLeft: number
): TimelineViewport {
  const scale = computeTimelineScale(domain, containerWidth, requestedDurationMs);
  const maxScroll = Math.max(scale.contentWidth - scale.containerWidth, 0);
  const safeScrollLeft = clamp(scrollLeft, 0, maxScroll);
  const startMs = domain.startMs + safeScrollLeft / scale.pixelsPerMs;
  const endMs = clamp(startMs + scale.durationMs, domain.startMs, domain.endMs);
  return {
    startMs: Math.min(startMs, Math.max(domain.endMs - scale.durationMs, domain.startMs)),
    endMs,
    durationMs: scale.durationMs,
    contentWidth: scale.contentWidth,
    containerWidth: scale.containerWidth,
    pixelsPerMs: scale.pixelsPerMs,
    scrollLeft: safeScrollLeft
  };
}

export function viewportStartToScrollLeft(
  domain: TimelineDomain,
  containerWidth: number,
  requestedDurationMs: number | null,
  startMs: number
): number {
  const scale = computeTimelineScale(domain, containerWidth, requestedDurationMs);
  const maxScroll = Math.max(scale.contentWidth - scale.containerWidth, 0);
  const unclamped = (clamp(startMs, domain.startMs, domain.endMs) - domain.startMs) * scale.pixelsPerMs;
  return clamp(unclamped, 0, maxScroll);
}

function chooseTickStepMs(visibleDurationMs: number): number {
  if (visibleDurationMs <= 30 * 60 * 1000) return 5 * 60 * 1000;
  if (visibleDurationMs <= 2 * ONE_HOUR_MS) return 15 * 60 * 1000;
  if (visibleDurationMs <= 8 * ONE_HOUR_MS) return ONE_HOUR_MS;
  if (visibleDurationMs <= 24 * ONE_HOUR_MS) return 3 * ONE_HOUR_MS;
  if (visibleDurationMs <= 72 * ONE_HOUR_MS) return 6 * ONE_HOUR_MS;
  if (visibleDurationMs <= 7 * 24 * ONE_HOUR_MS) return 12 * ONE_HOUR_MS;
  return 24 * ONE_HOUR_MS;
}

function alignTickStart(startMs: number, stepMs: number): number {
  return Math.floor(startMs / stepMs) * stepMs;
}

function formatTickLabel(timestampMs: number, visibleDurationMs: number, showDates: boolean): string {
  const date = new Date(timestampMs);
  if (showDates || visibleDurationMs >= 24 * ONE_HOUR_MS) {
    return date.toLocaleString([], {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function buildTimelineTicks(
  domain: TimelineDomain,
  visibleDurationMs: number,
  pixelsPerMs: number
): TimelineTick[] {
  const showDates = !isSameDay(domain.startMs, domain.endMs);
  const stepMs = chooseTickStepMs(visibleDurationMs);
  const firstTick = alignTickStart(domain.startMs, stepMs);
  const ticks: TimelineTick[] = [];

  for (let ts = firstTick; ts <= domain.endMs; ts += stepMs) {
    if (ts < domain.startMs) continue;
    ticks.push({
      id: `tick-${ts}`,
      timestampMs: ts,
      leftPx: (ts - domain.startMs) * pixelsPerMs,
      label: formatTickLabel(ts, visibleDurationMs, showDates)
    });
  }

  return ticks;
}

export function isSameDay(a: number, b: number): boolean {
  const first = new Date(a);
  const second = new Date(b);
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

export function formatLocalDateTime(value: number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  try {
    return date.toLocaleString();
  } catch {
    return date.toISOString();
  }
}

export function formatDurationMs(durationMs: number): string {
  const totalMinutes = Math.max(Math.floor(durationMs / (60 * 1000)), 0);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

export function formatLastEventTimestamp(lastEventMs: number | null): string {
  if (lastEventMs == null) return '-';
  const date = new Date(lastEventMs);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  return isToday ? date.toLocaleTimeString() : date.toLocaleString();
}

function truncateLabel(label: string, maxLength: number): string {
  return label.length <= maxLength ? label : `${label.slice(0, maxLength - 3)}...`;
}

export function getVisibleLaneIdsForWindow(
  lanes: TimelineLane[],
  ranges: TimelineRangeItem[],
  points: TimelinePointItem[],
  window: TimelineWindow,
  hideEmptyLanes = false
): Set<string> {
  if (!hideEmptyLanes) {
    return new Set(lanes.map((lane) => lane.id));
  }

  const visibleLaneIds = new Set<string>();
  for (const range of ranges) {
    if (range.endMs >= window.startMs && range.startMs <= window.endMs) {
      visibleLaneIds.add(range.laneId);
    }
  }

  for (const point of points) {
    if (point.timestampMs >= window.startMs && point.timestampMs <= window.endMs) {
      visibleLaneIds.add(point.laneId);
    }
  }

  return visibleLaneIds;
}

export function buildVoiceTimelineModel(
  events: VoiceTimelineEvent[],
  options: {
    deleted?: boolean;
    lastEventTime?: Date | string | number | null;
    nowMs?: number;
    userColorMap?: Record<string, string>;
    userRoleOrderMap?: Record<string, number>;
  } = {}
): VoiceTimelineModel {
  const nowMs = options.nowMs ?? Date.now();
  const deleted = options.deleted ?? false;
  const userColorMap = options.userColorMap ?? {};
  const userRoleOrderMap = options.userRoleOrderMap ?? {};
  const groupedEvents = new Map<string, Array<VoiceTimelineEvent & { timestampMs: number }>>();
  let joinCount = 0;
  let leaveCount = 0;
  let latestEventMs: number | null = null;

  for (const event of events) {
    const timestampMs = normalizeTimestamp(event.timestamp);
    if (timestampMs == null) continue;
    const userKey = event.userId || event.username;
    const entry = { ...event, timestampMs };
    const group = groupedEvents.get(userKey) ?? [];
    group.push(entry);
    groupedEvents.set(userKey, group);
    latestEventMs = latestEventMs == null ? timestampMs : Math.max(latestEventMs, timestampMs);
    if (event.type === 'join') joinCount += 1;
    if (event.type === 'leave') leaveCount += 1;
  }

  const explicitLastEventMs = normalizeTimestamp(options.lastEventTime);
  const lastEventMs = explicitLastEventMs ?? latestEventMs;
  const lanes: VoiceTimelineLane[] = [];
  const ranges: TimelineRangeItem[] = [];

  for (const [userId, userEvents] of groupedEvents.entries()) {
    userEvents.sort((a, b) => a.timestampMs - b.timestampMs);
    const latestEvent = userEvents[userEvents.length - 1];
    const label = latestEvent.latestUsername || latestEvent.username || userId;
    const avatar = latestEvent.latestAvatar || latestEvent.avatar || '';
    const pendingJoins: Array<VoiceTimelineEvent & { timestampMs: number }> = [];
    const sessions: VoiceTimelineSession[] = [];
    let sessionIndex = 0;

    for (const event of userEvents) {
      if (event.type === 'join') {
        pendingJoins.push(event);
        continue;
      }

      const matchingJoin = pendingJoins.shift();
      if (!matchingJoin) continue;
      if (event.timestampMs < matchingJoin.timestampMs) continue;
      sessions.push({
        id: `${userId}-session-${sessionIndex++}`,
        startMs: matchingJoin.timestampMs,
        endMs: event.timestampMs,
        isActive: false,
        originalJoinEvent: matchingJoin,
        originalLeaveEvent: event
      });
    }

    for (const unmatchedJoin of pendingJoins) {
      sessions.push({
        id: `${userId}-session-${sessionIndex++}`,
        startMs: unmatchedJoin.timestampMs,
        endMs: nowMs,
        isActive: true,
        originalJoinEvent: unmatchedJoin
      });
    }

    sessions.sort((a, b) => a.startMs - b.startMs);
    if (sessions.length === 0) continue;

    const isActive = sessions.some((session) => session.isActive);
    const accentColor = userColorMap[userId] || (isActive ? DEFAULT_ACTIVE_COLOR : DEFAULT_ENDED_COLOR);
    const lane: VoiceTimelineLane = {
      id: userId,
      userId,
      label,
      compactLabel: truncateLabel(label, 8),
      avatar,
      accentColor,
      isActive,
      secondaryLabel: isActive ? 'Active now' : undefined,
      sessions
    };

    lanes.push(lane);

    for (const session of sessions) {
      ranges.push({
        id: session.id,
        laneId: userId,
        startMs: session.startMs,
        endMs: session.endMs,
        color: accentColor,
        isActive: session.isActive,
        tooltip: {
          title: session.originalJoinEvent?.username || label,
          subtitle: session.isActive ? 'Active now' : undefined,
          avatar: avatar || null,
          lines: [
            `Join: ${formatLocalDateTime(session.startMs)}`,
            session.isActive ? 'Leave: Still active' : `Leave: ${formatLocalDateTime(session.endMs)}`,
            `Duration: ${formatDurationMs(session.endMs - session.startMs)}`
          ]
        }
      });
    }
  }

  lanes.sort((first, second) => {
    const firstOrder = userRoleOrderMap[first.userId] ?? Number.MAX_SAFE_INTEGER;
    const secondOrder = userRoleOrderMap[second.userId] ?? Number.MAX_SAFE_INTEGER;
    if (firstOrder !== secondOrder) return firstOrder - secondOrder;
    return first.sessions[0].startMs - second.sessions[0].startMs;
  });

  if (ranges.length === 0) {
    const fallbackTime = explicitLastEventMs ?? nowMs;
    return {
      domain: buildTimelineDomain(fallbackTime - FIVE_MINUTES_MS, fallbackTime + FIVE_MINUTES_MS),
      lanes: [],
      ranges: [],
      joinCount,
      leaveCount,
      activeCount: 0,
      uniqueCount: 0,
      lastEventMs
    };
  }

  const earliestStartMs = Math.min(...ranges.map((range) => range.startMs));
  const latestRangeEndMs = Math.max(...ranges.map((range) => range.endMs));
  const effectiveEndMs = deleted
    ? (explicitLastEventMs ?? latestEventMs ?? latestRangeEndMs)
    : Math.max(latestRangeEndMs, nowMs);
  const domain = buildTimelineDomain(
    earliestStartMs - FIVE_MINUTES_MS,
    effectiveEndMs + FIVE_MINUTES_MS
  );

  return {
    domain,
    lanes,
    ranges,
    joinCount,
    leaveCount,
    activeCount: lanes.filter((lane) => lane.isActive).length,
    uniqueCount: lanes.length,
    lastEventMs
  };
}

function getEventTypeColor(type: string): string {
  switch (type.toLowerCase()) {
    case 'voicejoin':
    case 'voice_join':
      return 'hsl(var(--chart-2))';
    case 'voiceleave':
    case 'voice_leave':
      return 'hsl(var(--chart-3))';
    case 'basicmessage':
    case 'basic_message':
      return 'hsl(var(--chart-1))';
    case 'reactionadd':
    case 'reaction_add':
      return 'hsl(var(--chart-5))';
    default:
      return DEFAULT_POINT_COLOR;
  }
}

function getEventTypeLabel(type: string): string {
  switch (type.toLowerCase()) {
    case 'voicejoin':
      return 'Voice Join';
    case 'voiceleave':
      return 'Voice Leave';
    case 'basicmessage':
      return 'Messages';
    case 'reactionadd':
      return 'Reactions';
    case 'other':
      return 'Other';
    default:
      return type || 'Other';
  }
}

function normalizeEventType(type: string): string {
  const normalized = (type || 'other').toLowerCase();
  return EVENT_TYPE_ORDER.includes(normalized) ? normalized : 'other';
}

export function buildEventTimelineModel(
  events: AnalyticsTimelineEvent[],
  options: {
    lookbackHours?: number;
    nowMs?: number;
  } = {}
): EventTimelineModel {
  const nowMs = options.nowMs ?? Date.now();
  const lookbackHours = options.lookbackHours ?? 48;
  const lookbackStartMs = nowMs - lookbackHours * ONE_HOUR_MS;
  const filteredEvents = events
    .map((event, index) => {
      const timestampMs = normalizeTimestamp(event.timestamp);
      return timestampMs == null
        ? null
        : { ...event, timestampMs, laneId: normalizeEventType(event.type), id: `event-${index}` };
    })
    .filter((event): event is AnalyticsTimelineEvent & { timestampMs: number; laneId: string; id: string } => {
      return !!event && event.timestampMs >= lookbackStartMs;
    });

  const laneIds = new Set<string>(EVENT_TYPE_ORDER);
  filteredEvents.forEach((event) => laneIds.add(event.laneId));
  const orderedLaneIds = [...EVENT_TYPE_ORDER];
  if (laneIds.has('other')) orderedLaneIds.push('other');

  const lanes: TimelineLane[] = orderedLaneIds.map((laneId) => ({
    id: laneId,
    label: getEventTypeLabel(laneId),
    compactLabel: getEventTypeLabel(laneId),
    accentColor: getEventTypeColor(laneId)
  }));

  const points: TimelinePointItem[] = filteredEvents.map((event) => ({
    id: event.id,
    laneId: event.laneId,
    timestampMs: event.timestampMs,
    color: getEventTypeColor(event.type),
    tooltip: {
      title: getEventTypeLabel(event.type),
      lines: [
        `Time: ${formatLocalDateTime(event.timestampMs)}`,
        event.channelId ? `Channel: ${event.channelId}` : 'Channel: Unknown'
      ]
    }
  }));

  if (points.length === 0) {
    const domain = buildTimelineDomain(lookbackStartMs - THIRTY_MINUTES_MS, nowMs + THIRTY_MINUTES_MS);
    return { domain, lanes, points: [] };
  }

  const minPointMs = Math.min(...points.map((point) => point.timestampMs), lookbackStartMs);
  const maxPointMs = Math.max(...points.map((point) => point.timestampMs), nowMs);
  const domain = buildTimelineDomain(minPointMs - THIRTY_MINUTES_MS, maxPointMs + THIRTY_MINUTES_MS);
  return { domain, lanes, points };
}
