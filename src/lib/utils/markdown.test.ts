import { describe, expect, it } from 'vitest';
import { renderMarkdown, renderRichContent } from './markdown';

const mentionDirectory = {
  rolesById: { '2': 'Officer' },
  channelsById: { '3': 'ops-room' },
  usersById: {
    '1': {
      id: '1',
      displayName: 'Alpha',
      username: 'alpha',
      avatarUrl: null
    }
  }
};

describe('markdown utilities', () => {
  it('renders markdown while preserving Discord angle-bracket syntax and stripping raw HTML tags', () => {
    const html = renderMarkdown('**Status** <@123456789> <script>alert(1)</script> <b>bold</b>');

    expect(html).toContain('<strong>Status</strong>');
    expect(html).toContain('&lt;@123456789&gt;');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<b>');
  });

  it('resolves mentions when a guild mention directory is provided', () => {
    const html = renderMarkdown('Ping <@1> in <#3> with <@&2>.', { mentionDirectory });

    expect(html).toContain('@Alpha');
    expect(html).toContain('#ops-room');
    expect(html).toContain('@Officer');
    expect(html).not.toContain('&lt;@1&gt;');
  });

  it('sanitizes rich HTML content before rendering', () => {
    const html = renderRichContent(
      '<p>Hello</p><img src="javascript:alert(1)" onerror="boom()"><a href="javascript:alert(1)">bad</a><input type="checkbox" checked disabled data-type="taskItem">',
      { allowImages: true }
    );

    expect(html).toContain('<p>Hello</p>');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('<a href=');
    expect(html).toContain('<input type="checkbox" checked disabled data-type="taskItem">');
  });

  it('resolves mentions in rich HTML text nodes when a mention directory is provided', () => {
    const html = renderRichContent('<p>Hello <@1> in <#3></p>', { mentionDirectory });

    expect(html).toContain('<p>Hello @Alpha in #ops-room</p>');
  });

  it('uses the markdown renderer for non-HTML content in rich content mode', () => {
    const html = renderRichContent('# Knowledge Base', { allowImages: true });

    expect(html).toContain('<h1>Knowledge Base</h1>');
  });
});
