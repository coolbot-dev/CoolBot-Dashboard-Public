import { marked } from 'marked';
import { getCurrentGuildMentionDirectory } from '$lib/stores/discordMentionStore';
import { replaceDiscordMentions, type GuildMentionDirectory } from './discordMentions';

export interface RenderMarkdownOptions {
  allowImages?: boolean;
  mentionDirectory?: GuildMentionDirectory | null;
}

interface SanitizeHtmlOptions {
  allowedTags: readonly string[];
  allowedAttributes: readonly string[];
  allowDataAttributes?: boolean;
  allowAriaAttributes?: boolean;
}

const VOID_TAGS = new Set(['br', 'hr', 'img', 'input']);
const MARKDOWN_ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'em',
  'u',
  's',
  'del',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'a',
  'code',
  'pre',
  'blockquote',
  'hr',
  'small'
] as const;
const MARKDOWN_ALLOWED_ATTRIBUTES = ['href', 'target', 'rel'] as const;
const RICH_CONTENT_ALLOWED_TAGS = [
  ...MARKDOWN_ALLOWED_TAGS,
  'div',
  'span',
  'table',
  'thead',
  'tbody',
  'tr',
  'td',
  'th',
  'img',
  'input',
  'label',
  'figure',
  'figcaption',
  'sup',
  'sub',
  'mark'
] as const;
const RICH_CONTENT_ALLOWED_ATTRIBUTES = [
  ...MARKDOWN_ALLOWED_ATTRIBUTES,
  'src',
  'alt',
  'title',
  'class',
  'id',
  'type',
  'checked',
  'disabled',
  'colspan',
  'rowspan',
  'aria-label',
  'aria-checked'
] as const;

function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, (match) => map[match]);
}

function escapeAttribute(value: string): string {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

const DISCORD_PLACEHOLDER_PREFIX = '\uFDDE';

function preserveDiscordAngleBrackets(text: string): { text: string; restores: string[] } {
  const restores: string[] = [];
  const replacer = (match: string) => {
    const index = restores.length;
    restores.push(match);
    return `${DISCORD_PLACEHOLDER_PREFIX}${index}\uFDDF`;
  };

  text = text.replace(/<@!\d+>/g, replacer);
  text = text.replace(/<@&\d+>/g, replacer);
  text = text.replace(/<@\d+>/g, replacer);
  text = text.replace(/<#\d+>/g, replacer);
  text = text.replace(/<t:\d+(?::[tTdDfFR])?>/g, replacer);
  text = text.replace(/<a:[^\s:]+:\d+>/g, replacer);
  text = text.replace(/<:[^\s:]+:\d+>/g, replacer);

  return { text, restores };
}

function restoreDiscordAngleBrackets(text: string, restores: string[]): string {
  restores.forEach((value, index) => {
    text = text.replace(`${DISCORD_PLACEHOLDER_PREFIX}${index}\uFDDF`, value);
  });
  return text;
}

const DANGEROUS_TAG_NAMES = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'meta',
  'link',
  'base',
  'svg',
  'math'
]);

function isDangerousTagName(name: string): boolean {
  const normalized = name.toLowerCase().trim();
  return (
    DANGEROUS_TAG_NAMES.has(normalized) ||
    normalized.startsWith('on') ||
    normalized.includes('javascript')
  );
}

function unwrapSafeAngleBrackets(text: string): string {
  return text.replace(/<([a-zA-Z0-9\s\-_\/]{1,50})>/g, (_match, inner) => {
    const name = inner.trim();
    if (!name || isDangerousTagName(name) || /^[a-z]+$/.test(name)) {
      return `<${inner}>`;
    }

    return name;
  });
}

function stripRawHtml(text: string): string {
  text = unwrapSafeAngleBrackets(text);
  const { text: preserved, restores } = preserveDiscordAngleBrackets(text);

  let output = preserved.replace(/<[^>\n]*>/g, '');
  output = output.replace(/<[^>\n]*$/gm, '');
  output = output.replace(/<[^>]*$/g, '');

  output = output.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  output = output.replace(/<style\b[\s\S]*?<\/style>/gi, '');
  output = output.replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '');
  output = output.replace(/<(object|embed)\b[\s\S]*?<\/\1>/gi, '');
  output = output.replace(/\s*on\w+\s*=\s*["'][^"']*["']/gi, '');
  output = output.replace(/\s*on\w+\s*=\s*[^\s>]*/gi, '');
  output = output.replace(/javascript:/gi, '');
  output = output.replace(/data:text\/html/gi, '');
  output = output.replace(/</g, '&lt;');

  return restoreDiscordAngleBrackets(output, restores);
}

export function looksLikeHtml(content: string): boolean {
  const trimmed = content?.trim() ?? '';
  if (!trimmed) {
    return false;
  }

  return (
    /^<\s*\/?\s*[a-z!][^>]*>/i.test(trimmed) ||
    /<\s*(p|div|span|h[1-6]|ul|ol|li|blockquote|table|img|figure|input)\b/i.test(trimmed)
  );
}

