export type MentionAutocompleteTrigger = '@' | '#';

export interface ActiveMentionTarget {
  trigger: MentionAutocompleteTrigger;
  query: string;
  replaceStart: number;
  replaceEnd: number;
}

export interface MentionSuggestion {
  id: string;
  label: string;
  secondary?: string;
  avatarUrl?: string | null;
  kind: 'user' | 'role' | 'channel';
}

const QUERY_CHARACTER_PATTERN = /[A-Za-z0-9_-]/;
const WORD_CHARACTER_PATTERN = /[A-Za-z0-9_]/;
const PUNCTUATION_AFTER_INSERT_PATTERN = /[\s.,!?;:)\]}>]/;

function isQueryCharacter(value: string): boolean {
  return QUERY_CHARACTER_PATTERN.test(value);
}

function isWordCharacter(value: string): boolean {
  return WORD_CHARACTER_PATTERN.test(value);
}

export function isPunctuationOrWhitespaceAfterMention(value: string): boolean {
  return PUNCTUATION_AFTER_INSERT_PATTERN.test(value);
}

export function isInsideRawDiscordMention(text: string, caret: number): boolean {
  const openIndex = text.lastIndexOf('<', Math.max(0, caret - 1));
  if (openIndex === -1) {
    return false;
  }

  const closeIndex = text.lastIndexOf('>', Math.max(0, caret - 1));
  if (closeIndex > openIndex) {
    return false;
  }

  const snippet = text.slice(openIndex, caret);
  return /^<(@!?|@&|#)[^>\s]*$/u.test(snippet);
}

export function isInsideLiquidTag(text: string, caret: number): boolean {
  const beforeCaret = text.slice(0, caret);
  const lastOpenOutput = beforeCaret.lastIndexOf('{{');
  const lastCloseOutput = beforeCaret.lastIndexOf('}}');
  if (lastOpenOutput > lastCloseOutput) {
    return true;
  }

  const lastOpenStatement = beforeCaret.lastIndexOf('{%');
  const lastCloseStatement = beforeCaret.lastIndexOf('%}');
  return lastOpenStatement > lastCloseStatement;
}

export function getActiveMentionTarget(
  text: string,
  caret: number,
  options: { suppressInLiquid?: boolean } = {}
): ActiveMentionTarget | null {
  if (caret < 0 || caret > text.length) {
    return null;
  }

  if (options.suppressInLiquid && isInsideLiquidTag(text, caret)) {
    return null;
  }

  if (isInsideRawDiscordMention(text, caret)) {
    return null;
  }

  const beforeCaret = text.slice(0, caret);
  let cursor = beforeCaret.length - 1;

  while (cursor >= 0 && isQueryCharacter(beforeCaret[cursor] ?? '')) {
    cursor -= 1;
  }

  const triggerIndex = cursor;
  const trigger = beforeCaret[triggerIndex] as MentionAutocompleteTrigger | undefined;
  if (trigger !== '@' && trigger !== '#') {
    return null;
  }

  const previous = beforeCaret[triggerIndex - 1] ?? '';
  if (isWordCharacter(previous)) {
    return null;
  }

  const query = beforeCaret.slice(triggerIndex + 1);
  if ([...query].some((character) => !isQueryCharacter(character))) {
    return null;
  }

  return {
    trigger,
    query,
    replaceStart: triggerIndex,
    replaceEnd: caret
  };
}

export function applyMentionSuggestion(
  value: string,
  target: ActiveMentionTarget,
  suggestion: MentionSuggestion,
  caret: number
): { value: string; caret: number } {
  const token =
    suggestion.kind === 'channel'
      ? `<#${suggestion.id}>`
      : suggestion.kind === 'role'
        ? `<@&${suggestion.id}>`
        : `<@${suggestion.id}>`;

  const before = value.slice(0, target.replaceStart);
  const after = value.slice(target.replaceEnd);
  const nextChar = after[0] ?? '';
  const trailingSpace = nextChar && isPunctuationOrWhitespaceAfterMention(nextChar) ? '' : ' ';
  const nextValue = `${before}${token}${trailingSpace}${after}`;
  const nextCaret = before.length + token.length + trailingSpace.length;

  return {
    value: nextValue,
    caret: nextCaret
  };
}
