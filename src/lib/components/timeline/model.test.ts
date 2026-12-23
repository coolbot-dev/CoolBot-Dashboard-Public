import { describe, expect, it } from 'vitest';
import {
  FIVE_MINUTES_MS,
  ONE_HOUR_MS,
  buildEventTimelineModel,
  buildTimelineDomain,
  buildVoiceTimelineModel,
  getVisibleLaneIdsForWindow,
  getViewportFromScroll,
  viewportStartToScrollLeft
} from './model.js';

const NOW_MS = Date.parse('2026-03-10T18:00:00.000Z');

describe('timeline model helpers', () => {
  it('pairs voice sessions, keeps active users, and sorts by role order', () => {
    const model = buildVoiceTimelineModel(
      [
        {
          type: 'join',
          username: 'Alpha',
          avatar: '',
          timestamp: '2026-03-10T15:00:00.000Z',
          channel: 'Ops',
          userId: 'alpha'
        },
        {
          type: 'leave',
          username: 'Alpha',
          avatar: '',
          timestamp: '2026-03-10T16:00:00.000Z',
          channel: 'Ops',
          userId: 'alpha'
        },
        {
          type: 'join',
          username: 'Bravo',
          avatar: '',
          timestamp: '2026-03-10T15:30:00.000Z',
          channel: 'Ops',
          userId: 'bravo'
        }
      ],
      {
        nowMs: NOW_MS,
        userRoleOrderMap: { bravo: 0, alpha: 1 }
      }
    );

    expect(model.joinCount).toBe(2);
    expect(model.leaveCount).toBe(1);
    expect(model.activeCount).toBe(1);
    expect(model.uniqueCount).toBe(2);
    expect(model.lanes.map((lane) => lane.userId)).toEqual(['bravo', 'alpha']);
    expect(model.ranges).toHaveLength(2);
    expect(model.domain.endMs).toBe(NOW_MS + FIVE_MINUTES_MS);
  });

  it('clamps deleted voice timelines to the last event time', () => {
    const deletedAt = Date.parse('2026-03-10T17:00:00.000Z');
    const model = buildVoiceTimelineModel(
      [
        {
          type: 'join',
          username: 'Alpha',
          avatar: '',
          timestamp: '2026-03-10T15:00:00.000Z',
          channel: 'Ops',
          userId: 'alpha'
        },
        {
          type: 'leave',
          username: 'Alpha',
          avatar: '',
          timestamp: '2026-03-10T16:00:00.000Z',
          channel: 'Ops',
          userId: 'alpha'
        }
      ],
      {
        deleted: true,
        lastEventTime: deletedAt,
        nowMs: NOW_MS
      }
    );

    expect(model.domain.endMs).toBe(deletedAt + FIVE_MINUTES_MS);
    expect(model.activeCount).toBe(0);
  });

  it('filters activity events to the last 48 hours and computes viewport math', () => {
    const eventModel = buildEventTimelineModel(
      [
        { type: 'basicmessage', timestamp: NOW_MS - ONE_HOUR_MS, channelId: '123' },
        { type: 'reactionadd', timestamp: NOW_MS - 60 * ONE_HOUR_MS, channelId: 'old' }
      ],
      { nowMs: NOW_MS, lookbackHours: 48 }
    );

    expect(eventModel.points).toHaveLength(1);
    expect(eventModel.points[0]?.laneId).toBe('basicmessage');

    const domain = buildTimelineDomain(0, 6 * ONE_HOUR_MS);
    const viewport = getViewportFromScroll(domain, 600, ONE_HOUR_MS, 300);
    expect(viewport.durationMs).toBe(ONE_HOUR_MS);
    expect(viewport.startMs).toBeCloseTo(30 * 60 * 1000);
    expect(viewportStartToScrollLeft(domain, 600, ONE_HOUR_MS, 2 * ONE_HOUR_MS)).toBe(1200);
  });

  it('can collapse lanes that have no visible items in the current window', () => {
    const visibleLaneIds = getVisibleLaneIdsForWindow(
      [
        { id: 'alpha', label: 'Alpha' },
        { id: 'bravo', label: 'Bravo' }
      ],
      [
        {
          id: 'range-alpha',
          laneId: 'alpha',
          startMs: 10,
          endMs: 20,
          tooltip: { title: 'Alpha' }
        }
      ],
      [
        {
          id: 'point-bravo',
          laneId: 'bravo',
          timestampMs: 75,
          tooltip: { title: 'Bravo' }
        }
      ],
      { startMs: 0, endMs: 30 },
      true
    );

    expect([...visibleLaneIds]).toEqual(['alpha']);
  });
});
