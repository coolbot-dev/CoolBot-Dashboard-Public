import { describe, expect, it } from 'vitest';
import {
  applyMentionSuggestion,
  getActiveMentionTarget
} from './mentionAutocomplete';

describe('mention autocomplete utilities', () => {
  it('detects # and @ triggers at token boundaries', () => {
    expect(getActiveMentionTarget('Go to #ops', 'Go to #ops'.length)).toEqual({
      trigger: '#',
      query: 'ops',
      replaceStart: 6,
      replaceEnd: 10
    });

    expect(getActiveMentionTarget('Ping @al', 'Ping @al'.length)).toEqual({
      trigger: '@',
      query: 'al',
      replaceStart: 5,
      replaceEnd: 8
    });
  });

  it('ignores mid-word and email @ usage', () => {
    expect(getActiveMentionTarget('email@test.com', 'email@test.com'.length)).toBeNull();
    expect(getActiveMentionTarget('foo@bar', 'foo@bar'.length)).toBeNull();
  });

  it('stops when punctuation or whitespace break the query token', () => {
    expect(getActiveMentionTarget('Ping @al!', 'Ping @al!'.length)).toBeNull();
    expect(getActiveMentionTarget('Ping @al ', 'Ping @al '.length)).toBeNull();
    expect(getActiveMentionTarget('Ping @', 'Ping @'.length)).toEqual({
      trigger: '@',
      query: '',
      replaceStart: 5,
      replaceEnd: 6
    });
  });

  it('suppresses autocomplete inside raw discord mentions and liquid tags', () => {
    expect(getActiveMentionTarget('Already <@123', 'Already <@123'.length)).toBeNull();
    expect(
      getActiveMentionTarget('Hello {{ user.@name }}', 'Hello {{ user.@name }}'.length, {
        suppressInLiquid: true
      })
    ).toBeNull();
  });

  it('inserts the correct raw token and trailing space', () => {
    const result = applyMentionSuggestion(
      'Hello @pi',
      {
        trigger: '@',
        query: 'pi',
        replaceStart: 6,
        replaceEnd: 9
      },
      {
        id: '42',
        label: '@Pilot',
        kind: 'user'
      },
      9
    );

    expect(result).toEqual({
      value: 'Hello <@42> ',
      caret: 12
    });
  });
});
