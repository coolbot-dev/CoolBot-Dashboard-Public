import { describe, expect, it } from 'vitest';
import {
  extractDiscordUserIds,
  hasDiscordMentionSyntax,
  parseDiscordMentionTokens,
  replaceDiscordMentions,
  type GuildMentionDirectory
} from './discordMentions';

const directory: GuildMentionDirectory = {
  rolesById: { '222': 'Raid Lead' },
  channelsById: { '333': 'ops-room' },
  usersById: {
    '111': {
      id: '111',
      displayName: 'Alpha*Beta',
      username: 'alpha',
      avatarUrl: null
    }
  }
};

describe('discord mention utilities', () => {
  it('parses user, role, and channel mentions', () => {
    expect(parseDiscordMentionTokens('Hi <@111> <@!111> <@&222> <#333>')).toEqual([
      { kind: 'user', id: '111', raw: '<@111>' },
      { kind: 'user', id: '111', raw: '<@!111>' },
      { kind: 'role', id: '222', raw: '<@&222>' },
      { kind: 'channel', id: '333', raw: '<#333>' }
    ]);
  });

  it('extracts unique user ids only', () => {
    expect(extractDiscordUserIds('<@111> <@!111> <@&222> <#333>')).toEqual(['111']);
  });

  it('detects mention syntax repeatedly without leaking regex state', () => {
    expect(hasDiscordMentionSyntax('before <@111> after')).toBe(true);
    expect(hasDiscordMentionSyntax('before <@111> after')).toBe(true);
    expect(hasDiscordMentionSyntax('no mentions')).toBe(false);
  });

  it('replaces known mentions and preserves unknown ones', () => {
    expect(replaceDiscordMentions('Hello <@111> <@&222> in <#333> and <@999>.', directory)).toBe(
      'Hello @Alpha*Beta @Raid Lead in #ops-room and <@999>.'
    );
  });

  it('escapes markdown-sensitive characters in resolved labels when requested', () => {
    expect(replaceDiscordMentions('Hi <@111>', directory, { escapeMarkdown: true })).toBe(
      'Hi @Alpha\\*Beta'
    );
  });
});
