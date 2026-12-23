import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import VoiceTimelinePanel from './VoiceTimelinePanel.svelte';

const voiceEvents = [
  {
    type: 'join' as const,
    username: 'Alpha',
    avatar: '',
    timestamp: new Date('2026-03-10T14:00:00.000Z'),
    channel: 'Ops',
    userId: 'alpha'
  },
  {
    type: 'leave' as const,
    username: 'Alpha',
    avatar: '',
    timestamp: new Date('2026-03-10T15:00:00.000Z'),
    channel: 'Ops',
    userId: 'alpha'
  },
  {
    type: 'join' as const,
    username: 'Bravo',
    avatar: '',
    timestamp: new Date('2026-03-10T14:15:00.000Z'),
    channel: 'Ops',
    userId: 'bravo'
  }
];

describe('VoiceTimelinePanel', () => {
  it('renders the detailed voice timeline with export enabled', async () => {
    render(VoiceTimelinePanel, {
      props: {
        channelName: 'Operations',
        events: voiceEvents,
        userRoleOrderMap: { bravo: 0, alpha: 1 }
      }
    });

    expect(screen.getByText('Voice Channel Timeline: Operations')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save events/i })).toBeInTheDocument();
    expect(screen.getByText('Total Joins')).toBeInTheDocument();

    const laneNodes = document.querySelectorAll('[data-testid^="timeline-lane-"]');
    expect(Array.from(laneNodes).map((node) => node.getAttribute('data-testid'))).toEqual([
      'timeline-lane-bravo',
      'timeline-lane-alpha'
    ]);

    await fireEvent.mouseEnter(document.querySelector('[data-testid="timeline-range-alpha-session-0"]') as Element);
    expect(screen.getByTestId('timeline-hover-tooltip')).toBeInTheDocument();
    expect(screen.getByText(/Join:/)).toBeInTheDocument();

    const axisViewport = screen.getByTestId('timeline-axis-viewport');
    const allButton = screen.getByRole('button', { name: 'All' });
    const zoomButton = screen.getByRole('button', { name: '24h' });
    expect(allButton).toHaveAttribute('aria-pressed', 'true');
    await fireEvent.wheel(axisViewport, { deltaY: -160, clientX: 320 });
    expect(zoomButton).toHaveAttribute('aria-pressed', 'true');

    const scroller = screen.getByTestId('timeline-scroll-region');
    await fireEvent.pointerDown(scroller, { button: 0, pointerId: 1, clientX: 320 });
    await fireEvent.pointerMove(scroller, { pointerId: 1, clientX: 120 });
    await fireEvent.pointerUp(scroller, { pointerId: 1, clientX: 120 });
    expect(scroller.scrollLeft).toBeGreaterThan(0);
    expect(screen.getByTestId('timeline-axis-track').getAttribute('style')).toContain(
      `translateX(-${scroller.scrollLeft}px)`
    );

    await fireEvent.click(screen.getByRole('button', { name: /save events/i }));
    expect(screen.getByText('Select a time range to export voice timeline events.')).toBeInTheDocument();
  });

  it('supports the embedded activity-search configuration without stats or export', () => {
    render(VoiceTimelinePanel, {
      props: {
        channelName: 'Activity Search',
        events: voiceEvents,
        showSave: false,
        showStats: false,
        deleted: true
      }
    });

    expect(screen.queryByRole('button', { name: /save events/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Total Joins')).not.toBeInTheDocument();
    expect(screen.getByText('Voice Channel Timeline: Activity Search')).toBeInTheDocument();
  });
});
