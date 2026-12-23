<script lang="ts">
  import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
  import GuildRenderedContent from '$lib/components/GuildRenderedContent.svelte';

  interface EmbedField {
    name: string;
    value: string;
    inline: boolean;
  }

  interface Props {
    messageContent?: string;
    serverId?: string;
    title?: string;
    description?: string;
    url?: string;
    color?: number | string | null;
    authorName?: string;
    authorUrl?: string;
    authorIconUrl?: string;
    thumbnailUrl?: string;
    imageUrl?: string;
    footerText?: string;
    footerIconUrl?: string;
    timestamp?: boolean | number;
    fields?: EmbedField[];
    linkButtons?: Array<{ label?: string; url?: string; emoji?: string }>;
  }

  let {
    messageContent,
    serverId,
    title,
    description,
    url,
    color,
    authorName,
    authorUrl,
    authorIconUrl,
    thumbnailUrl,
    imageUrl,
    footerText,
    footerIconUrl,
    timestamp,
    fields = [],
    linkButtons = []
  }: Props = $props();

  function sanitizeText(text: string | undefined): string {
    if (!text) return '';
    const textStr = String(text);
    if (
      textStr.includes('$$props') ||
      textStr.includes('$.strict_equals') ||
      textStr.includes('$$.') ||
      textStr.includes('$:') ||
      textStr.includes('$state') ||
      textStr.includes('$derived') ||
      (textStr.includes('toLocaleString') && (textStr.includes('() =>') || textStr.includes('return') || textStr.includes('Boolean true'))) ||
      (textStr.includes('() =>') && textStr.includes('return') && (textStr.includes('timestamp') || textStr.includes('toLocaleString'))) ||
      (textStr.includes('function') && textStr.includes('$$props')) ||
      (textStr.includes('formattedTimestamp') && textStr.includes('toLocaleString')) ||
      (textStr.includes('Boolean true') && textStr.includes('use current time')) ||
      (textStr.includes('typeof') && textStr.includes('timestamp') && textStr.includes('toLocaleString'))
    ) {
      console.warn('[EmbedPreview] Filtered out code from text:', textStr.substring(0, 100));
      return '';
    }
    return textStr;
  }

  const colorHex = $derived.by(() => {
    if (color === null || color === undefined) return null;
    if (typeof color === 'string') {
      if (color.startsWith('#')) {
        const normalized = color.toUpperCase();
        if (normalized.match(/^#[0-9A-F]{6}$/)) return normalized;
        return null;
      }
      if (color.trim() === '') return null;
      const num = parseInt(color, 16);
      if (isNaN(num) || num === 0) return null;
      return '#' + color.padStart(6, '0').toUpperCase();
    }
    if (color === 0 || isNaN(color)) return null;
    const clampedColor = Math.max(0, Math.min(0xFFFFFF, Math.floor(color)));
    return '#' + clampedColor.toString(16).padStart(6, '0').toUpperCase();
  });

  const formattedTimestamp = $derived.by(() => {
    if (!timestamp) return null;
    try {
      if (typeof timestamp === 'number') {
        const date = new Date(timestamp);
        if (isNaN(date.getTime())) return null;
        return date.toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true
        });
      }
      return new Date().toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
    } catch (error) {
      console.error('[EmbedPreview] Error formatting timestamp:', error);
      return null;
    }
  });
</script>

