export interface MessageTemplateField {
  name: string;
  value: string;
  inline: boolean;
}

export interface MessageTemplateAuthor {
  name?: string;
  url?: string;
  iconUrl?: string;
}

export interface MessageTemplateFooter {
  text?: string;
  iconUrl?: string;
}

export interface MessageTemplateEmbed {
  title?: string;
  description?: string;
  url?: string;
  color?: number | string | null;
  timestamp?: boolean | number;
  author?: MessageTemplateAuthor;
  footer?: MessageTemplateFooter;
  thumbnailUrl?: string;
  imageUrl?: string;
  fields?: MessageTemplateField[];
}

export interface MessageTemplateLinkButton {
  label: string;
  url: string;
  emoji?: string;
}

export interface MessageTemplate {
  content?: string;
  embed?: MessageTemplateEmbed | null;
  linkButtons?: MessageTemplateLinkButton[];
}

export function createEmptyMessageTemplate(): MessageTemplate {
  return {
    content: '',
    embed: {
      title: '',
      description: '',
      url: '',
      color: '#5865F2',
      timestamp: false,
      author: {
        name: '',
        url: '',
        iconUrl: ''
      },
      footer: {
        text: '',
        iconUrl: ''
      },
      thumbnailUrl: '',
      imageUrl: '',
      fields: []
    },
    linkButtons: []
  };
}

/**
 * Normalizes message/embed input into a MessageTemplate.
 * Accepts either:
 * - Nested shape: { content, messageTemplate: { content, embed: { title, ... } } } or { content, embed: { title, ... } }
 * - Flat config (legacy / block config): { message, embed_title, embed_description, use_embed, ... }
 */
export function normalizeMessageTemplate(value: any): MessageTemplate {
  const empty = createEmptyMessageTemplate();
  if (!value) return empty;

  const embedSource = value.embed ?? value;
  return {
    content:
      value.content ??
      value.message ??
      value.messageContent ??
      value.openMessage ??
      value.firstResponseMessage ??
      value.creationMessage ??
      '',
    embed: {
      title: embedSource.title ?? embedSource.embed_title ?? '',
      description: embedSource.description ?? embedSource.embed_description ?? '',
      url: embedSource.url ?? embedSource.embed_url ?? '',
      color: embedSource.color ?? embedSource.embed_color ?? '#5865F2',
      timestamp: embedSource.timestamp ?? embedSource.embed_timestamp ?? false,
      author: {
        name: embedSource.author?.name ?? embedSource.embed_author_name ?? embedSource.authorName ?? '',
        url: embedSource.author?.url ?? embedSource.embed_author_url ?? embedSource.authorUrl ?? '',
        iconUrl: embedSource.author?.iconUrl ?? embedSource.embed_author_icon_url ?? embedSource.authorIconUrl ?? ''
      },
      footer: {
        text: embedSource.footer?.text ?? embedSource.embed_footer ?? embedSource.footerText ?? '',
        iconUrl: embedSource.footer?.iconUrl ?? embedSource.embed_footer_icon_url ?? embedSource.footerIconUrl ?? ''
      },
      thumbnailUrl: embedSource.thumbnailUrl ?? embedSource.embed_thumbnail ?? '',
      imageUrl: embedSource.imageUrl ?? embedSource.embed_image ?? '',
      fields: (embedSource.fields ?? embedSource.embed_fields ?? []).map((field: any) => ({
        name: field?.name ?? '',
        value: field?.value ?? '',
        inline: !!field?.inline
      }))
    },
    linkButtons: (value.linkButtons ?? []).map((button: any) => ({
      label: button?.label ?? '',
      url: button?.url ?? '',
      emoji: button?.emoji ?? ''
    }))
  };
}

export function isMessageTemplateEmpty(template: MessageTemplate | null | undefined): boolean {
  if (!template) return true;
  const hasContent = !!template.content?.trim();
  const embed = template.embed;
  const normalizedColor = normalizeColor(embed?.color);
  const defaultColor = normalizeColor('#5865F2');
  const hasMeaningfulColor =
    normalizedColor !== null && normalizedColor !== undefined && normalizedColor !== defaultColor;
  const hasEmbed = !!(
    embed && (
      embed.title?.trim() ||
      embed.description?.trim() ||
      embed.url?.trim() ||
      hasMeaningfulColor ||
      embed.timestamp ||
      embed.author?.name?.trim() ||
      embed.author?.url?.trim() ||
      embed.author?.iconUrl?.trim() ||
      embed.footer?.text?.trim() ||
      embed.footer?.iconUrl?.trim() ||
      embed.thumbnailUrl?.trim() ||
      embed.imageUrl?.trim() ||
      embed.fields?.some((field) => field.name?.trim() || field.value?.trim())
    )
  );
  const hasButtons = !!template.linkButtons?.some((button) => button.label?.trim() && button.url?.trim());
  return !hasContent && !hasEmbed && !hasButtons;
}

export function normalizeColor(color: number | string | null | undefined): number | null {
  if (color === null || color === undefined || color === '') return null;
  if (typeof color === 'number') return Number.isFinite(color) ? color : null;
  if (color.startsWith('#')) {
    const parsed = Number.parseInt(color.slice(1), 16);
    return Number.isFinite(parsed) ? parsed : null;
  }
  const parsed = Number.parseInt(color, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function serializeMessageTemplate(template: MessageTemplate) {
  const embed = template.embed;
  return {
    content: template.content?.trim() ? template.content.trim() : null,
    embed:
      embed && !isMessageTemplateEmpty({ content: '', embed, linkButtons: [] })
        ? {
            title: embed.title?.trim() ? embed.title.trim() : null,
            description: embed.description?.trim() ? embed.description.trim() : null,
            url: embed.url?.trim() ? embed.url.trim() : null,
            color: normalizeColor(embed.color),
            timestamp: !!embed.timestamp,
            author: embed.author && (embed.author.name || embed.author.url || embed.author.iconUrl)
              ? {
                  name: embed.author.name?.trim() ? embed.author.name.trim() : null,
                  url: embed.author.url?.trim() ? embed.author.url.trim() : null,
                  iconUrl: embed.author.iconUrl?.trim() ? embed.author.iconUrl.trim() : null
                }
              : null,
            footer: embed.footer && (embed.footer.text || embed.footer.iconUrl)
              ? {
                  text: embed.footer.text?.trim() ? embed.footer.text.trim() : null,
                  iconUrl: embed.footer.iconUrl?.trim() ? embed.footer.iconUrl.trim() : null
                }
              : null,
            thumbnailUrl: embed.thumbnailUrl?.trim() ? embed.thumbnailUrl.trim() : null,
            imageUrl: embed.imageUrl?.trim() ? embed.imageUrl.trim() : null,
            fields: (embed.fields || [])
              .filter((field) => field.name?.trim() || field.value?.trim())
              .map((field) => ({
                name: field.name?.trim() ? field.name.trim() : '',
                value: field.value?.trim() ? field.value.trim() : '',
                inline: !!field.inline
              }))
          }
        : null,
    linkButtons: (template.linkButtons || [])
      .filter((button) => button.label?.trim() && button.url?.trim())
      .map((button) => ({
        label: button.label.trim(),
        url: button.url.trim(),
        emoji: button.emoji?.trim() ? button.emoji.trim() : null
      }))
  };
}
