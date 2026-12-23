import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EventsTimelinePanel from './EventsTimelinePanel.svelte';

const now = Date.parse('2026-03-10T18:00:00.000Z');

describe('EventsTimelinePanel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the recent activity timeline and filters out events older than 48 hours', async () => {
    render(EventsTimelinePanel, {
      props: {
        events: [
          { type: 'basicmessage', channelId: 'recent', timestamp: new Date(now - 2 * 60 * 60 * 1000) },
          { type: 'reactionadd', channelId: 'old', timestamp: new Date(now - 72 * 60 * 60 * 1000) }
        ]
      }
    });

    expect(screen.getByText('Events Timeline (Last 48 Hours)')).toBeInTheDocument();
    expect(document.querySelector('[data-testid="timeline-lane-basicmessage"]')).toBeInTheDocument();
    expect(document.querySelector('[data-testid="timeline-lane-reactionadd"]')).toBeInTheDocument();
    expect(document.querySelector('[data-testid^="timeline-avatar-"]')).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-testid^="timeline-point-"]')).toHaveLength(1);

    const point = document.querySelector('[data-testid="timeline-point-event-0"]');
    expect(point).toBeInTheDocument();
    if (point) {
      await fireEvent.mouseEnter(point);
    }
    expect(screen.getByTestId('timeline-hover-tooltip')).toBeInTheDocument();
  });
});
