<script lang="ts">
  import DiscordMentionText from '$lib/components/DiscordMentionText.svelte';
  import GuildRenderedContent from '$lib/components/GuildRenderedContent.svelte';
  import ImageUploadZone from '$lib/components/ImageUploadZone.svelte';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Switch } from '$lib/components/ui/switch';
  import { Label } from '$lib/components/ui/label';
  import * as Popover from '$lib/components/ui/popover';
  import TemplateEditor from '$lib/workflow/components/TemplateEditor.svelte';
  import { Link2, PaintBucket, Plus, Trash2, ImagePlus } from 'lucide-svelte';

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
    availableOutputs?: Array<{ label: string; value: string }>;
    onMessageContentChange?: (v: string) => void;
    onTitleChange?: (v: string) => void;
    onDescriptionChange?: (v: string) => void;
    onUrlChange?: (v: string) => void;
    onColorChange?: (v: string) => void;
    onAuthorNameChange?: (v: string) => void;
    onAuthorUrlChange?: (v: string) => void;
    onAuthorIconUrlChange?: (v: string) => void;
    onThumbnailUrlChange?: (v: string) => void;
    onImageUrlChange?: (v: string) => void;
    onFooterTextChange?: (v: string) => void;
    onFooterIconUrlChange?: (v: string) => void;
    onTimestampChange?: (v: boolean) => void;
    onFieldsChange?: (fields: EmbedField[]) => void;
    onLinkButtonsChange?: (buttons: Array<{ label?: string; url?: string; emoji?: string }>) => void;
  }

  let {
    messageContent = '',
    serverId,
    title = '',
    description = '',
    url = '',
    color = '#5865F2',
    authorName = '',
    authorUrl = '',
    authorIconUrl = '',
    thumbnailUrl = '',
    imageUrl = '',
    footerText = '',
    footerIconUrl = '',
    timestamp = false,
    fields = [],
    linkButtons = [],
    availableOutputs = [],
    onMessageContentChange,
    onTitleChange,
    onDescriptionChange,
    onUrlChange,
    onColorChange,
    onAuthorNameChange,
    onAuthorUrlChange,
    onAuthorIconUrlChange,
    onThumbnailUrlChange,
    onImageUrlChange,
    onFooterTextChange,
    onFooterIconUrlChange,
    onTimestampChange,
    onFieldsChange,
    onLinkButtonsChange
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
      textStr.includes('$derived')
    ) return '';
    return textStr;
  }

  const colorHex = $derived.by(() => {
    if (color === null || color === undefined) return '#5865F2';
    if (typeof color === 'string') {
      if (color.startsWith('#')) {
        const normalized = color.toUpperCase();
        if (normalized.match(/^#[0-9A-F]{6}$/)) return normalized;
        return color.trim() ? '#' + color.replace(/^#/, '').padStart(6, '0').toUpperCase() : '#5865F2';
      }
      if (color.trim() === '') return '#5865F2';
      return '#' + String(color).padStart(6, '0').toUpperCase();
    }
    const clampedColor = Math.max(0, Math.min(0xffffff, Math.floor(Number(color))));
    return '#' + clampedColor.toString(16).padStart(6, '0').toUpperCase();
  });

  const formattedTimestamp = $derived.by(() => {
    if (!timestamp) return null;
    try {
      return new Date().toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
    } catch {
      return null;
    }
  });

  function updateField(index: number, patch: Partial<EmbedField>) {
    const next = [...(fields || [])];
    next[index] = { ...next[index], ...patch };
    onFieldsChange?.(next);
  }

  function addField() {
    onFieldsChange?.([...(fields || []), { name: '', value: '', inline: false }]);
  }

  function removeField(index: number) {
    onFieldsChange?.((fields || []).filter((_, i) => i !== index));
  }

  function updateLinkButton(index: number, patch: Partial<{ label: string; url: string; emoji: string }>) {
    const next = [...(linkButtons || [])];
    next[index] = { ...next[index], ...patch };
    onLinkButtonsChange?.(next);
  }

  function addLinkButton() {
    onLinkButtonsChange?.([...(linkButtons || []), { label: '', url: '', emoji: '' }]);
  }

  function removeLinkButton(index: number) {
    onLinkButtonsChange?.((linkButtons || []).filter((_, i) => i !== index));
  }

  const hasContent = $derived(
    title || description || authorName || (fields && fields.length > 0) || footerText || thumbnailUrl || imageUrl
  );
</script>

<div class="embed-inline-editor rounded-lg border border-border bg-[#2f3136] p-4 font-sans text-[0.9375rem] leading-[1.375rem]">
  <!-- Message above embed -->
  <div class="mb-2 flex items-center gap-2">
    <img src="/coolbot.png" alt="CoolBot" class="h-10 w-10 rounded-full" />
    <div class="flex items-center gap-2">
      <span class="font-semibold text-[#dcddde]">CoolBot</span>
      <span class="rounded bg-[#5865f2] px-1.5 py-0.5 text-xs font-medium text-white">APP</span>
      <span class="text-xs text-[#72767d]">{new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}</span>
    </div>
  </div>
  <div class="text-[#dcddde]">
    {#if onMessageContentChange}
      <div class="mb-2 -mx-1 rounded px-1 [&_.template-editor]:min-h-[2.5rem] [&_textarea]:border-0 [&_textarea]:bg-transparent [&_textarea]:focus:ring-0">
        <TemplateEditor
          value={messageContent}
          onchange={onMessageContentChange}
          placeholder="Message text (optional)"
          {serverId}
          {availableOutputs}
        />
      </div>
    {:else if messageContent}
      <DiscordMentionText content={messageContent} {serverId} class="mb-2 whitespace-pre-wrap break-words" />
    {/if}

    <!-- Embed card: always visible in edit mode -->
    <div
      class="mt-2 rounded-lg overflow-hidden border-l-4"
      style="border-left-color: {colorHex}; background-color: #2b2d31;"
    >
      <div class="flex">
        <!-- Color bar: click to edit -->
        {#if onColorChange}
          <Popover.Root>
            <Popover.Trigger
              class="w-1 shrink-0 cursor-pointer rounded-l transition-opacity hover:opacity-90"
              style="background: {colorHex}; min-width: 4px;"
              onclick={(e) => e.stopPropagation()}
            />
            <Popover.Content class="w-auto p-3" side="right">
              <div class="flex items-center gap-2">
                <PaintBucket class="h-4 w-4 text-muted-foreground" />
                <Label class="text-xs font-medium">Embed color</Label>
              </div>
              <div class="mt-2 flex gap-2">
                <input
                  type="color"
                  class="h-9 w-14 cursor-pointer rounded border-0 bg-transparent p-0"
                  value={colorHex}
                  oninput={(e) => onColorChange((e.target as HTMLInputElement).value)}
                />
                <Input
                  type="text"
                  class="font-mono text-sm"
                  value={colorHex}
                  oninput={(e) => onColorChange((e.currentTarget as HTMLInputElement).value)}
                />
              </div>
            </Popover.Content>
          </Popover.Root>
        {/if}
        <div class="min-w-0 flex-1 px-4 py-3">
          <!-- Author row: icon (upload) + name (click) + link -->
          {#if onAuthorNameChange || onAuthorIconUrlChange || onAuthorUrlChange}
            <div class="mb-2 flex items-center gap-2">
              <div class="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#202225]">
                {#if authorIconUrl}
                  <img src={authorIconUrl} alt="" class="h-5 w-5 rounded-full object-cover" onerror={(ev) => { (ev.target as HTMLImageElement).style.display = 'none'; }} />
                {/if}
                {#if onAuthorIconUrlChange}
                  <div class="absolute inset-0 flex items-center justify-center rounded-full bg-black/60 opacity-0 transition-opacity hover:opacity-100">
                    <Popover.Root>
                      <Popover.Trigger class="rounded p-0.5 hover:bg-white/20" onclick={(e) => e.stopPropagation()}>
                        <ImagePlus class="h-3 w-3 text-white" />
                      </Popover.Trigger>
                      <Popover.Content class="w-72 p-3" side="bottom">
                        <Label class="text-xs">Author icon</Label>
                        <ImageUploadZone
                          endpoint="embedImage"
                          hint=""
                          label="Upload"
                          onComplete={(files) => files[0]?.ufsUrl && onAuthorIconUrlChange(files[0].ufsUrl)}
                        />
                        <Input
                          class="mt-2 text-sm"
                          placeholder="Or paste URL"
                          value={authorIconUrl}
                          oninput={(e) => onAuthorIconUrlChange((e.target as HTMLInputElement).value)}
                        />
                      </Popover.Content>
                    </Popover.Root>
                  </div>
                {/if}
              </div>
              <Popover.Root>
                <Popover.Trigger
                  class="cursor-text rounded px-0.5 py-0.5 -mx-0.5 hover:bg-white/10 font-semibold {authorName ? 'text-[#dcddde]' : 'text-[#72767d] italic'}"
                >
                  {authorName || 'Author name'}
                </Popover.Trigger>
                <Popover.Content class="w-72 p-3" side="bottom">
                  <Label class="text-xs">Author name</Label>
                  <div class="mt-2">
                    <TemplateEditor
                      value={authorName}
                      onchange={(v) => onAuthorNameChange?.(v)}
                      placeholder="Author"
                      {serverId}
                      {availableOutputs}
                    />
                  </div>
                </Popover.Content>
              </Popover.Root>
              {#if onAuthorUrlChange}
                <Popover.Root>
                  <Popover.Trigger
                    class="rounded p-0.5 text-[#00aff4] hover:bg-white/10"
                    title="Set author link"
                    onclick={(e) => e.stopPropagation()}
                  >
                    <Link2 class="h-3.5 w-3.5" />
                  </Popover.Trigger>
                  <Popover.Content class="w-72 p-3" side="bottom">
                    <Label class="text-xs">Author link URL</Label>
                    <Input
                      class="mt-2 text-sm font-mono"
                      placeholder="https://..."
                      value={authorUrl}
                      oninput={(e) => onAuthorUrlChange((e.target as HTMLInputElement).value)}
                    />
                  </Popover.Content>
                </Popover.Root>
              {/if}
            </div>
          {/if}

          <!-- Title: click to edit, link icon for URL -->
          {#if onTitleChange || onUrlChange}
            <div class="mb-2 flex items-start gap-1">
              <Popover.Root>
                <Popover.Trigger
                  class="cursor-text rounded px-0.5 py-0.5 -mx-0.5 hover:bg-white/10 text-base font-semibold {title ? 'text-[#dcddde]' : 'text-[#72767d] italic'}"
                >
                  {title || 'Title'}
                </Popover.Trigger>
                <Popover.Content class="w-80 p-3" side="bottom">
                  <Label class="text-xs">Title</Label>
                  <div class="mt-2">
                    <TemplateEditor
                      value={title}
                      onchange={(v) => onTitleChange?.(v)}
                      placeholder="Embed title"
                      {serverId}
                      {availableOutputs}
                    />
                  </div>
                  <Label class="mt-3 block text-xs">Title link URL</Label>
                  <Input
                    class="mt-1 text-sm font-mono"
                    placeholder="https://..."
                    value={url}
                    oninput={(e) => onUrlChange?.((e.target as HTMLInputElement).value)}
                  />
                </Popover.Content>
              </Popover.Root>
            </div>
          {/if}

          <!-- Description -->
          {#if onDescriptionChange}
            <Popover.Root>
              <Popover.Trigger
                class="mb-2 block min-h-[1.5rem] cursor-text rounded px-0.5 py-0.5 -mx-0.5 hover:bg-white/10 break-words {description ? 'text-[#dcddde]' : 'text-[#72767d] italic'}"
              >
                {#if description && sanitizeText(description)}
                  <span class="embed-markdown"><GuildRenderedContent content={sanitizeText(description)} {serverId} /></span>
                {:else}
                  Description
                {/if}
              </Popover.Trigger>
              <Popover.Content class="max-w-md p-3" side="bottom">
                <Label class="text-xs">Description</Label>
                <div class="mt-2">
                  <TemplateEditor
                    value={description}
                    onchange={(v) => onDescriptionChange?.(v)}
                    placeholder="Embed description"
                    {serverId}
                    {availableOutputs}
                  />
                </div>
              </Popover.Content>
            </Popover.Root>
          {/if}

          <!-- Thumbnail: float right, upload zone -->
          {#if onThumbnailUrlChange}
            <div class="float-right ml-4 mb-2 relative">
              <div class="h-20 w-20 rounded overflow-hidden bg-[#202225] flex items-center justify-center border border-dashed border-white/20">
                {#if thumbnailUrl}
                  <img src={thumbnailUrl} alt="" class="h-full w-full object-cover" onerror={(ev) => { (ev.target as HTMLImageElement).style.display = 'none'; }} />
                {:else}
                  <span class="text-[10px] text-[#72767d] text-center px-1">Thumb</span>
                {/if}
                <div class="absolute inset-0 flex items-center justify-center rounded bg-black/60 opacity-0 hover:opacity-100 transition-opacity">
                  <Popover.Root>
                    <Popover.Trigger class="rounded p-1.5 bg-white/20 hover:bg-white/30" onclick={(e) => e.stopPropagation()}>
                      <ImagePlus class="h-4 w-4 text-white" />
                    </Popover.Trigger>
                    <Popover.Content class="w-72 p-3" side="left">
                      <Label class="text-xs">Thumbnail image</Label>
                      <ImageUploadZone
                        endpoint="embedImage"
                        hint=""
                        label="Upload"
                        onComplete={(files) => files[0]?.ufsUrl && onThumbnailUrlChange(files[0].ufsUrl)}
                      />
                      <Input
                        class="mt-2 text-sm font-mono"
                        placeholder="Or paste URL"
                        value={thumbnailUrl}
                        oninput={(e) => onThumbnailUrlChange((e.target as HTMLInputElement).value)}
                      />
                    </Popover.Content>
                  </Popover.Root>
                </div>
              </div>
            </div>
          {/if}

          <!-- Fields -->
          {#if onFieldsChange}
            <div class="mb-2 clear-right">
              {#each fields || [] as field, index}
                <div class="{field.inline ? 'inline-block align-top mr-4 mb-2 min-w-[150px] max-w-[300px]' : 'block mb-2'}">
                  <div class="flex items-center gap-1">
                    <Popover.Root>
                      <Popover.Trigger
                        class="cursor-text rounded px-0.5 -mx-0.5 hover:bg-white/10 font-semibold text-sm {field.name ? 'text-[#dcddde]' : 'text-[#72767d] italic'}"
                      >
                        {field.name || 'Field name'}
                      </Popover.Trigger>
                      <Popover.Content class="w-72 p-3" side="bottom">
                        <TemplateEditor
                          value={field.name}
                          onchange={(v) => updateField(index, { name: v })}
                          placeholder="Name"
                          {serverId}
                          {availableOutputs}
                        />
                      </Popover.Content>
                    </Popover.Root>
                    <div class="flex items-center gap-0.5">
                      <Switch
                        checked={!!field.inline}
                        onCheckedChange={(c) => updateField(index, { inline: !!c })}
                        class="scale-75"
                      />
                      <Button type="button" variant="ghost" size="sm" class="h-6 w-6 p-0" onclick={() => removeField(index)}>
                        <Trash2 class="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <Popover.Root>
                    <Popover.Trigger
                      class="block cursor-text rounded px-0.5 -mx-0.5 hover:bg-white/10 text-[#dcddde] break-words min-h-[1rem] {!field.value ? 'italic text-[#72767d]' : ''}"
                    >
                      {#if field.value && sanitizeText(field.value)}
                        <GuildRenderedContent content={sanitizeText(field.value)} {serverId} />
                      {:else}
                        Value
                      {/if}
                    </Popover.Trigger>
                    <Popover.Content class="w-80 p-3" side="bottom">
                      <TemplateEditor
                        value={field.value}
                        onchange={(v) => updateField(index, { value: v })}
                        placeholder="Value"
                        {serverId}
                        {availableOutputs}
                      />
                    </Popover.Content>
                  </Popover.Root>
                </div>
              {/each}
              <Button type="button" variant="ghost" size="sm" class="mt-1 text-xs text-[#72767d] hover:text-[#dcddde]" onclick={addField}>
                <Plus class="mr-1 h-3 w-3" />
                Add field
              </Button>
            </div>
          {/if}

          <!-- Main image -->
          {#if onImageUrlChange}
            <div class="mb-2 mt-2 clear-both">
              <div class="min-h-[80px] rounded overflow-hidden bg-[#202225] flex items-center justify-center border border-dashed border-white/20 relative group">
                {#if imageUrl}
                  <img src={imageUrl} alt="" class="h-auto max-w-full rounded object-contain max-h-64" onerror={(ev) => { (ev.target as HTMLImageElement).style.display = 'none'; }} />
                {:else}
                  <span class="text-sm text-[#72767d]">Image</span>
                {/if}
                <div class="absolute inset-0 flex items-center justify-center rounded bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Popover.Root>
                    <Popover.Trigger class="rounded-lg bg-white/20 px-3 py-2 hover:bg-white/30 text-white text-sm font-medium" onclick={(e) => e.stopPropagation()}>
                      <ImagePlus class="mr-1.5 inline h-4 w-4" />
                      Upload or paste URL
                    </Popover.Trigger>
                    <Popover.Content class="w-72 p-3" side="top">
                      <Label class="text-xs">Main image</Label>
                      <ImageUploadZone
                        endpoint="embedImage"
                        hint=""
                        label="Upload"
                        onComplete={(files) => files[0]?.ufsUrl && onImageUrlChange(files[0].ufsUrl)}
                      />
                      <Input
                        class="mt-2 text-sm font-mono"
                        placeholder="https://..."
                        value={imageUrl}
                        oninput={(e) => onImageUrlChange((e.target as HTMLInputElement).value)}
                      />
                    </Popover.Content>
                  </Popover.Root>
                </div>
              </div>
            </div>
          {/if}

          <!-- Footer: icon (upload) + text (click) + timestamp -->
          {#if onFooterTextChange || onFooterIconUrlChange || onTimestampChange}
            <div class="mt-2 flex items-center gap-2 text-xs text-[#72767d] flex-wrap">
              <div class="relative flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[#202225]">
                {#if footerIconUrl}
                  <img src={footerIconUrl} alt="" class="h-4 w-4 rounded object-cover" onerror={(ev) => { (ev.target as HTMLImageElement).style.display = 'none'; }} />
                {/if}
                {#if onFooterIconUrlChange}
                  <div class="absolute inset-0 flex items-center justify-center rounded bg-black/60 opacity-0 hover:opacity-100 transition-opacity">
                    <Popover.Root>
                      <Popover.Trigger class="rounded p-0.5 hover:bg-white/20" onclick={(e) => e.stopPropagation()}>
                        <ImagePlus class="h-2.5 w-2.5 text-white" />
                      </Popover.Trigger>
                      <Popover.Content class="w-72 p-3" side="bottom">
                        <Label class="text-xs">Footer icon</Label>
                        <ImageUploadZone
                          endpoint="embedImage"
                          hint=""
                          label="Upload"
                          onComplete={(files) => files[0]?.ufsUrl && onFooterIconUrlChange(files[0].ufsUrl)}
                        />
                        <Input
                          class="mt-2 text-sm font-mono"
                          placeholder="Or paste URL"
                          value={footerIconUrl}
                          oninput={(e) => onFooterIconUrlChange((e.target as HTMLInputElement).value)}
                        />
                      </Popover.Content>
                    </Popover.Root>
                  </div>
                {/if}
              </div>
              <Popover.Root>
                <Popover.Trigger
                  class="cursor-text rounded px-0.5 -mx-0.5 hover:bg-white/10 {footerText ? 'text-[#72767d]' : 'italic'}"
                >
                  {footerText || 'Footer text'}
                </Popover.Trigger>
                <Popover.Content class="w-72 p-3" side="top">
                  <Label class="text-xs">Footer text</Label>
                  <div class="mt-2">
                    <TemplateEditor
                      value={footerText}
                      onchange={(v) => onFooterTextChange?.(v)}
                      placeholder="Footer"
                      {serverId}
                      {availableOutputs}
                    />
                  </div>
                </Popover.Content>
              </Popover.Root>
              {#if onTimestampChange}
                <span class="text-[#4f545c]">&#8226;</span>
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <Switch checked={!!timestamp} onCheckedChange={(c) => onTimestampChange(!!c)} class="scale-75" />
                  <span>{formattedTimestamp || 'Timestamp'}</span>
                </label>
              {/if}
            </div>
          {/if}
        </div>
      </div>
    </div>

    <!-- Link buttons -->
    {#if onLinkButtonsChange}
      <div class="mt-3 flex flex-wrap gap-2">
        {#each linkButtons || [] as button, index}
          <Popover.Root>
            <Popover.Trigger
              class="inline-flex items-center gap-2 rounded-md bg-[#4f545c] px-3 py-2 text-sm font-medium text-white hover:bg-[#5d6269] cursor-pointer"
            >
              {#if button.emoji}<span>{button.emoji}</span>{/if}
              <span>{button.label || 'Button'}</span>
            </Popover.Trigger>
            <Popover.Content class="w-72 p-3" side="top">
              <div class="flex items-center justify-between mb-2">
                <Label class="text-xs">Button {index + 1}</Label>
                <Button type="button" variant="ghost" size="sm" class="h-6" onclick={() => removeLinkButton(index)}>
                  <Trash2 class="h-3 w-3" />
                </Button>
              </div>
              <Input class="mb-2" placeholder="Label" value={button.label || ''} oninput={(e) => updateLinkButton(index, { label: (e.target as HTMLInputElement).value })} />
              <Input class="font-mono text-sm" placeholder="https://..." value={button.url || ''} oninput={(e) => updateLinkButton(index, { url: (e.target as HTMLInputElement).value })} />
              <Input class="mt-2 text-sm" placeholder="Emoji" value={button.emoji || ''} oninput={(e) => updateLinkButton(index, { emoji: (e.target as HTMLInputElement).value })} />
            </Popover.Content>
          </Popover.Root>
        {/each}
        <Button type="button" variant="outline" size="sm" class="border-dashed" onclick={addLinkButton}>
          <Plus class="mr-1 h-3 w-3" />
          Add button
        </Button>
      </div>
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
  :global(.embed-inline-editor .embed-markdown p) {
    margin: 0.25rem 0;
    color: #dcddde;
  }
  :global(.embed-inline-editor .embed-markdown p:first-child) {
    margin-top: 0;
  }
  :global(.embed-inline-editor .embed-markdown p:last-child) {
    margin-bottom: 0;
  }
  :global(.embed-inline-editor .template-editor textarea) {
    min-height: 2.5rem;
    background: transparent;
    border: none;
    resize: none;
  }
</style>
