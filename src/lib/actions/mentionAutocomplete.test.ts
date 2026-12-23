import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MentionAutocompleteHarness from './MentionAutocompleteHarness.svelte';
import {
  getGuildMentionStateSnapshot,
  resetDiscordMentionStore,
  seedGuild
} from '$lib/stores/discordMentionStore';

vi.mock('$app/environment', () => ({ browser: true }));

const fetchMock = vi.fn();

describe('mentionAutocompleteAction', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal(
      'requestAnimationFrame',
      ((callback: FrameRequestCallback) => {
        callback(performance.now());
        return 1;
      }) as typeof requestAnimationFrame
    );
    fetchMock.mockReset();
    resetDiscordMentionStore();
    seedGuild('guild-1', {
      textChannels: [{ object_id: '10', object_name: 'ops-room', type: 0 }],
      roles: [{ object_id: '20', object_name: 'Raid Lead' }]
    });
  });

  it('inserts cached channel mentions into shared inputs', async () => {
    render(MentionAutocompleteHarness, { props: { serverId: 'guild-1' } });

    const input = screen.getByTestId('mention-input') as HTMLInputElement;
    await fireEvent.focus(input);
    input.value = 'Ping #op';
    input.setSelectionRange(input.value.length, input.value.length);
    await fireEvent.input(input);

    expect(await screen.findByText('#ops-room')).toBeInTheDocument();

    await fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => {
      expect(input.value).toBe('Ping <#10> ');
    });
  });

  it('searches users for @ mentions and merges them into the mention store', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/guild-member-search') {
        return {
          ok: true,
          json: async () => ({
            success: true,
            members: [
              {
                id: '42',
                displayName: 'Pilot',
                username: 'pilot',
                avatarUrl: 'https://cdn.example.com/pilot.png'
              }
            ]
          })
        };
      }

      return {
        ok: true,
        json: async () => ({ success: true, data: { textChannels: [], roles: [] } })
      };
    });

    render(MentionAutocompleteHarness, { props: { serverId: 'guild-1' } });

    const textarea = screen.getByTestId('mention-textarea') as HTMLTextAreaElement;
    textarea.focus();
    await fireEvent.focus(textarea);
    expect(document.activeElement).toBe(textarea);
    textarea.value = 'Hello @pi';
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    await fireEvent.input(textarea);

    await new Promise((resolve) => setTimeout(resolve, 250));
    await waitFor(() => {
      expect(getGuildMentionStateSnapshot('guild-1').directory.usersById['42']?.displayName).toBe(
        'Pilot'
      );
    });
    await fireEvent.click(textarea);
    expect(screen.getByText('@Pilot')).toBeInTheDocument();
    const suggestionAvatar = document.querySelector(
      '[data-mention-suggestion="user"] img'
    ) as HTMLImageElement | null;
    expect(suggestionAvatar?.getAttribute('src')).toBe('https://cdn.example.com/pilot.png');

    const userSuggestion = document.querySelector(
      '[data-mention-suggestion="user"]'
    ) as HTMLButtonElement | null;
    expect(userSuggestion).toBeTruthy();
    await fireEvent.click(userSuggestion!);

    await waitFor(() => {
      expect(textarea.value).toBe('Hello <@42> ');
    });
  });
});