<div class="bg-[#2f3136] rounded p-4 font-sans text-[0.9375rem] leading-[1.375rem]">
  <div class="mb-2 flex items-center gap-2">
    <img src="/coolbot.png" alt="CoolBot" class="h-10 w-10 rounded-full" />
    <div class="flex items-center gap-2">
      <span class="font-semibold text-[#dcddde]">CoolBot</span>
      <span class="rounded bg-[#5865f2] px-1.5 py-0.5 text-xs font-medium text-white">APP</span>
      <span class="text-xs text-[#72767d]">{new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}</span>
    </div>
  </div>
  <div class="text-[#dcddde]">
    {#if messageContent}
      <DiscordMentionText content={messageContent} {serverId} class="mb-2 whitespace-pre-wrap break-words" />
    {/if}
    {#if title || description || authorName || fields.length > 0 || footerText || thumbnailUrl || imageUrl}
      <div class="mt-2 rounded overflow-hidden {colorHex ? 'border-l-4' : ''}" style="{colorHex ? `border-left-color: ${colorHex}; background-color: #2b2d31;` : 'background-color: #2b2d31;'}">
        <div class="px-4 py-3">
          {#if authorName}
            <div class="mb-2 flex items-center gap-2">
              {#if authorIconUrl}
                <img src={authorIconUrl} alt="" class="h-5 w-5 rounded-full" onerror={(event) => { (event.target as HTMLImageElement).style.display = 'none'; }} />
              {/if}
              {#if authorUrl}
                <a href={authorUrl} target="_blank" class="font-semibold text-[#00aff4] hover:underline">{authorName}</a>
              {:else}
                <span class="font-semibold">{authorName}</span>
              {/if}
            </div>
          {/if}

          {#if title}
            <div class="mb-2">
              {#if url}
                <a href={url} target="_blank" class="text-base font-semibold text-[#00aff4] hover:underline">{title}</a>
              {:else}
                <div class="text-base font-semibold">{title}</div>
              {/if}
            </div>
          {/if}

          {#if description && sanitizeText(description)}
            <div class="mb-2 break-words text-[#dcddde] embed-markdown">
              <GuildRenderedContent content={sanitizeText(description)} {serverId} />
            </div>
          {/if}

          {#if thumbnailUrl}
            <div class="float-right ml-4 mb-2">
              <img src={thumbnailUrl} alt="" class="max-h-[80px] max-w-[80px] rounded" onerror={(event) => { (event.target as HTMLImageElement).style.display = 'none'; }} />
            </div>
          {/if}

          {#if fields.length > 0}
            <div class="mb-2 {thumbnailUrl ? 'clear-right' : ''}">
              {#each fields as field}
                {#if field.name || field.value}
                  <div class="{field.inline ? 'inline-block align-top mr-4 mb-2 min-w-[150px] max-w-[300px]' : 'block mb-2'}">
                    {#if field.name}
                      <div class="mb-1 font-semibold">{field.name}</div>
                    {/if}
                    {#if field.value && sanitizeText(field.value)}
                      <div class="break-words text-[#dcddde] embed-markdown">
                        <GuildRenderedContent content={sanitizeText(field.value)} {serverId} />
                      </div>
                    {/if}
                  </div>
                {/if}
              {/each}
            </div>
          {/if}

          {#if imageUrl}
            <div class="mb-2 mt-2 {thumbnailUrl ? 'clear-both' : ''}">
              <img src={imageUrl} alt="" class="h-auto max-w-full rounded" onerror={(event) => { (event.target as HTMLImageElement).style.display = 'none'; }} />
            </div>
          {/if}

          {#if footerText || formattedTimestamp}
            <div class="mt-2 flex items-center gap-2 text-xs text-[#72767d]">
              {#if footerIconUrl}
                <img src={footerIconUrl} alt="" class="h-4 w-4 rounded" onerror={(event) => { (event.target as HTMLImageElement).style.display = 'none'; }} />
              {/if}
              {#if footerText}
                <span>{footerText}</span>
              {/if}
              {#if footerText && formattedTimestamp}
                <span>&#8226;</span>
              {/if}
              {#if formattedTimestamp}
                <span>{String(formattedTimestamp)}</span>
              {/if}
            </div>
          {/if}
        </div>
      </div>
      {#if linkButtons.length > 0}
        <div class="mt-3 flex flex-wrap gap-2">
          {#each linkButtons as button}
            {#if button?.label && button?.url}
              <a href={button.url} target="_blank" class="inline-flex items-center gap-2 rounded-md bg-[#4f545c] px-3 py-2 text-sm font-medium text-white hover:bg-[#5d6269]">
                {#if button.emoji}
                  <span>{button.emoji}</span>
                {/if}
                <span>{button.label}</span>
              </a>
            {/if}
          {/each}
        </div>
      {/if}
    {:else}
      <div class="mt-2 text-[#72767d] italic">Fill in some fields to see the preview</div>
    {/if}
  </div>
</div>

<style>
  .clear-right::after {
    content: '';
    display: block;
    clear: right;
  }

  .clear-both::after {
    content: '';
    display: block;
    clear: both;
  }

  :global(.embed-markdown p) {
    margin: 0.5rem 0;
    color: #dcddde;
  }

  :global(.embed-markdown p:first-child) {
    margin-top: 0;
  }

  :global(.embed-markdown p:last-child) {
    margin-bottom: 0;
  }

  :global(.embed-markdown h1) {
    font-size: 1.5rem;
    font-weight: 700;
    margin: 0.75rem 0 0.5rem 0;
    line-height: 1.375;
    color: #dcddde;
  }

  :global(.embed-markdown h2) {
    font-size: 1.25rem;
    font-weight: 700;
    margin: 0.75rem 0 0.5rem 0;
    line-height: 1.375;
    color: #dcddde;
  }

  :global(.embed-markdown h3) {
    font-size: 1.125rem;
    font-weight: 600;
    margin: 0.75rem 0 0.5rem 0;
    line-height: 1.375;
    color: #dcddde;
  }

  :global(.embed-markdown pre) {
    background-color: #202225;
    border: 1px solid #1a1c1f;
    border-radius: 4px;
    padding: 0.5rem;
    margin: 0.5rem 0;
    overflow-x: auto;
  }

  :global(.embed-markdown code) {
    background-color: #202225;
    padding: 0.125rem 0.25rem;
    border-radius: 3px;
    font-family: 'Consolas', 'Monaco', monospace;
    font-size: 0.875em;
  }

  :global(.embed-markdown pre code) {
    background-color: transparent;
    padding: 0;
  }

  :global(.embed-markdown ul),
  :global(.embed-markdown ol) {
    margin: 0.5rem 0;
    padding-left: 1.5rem;
  }

  :global(.embed-markdown li) {
    margin: 0.25rem 0;
  }

  :global(.embed-markdown blockquote) {
    border-left: 4px solid #4f545c;
    padding-left: 1rem;
    margin: 0.5rem 0;
    color: #dcddde;
  }

  :global(.embed-markdown a) {
    color: #00aff4;
    text-decoration: none;
  }

  :global(.embed-markdown a:hover) {
    text-decoration: underline;
  }
</style>