function getMarkdownSanitizeOptions(options: RenderMarkdownOptions): SanitizeHtmlOptions {
  if (!options.allowImages) {
    return {
      allowedTags: MARKDOWN_ALLOWED_TAGS,
      allowedAttributes: MARKDOWN_ALLOWED_ATTRIBUTES
    };
  }

  return {
    allowedTags: [...MARKDOWN_ALLOWED_TAGS, 'img'],
    allowedAttributes: [...MARKDOWN_ALLOWED_ATTRIBUTES, 'src', 'alt', 'title']
  };
}

function getRichContentSanitizeOptions(options: RenderMarkdownOptions): SanitizeHtmlOptions {
  if (options.allowImages) {
    return {
      allowedTags: RICH_CONTENT_ALLOWED_TAGS,
      allowedAttributes: RICH_CONTENT_ALLOWED_ATTRIBUTES,
      allowDataAttributes: true,
      allowAriaAttributes: true
    };
  }

  return {
    allowedTags: RICH_CONTENT_ALLOWED_TAGS.filter((tag) => tag !== 'img'),
    allowedAttributes: RICH_CONTENT_ALLOWED_ATTRIBUTES.filter(
      (attribute) => attribute !== 'src' && attribute !== 'alt'
    ),
    allowDataAttributes: true,
    allowAriaAttributes: true
  };
}

export function renderMarkdown(markdown: string, options: RenderMarkdownOptions = {}): string {
  if (!markdown) return '';

  const { allowImages = false, mentionDirectory = null } = options;
  const effectiveMentionDirectory = mentionDirectory ?? getCurrentGuildMentionDirectory();

  if (effectiveMentionDirectory) {
    markdown = replaceDiscordMentions(markdown, effectiveMentionDirectory, { escapeMarkdown: true });
  }

  markdown = stripRawHtml(markdown);

  if (allowImages) {
    markdown = markdown.replace(/\[\!(.+?)\]\((.+?)\)/g, '![$1]($2)');
  }

  markdown = markdown.replace(/^-\s*#\s+(.+)$/gm, '<small>$1</small>');

  marked.setOptions({
    breaks: true,
    gfm: true,
    silent: true
  });

  let rawHtml = marked.parse(markdown) as string;
  rawHtml = rawHtml.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  rawHtml = rawHtml.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');
  rawHtml = rawHtml.replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '');
  rawHtml = rawHtml.replace(/<(object|embed)\b[^<]*(?:(?!<\/\1>)<[^<]*)*<\/\1>/gi, '');
  rawHtml = rawHtml.replace(/\s*on\w+\s*=\s*["'][^"']*["']/gi, '');
  rawHtml = rawHtml.replace(/\s*on\w+\s*=\s*[^\s>]*/gi, '');
  rawHtml = rawHtml.replace(/javascript:/gi, '');
  rawHtml = rawHtml.replace(/data:text\/html/gi, '');

  return sanitizeHtml(rawHtml, getMarkdownSanitizeOptions(options));
}

export function renderRichContent(content: string, options: RenderMarkdownOptions = {}): string {
  if (!content) return '';

  if (looksLikeHtml(content)) {
    const { mentionDirectory = null } = options;
    const effectiveMentionDirectory = mentionDirectory ?? getCurrentGuildMentionDirectory();
    const nextContent = effectiveMentionDirectory
      ? replaceDiscordMentions(content, effectiveMentionDirectory, { escapeHtml: true })
      : content;
    return sanitizeHtml(nextContent, getRichContentSanitizeOptions(options));
  }

  return renderMarkdown(content, options);
}

function sanitizeHtml(html: string, options: SanitizeHtmlOptions): string {
  const allowedTagSet = new Set(options.allowedTags.map((tag) => tag.toLowerCase()));
  let output = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/<(object|embed)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/\s*on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/data:text\/html/gi, '');

  output = output.replace(/<([a-zA-Z0-9:-]+)(\s[^<>]*?)?\s*\/?>/g, (_match, rawTagName, rawAttrs) => {
    const tagName = rawTagName.toLowerCase();
    if (!allowedTagSet.has(tagName)) {
      return '';
    }

    const sanitizedAttributes = sanitizeTagAttributes(tagName, rawAttrs ?? '', options);
    return `<${tagName}${sanitizedAttributes}>`;
  });

  output = output.replace(/<\/([a-zA-Z0-9:-]+)\s*>/g, (_match, rawTagName) => {
    const tagName = rawTagName.toLowerCase();
    if (!allowedTagSet.has(tagName) || VOID_TAGS.has(tagName)) {
      return '';
    }

    return `</${tagName}>`;
  });

  return output;
}

