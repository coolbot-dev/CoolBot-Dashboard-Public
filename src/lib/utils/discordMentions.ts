export type DiscordMentionKind = 'user' | 'role' | 'channel';

export interface MentionUser {
  id: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
}

export interface GuildMentionDirectory {
  rolesById: Record<string, string>;
  channelsById: Record<string, string>;
  usersById: Record<string, MentionUser>;
}

export interface DiscordMentionToken {
  kind: DiscordMentionKind;
  id: string;
  raw: string;
}

interface ReplaceDiscordMentionOptions {
  escapeMarkdown?: boolean;
  escapeHtml?: boolean;
}

const DISCORD_MENTION_PATTERN = /<@!?(\d+)>|<@&(\d+)>|<#(\d+)>/g;
const MARKDOWN_ESCAPE_PATTERN = /([\\`*_{}\[\]()#+.!|~-])/g;
const HTML_ESCAPE_PATTERN = /[&<>"']/g;

const EMPTY_DIRECTORY: GuildMentionDirectory = {
  rolesById: {},
  channelsById: {},
  usersById: {}
};

function escapeMarkdownLabel(text: string): string {
  return text.replace(MARKDOWN_ESCAPE_PATTERN, '\\$1');
}

function escapeHtmlLabel(text: string): string {
  return text.replace(HTML_ESCAPE_PATTERN, (match) => {
    switch (match) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#039;';
      default:
        return match;
    }
  });
}

export function hasDiscordMentionSyntax(text: string): boolean {
  if (!text) return false;
  DISCORD_MENTION_PATTERN.lastIndex = 0;
  const found = DISCORD_MENTION_PATTERN.test(text);
  DISCORD_MENTION_PATTERN.lastIndex = 0;
  return found;
}

export function parseDiscordMentionTokens(text: string): DiscordMentionToken[] {
  if (!text) return [];

  DISCORD_MENTION_PATTERN.lastIndex = 0;
  const tokens: DiscordMentionToken[] = [];
  let match: RegExpExecArray | null = null;

  while ((match = DISCORD_MENTION_PATTERN.exec(text)) !== null) {
    if (match[1]) {
      tokens.push({ kind: 'user', id: match[1], raw: match[0] });
      continue;
    }
    if (match[2]) {
      tokens.push({ kind: 'role', id: match[2], raw: match[0] });
      continue;
    }
    if (match[3]) {
      tokens.push({ kind: 'channel', id: match[3], raw: match[0] });
    }
  }

  DISCORD_MENTION_PATTERN.lastIndex = 0;
  return tokens;
}

export function extractDiscordUserIds(text: string): string[] {
  const ids = new Set<string>();
  parseDiscordMentionTokens(text).forEach((token) => {
    if (token.kind === 'user' && token.id) {
      ids.add(token.id);
    }
  });
  return [...ids];
}

export function createEmptyGuildMentionDirectory(): GuildMentionDirectory {
  return {
    rolesById: {},
    channelsById: {},
    usersById: {}
  };
}

export function resolveDiscordMentionLabel(
  token: DiscordMentionToken,
  directory: GuildMentionDirectory | null | undefined
): string | null {
  const safeDirectory = directory ?? EMPTY_DIRECTORY;

  if (token.kind === 'user') {
    const user = safeDirectory.usersById[token.id];
    return user?.displayName ? `@${user.displayName}` : null;
  }

  if (token.kind === 'role') {
    const roleName = safeDirectory.rolesById[token.id];
    return roleName ? `@${roleName}` : null;
  }

  const channelName = safeDirectory.channelsById[token.id];
  return channelName ? `#${channelName}` : null;
}

export function replaceDiscordMentions(
  text: string,
  directory: GuildMentionDirectory | null | undefined,
  options: ReplaceDiscordMentionOptions = {}
): string {
  if (!text || !directory) return text;

  DISCORD_MENTION_PATTERN.lastIndex = 0;
  const output = text.replace(DISCORD_MENTION_PATTERN, (raw, userId, roleId, channelId) => {
    const token: DiscordMentionToken = userId
      ? { kind: 'user', id: userId, raw }
      : roleId
        ? { kind: 'role', id: roleId, raw }
        : { kind: 'channel', id: channelId, raw };

    const resolved = resolveDiscordMentionLabel(token, directory);
    if (!resolved) return raw;

    let next = resolved;
    if (options.escapeMarkdown) {
      const prefix = next.startsWith('#') || next.startsWith('@') ? next[0] : '';
      const rest = prefix ? next.slice(1) : next;
      next = `${prefix}${escapeMarkdownLabel(rest)}`;
    }
    if (options.escapeHtml) {
      next = escapeHtmlLabel(next);
    }
    return next;
  });

  DISCORD_MENTION_PATTERN.lastIndex = 0;
  return output;
}

