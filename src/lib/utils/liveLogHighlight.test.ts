import { describe, expect, it } from 'vitest';
import { highlightLogText } from './liveLogHighlight';

describe('highlightLogText', () => {
	it('returns the original text when no search term is provided', () => {
		expect(highlightLogText('hello world', '')).toEqual([{ text: 'hello world', matches: false }]);
	});

	it('splits matching text into safe text segments', () => {
		expect(highlightLogText('alpha beta alpha', 'alpha')).toEqual([
			{ text: 'alpha', matches: true },
			{ text: ' beta ', matches: false },
			{ text: 'alpha', matches: true }
		]);
	});

	it('preserves raw html-like content as text instead of generating markup', () => {
		expect(highlightLogText('<img src=x onerror=alert(1)> boom', 'boom')).toEqual([
			{ text: '<img src=x onerror=alert(1)> ', matches: false },
			{ text: 'boom', matches: true }
		]);
	});
});
