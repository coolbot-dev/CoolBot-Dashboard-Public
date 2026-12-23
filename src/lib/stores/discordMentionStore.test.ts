import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true }));

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

describe('discordMentionStore', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    const mod = await import('./discordMentionStore');
    mod.resetDiscordMentionStore();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('seeds roles and channels from server data', async () => {
    const mod = await import('./discordMentionStore');
    mod.seedGuild('guild-1', {
      roles: [{ object_id: '10', object_name: 'Officer' }],
      channels: [{ object_id: '20', object_name: 'ops' }]
    });

    const state = get(mod.discordMentionStore as any)['guild-1'];
    expect(state.directory.rolesById['10']).toBe('Officer');
    expect(state.directory.channelsById['20']).toBe('ops');
  });

  it('batches unresolved user lookups once per guild', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          '100': { object_id: '100', object_name: 'Alpha', user_name: 'alpha' },
          '200': { object_id: '200', global_name: 'Bravo', user_name: 'bravo' }
        }
      })
    });

    const mod = await import('./discordMentionStore');
    await mod.ensureUsers('guild-1', ['100']);
    await mod.ensureUsers('guild-1', ['100', '200']);
    await vi.runAllTimersAsync();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bulk-members',
      expect.objectContaining({
        method: 'POST'
      })
    );

    const state = get(mod.discordMentionStore as any)['guild-1'];
    expect(state.directory.usersById['100'].displayName).toBe('Alpha');
    expect(state.directory.usersById['200'].displayName).toBe('Bravo');
  });

  it('merges existing user directory data without a fetch', async () => {
    const mod = await import('./discordMentionStore');
    mod.mergeUsers('guild-1', {
      '300': { id: '300', displayName: 'Charlie', username: 'charlie', avatarUrl: null }
    });

    const state = get(mod.discordMentionStore as any)['guild-1'];
    expect(state.directory.usersById['300'].displayName).toBe('Charlie');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('records failed user lookups and keeps raw tokens eligible for fallback rendering', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });

    const mod = await import('./discordMentionStore');
    await mod.ensureUsers('guild-1', ['999']);
    await vi.runAllTimersAsync();

    const state = get(mod.discordMentionStore as any)['guild-1'];
    expect(state.failedUserIds['999']).toBe(true);
    expect(state.directory.usersById['999']).toBeUndefined();
  });
});