function sanitizeTagAttributes(tagName: string, rawAttributes: string, options: SanitizeHtmlOptions): string {
  const allowedAttributeSet = new Set(options.allowedAttributes.map((attribute) => attribute.toLowerCase()));
  const attributePattern = /([^\s"'=<>\/`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const sanitizedAttributes: string[] = [];
  let targetValue: string | null = null;
  let hasRelAttribute = false;

  for (const match of rawAttributes.matchAll(attributePattern)) {
    const attributeName = (match[1] ?? '').toLowerCase();
    const rawValue = match[2] ?? match[3] ?? match[4] ?? '';
    const isDataAttribute = options.allowDataAttributes && attributeName.startsWith('data-');
    const isAriaAttribute = options.allowAriaAttributes && attributeName.startsWith('aria-');

    if (
      !attributeName ||
      attributeName.startsWith('on') ||
      attributeName === 'style' ||
      (!allowedAttributeSet.has(attributeName) && !isDataAttribute && !isAriaAttribute)
    ) {
      continue;
    }

    const sanitizedAttribute = sanitizeAttribute(tagName, attributeName, rawValue);
    if (!sanitizedAttribute) {
      continue;
    }

    if (sanitizedAttribute.boolean) {
      sanitizedAttributes.push(` ${sanitizedAttribute.name}`);
      continue;
    }

    if (sanitizedAttribute.name === 'target') {
      targetValue = sanitizedAttribute.value;
    }

    if (sanitizedAttribute.name === 'rel') {
      hasRelAttribute = true;
    }

    sanitizedAttributes.push(
      ` ${sanitizedAttribute.name}="${escapeAttribute(sanitizedAttribute.value)}"`
    );
  }

  if (targetValue === '_blank' && !hasRelAttribute && allowedAttributeSet.has('rel')) {
    sanitizedAttributes.push(' rel="noopener noreferrer"');
  }

  return sanitizedAttributes.join('');
}

function sanitizeAttribute(
  tagName: string,
  attributeName: string,
  rawValue: string
):
  | { name: string; value: string; boolean?: false }
  | { name: string; boolean: true }
  | null {
  const value = rawValue.trim();

  if (attributeName === 'checked' || attributeName === 'disabled') {
    return { name: attributeName, boolean: true };
  }

  if (attributeName === 'class') {
    const className = value
      .split(/\s+/)
      .map((part) => part.replace(/[^A-Za-z0-9:_-]/g, ''))
      .filter(Boolean)
      .join(' ');
    return className ? { name: attributeName, value: className } : null;
  }

  if (attributeName === 'id') {
    const id = value.replace(/[^A-Za-z0-9:_-]/g, '');
    return id ? { name: attributeName, value: id } : null;
  }

  if (attributeName === 'href') {
    return isSafeUrl(value, false) ? { name: attributeName, value } : null;
  }

  if (attributeName === 'src') {
    return isSafeUrl(value, tagName === 'img') ? { name: attributeName, value } : null;
  }

  if (attributeName === 'target') {
    const normalized = value.toLowerCase();
    if (!['_blank', '_self', '_parent', '_top'].includes(normalized)) {
      return null;
    }
    return { name: attributeName, value: normalized };
  }

  if (attributeName === 'rel') {
    const rel = value
      .toLowerCase()
      .split(/\s+/)
      .filter((part) => ['noopener', 'noreferrer', 'nofollow', 'ugc'].includes(part))
      .join(' ');
    return rel ? { name: attributeName, value: rel } : null;
  }

  if (attributeName === 'type') {
    if (tagName !== 'input') {
      return null;
    }
    return value.toLowerCase() === 'checkbox'
      ? { name: attributeName, value: 'checkbox' }
      : null;
  }

  if (attributeName === 'colspan' || attributeName === 'rowspan') {
    return /^\d+$/.test(value) ? { name: attributeName, value } : null;
  }

  if (!value) {
    return null;
  }

  return { name: attributeName, value };
}

function isSafeUrl(value: string, isImage: boolean): boolean {
  if (!value) {
    return false;
  }

  if (/[<>"'`]/.test(value)) {
    return false;
  }

  if (
    value.startsWith('#') ||
    value.startsWith('/') ||
    value.startsWith('./') ||
    value.startsWith('../')
  ) {
    return true;
  }

  try {
    const parsed = new URL(value);
    const allowedProtocols = isImage
      ? new Set(['http:', 'https:'])
      : new Set(['http:', 'https:', 'mailto:']);
    return allowedProtocols.has(parsed.protocol);
  } catch {
    return false;
  }
}

export function extractPlainText(markdown: string): string {
  if (!markdown) return '';

  return markdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]*`/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/___([^_]+)___/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
    .replace(/!\[([^\]]*)\]\([^\)]+\)/g, '')
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/^[-*_]{3,}$/gm, '')
    .replace(/^>\s+/gm, '')
    .replace(/^[\s]*[-*+]\s+/gm, '')
    .replace(/^[\s]*\d+\.\s+/gm, '')
    .replace(/[#*_`~\[\]()!]/g, '')
    .trim();
}

export function mapMarkdownToPlainTextPosition(markdown: string, rawPosition: number): number {
  if (rawPosition === 0) return 0;

  const textUpToCursor = markdown.substring(0, rawPosition);
  const plainText = extractPlainText(textUpToCursor);
  return plainText.length;
}

export function truncateMarkdown(markdown: string, maxLength = 150): string {
  if (!markdown) return '';

  const plainText = extractPlainText(markdown);
  if (plainText.length <= maxLength) {
    return plainText;
  }

  return `${plainText.substring(0, maxLength)}...`;
}
