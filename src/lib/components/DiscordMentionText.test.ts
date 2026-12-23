import { render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DiscordMentionText from './DiscordMentionText.svelte';
import {
  resetDiscordMentionStore,
  seedGuild,
  setCurrentGuildMentionServer
} from '$lib/stores/discordMentionStore';

vi.mock('$app/environment', () => ({ browser: true }));

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

describe('DiscordMentionText', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    resetDiscordMentionStore();
    setCurrentGuildMentionServer('guild-1');
    seedGuild('guild-1', {
      roles: [{ object_id: '7', object_name: 'Raid Lead' }],
      channels: [{ object_id: '8', object_name: 'ops-room' }]
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    resetDiscordMentionStore();
  });

  it('hydrates unresolved users and preserves whitespace', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          '42': { object_id: '42', object_name: 'Pilot', user_name: 'pilot' }
        }
      })
    });

    render(DiscordMentionText, {
      props: {
        content: 'Hello <@42>\n<#8> <@&7>',
        tag: 'p',
        class: 'whitespace-pre-wrap'
      }
    });

    const paragraph = screen.getByText(
      (value) => value.includes('<@42>') && value.includes('#ops-room @Raid Lead')
    );
    expect(paragraph).toBeInTheDocument();
    expect(paragraph.textContent).toContain('\n#ops-room @Raid Lead');

    await vi.runAllTimersAsync();
    await waitFor(() => {
      expect(screen.getByText('Hello @Pilot #ops-room @Raid Lead')).toBeInTheDocument();
    });
  });
});
