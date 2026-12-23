<script lang="ts">
  import { Label } from '$lib/components/ui/label';
  import { Switch } from '$lib/components/ui/switch';
  import TemplateEditor from './TemplateEditor.svelte';
  import EmbedInlineEditor from '$lib/components/previews/EmbedInlineEditor.svelte';
  import type { MessageTemplate, MessageTemplateEmbed } from '$lib/message-template';
  import { createEmptyMessageTemplate } from '$lib/message-template';

  let {
    message = $bindable(createEmptyMessageTemplate()),
    availableOutputs = [],
    serverId = '',
    showLibraryInsert = false,
    libraryItems = [],
    onInsertLibrary = (_item: any) => {}
  }: {
    message: MessageTemplate;
    availableOutputs?: Array<{ label: string; value: string }>;
    serverId?: string;
    showLibraryInsert?: boolean;
    libraryItems?: Array<{ snowflakeID: string; title?: string; content?: string }>;
    onInsertLibrary?: (item: any) => void;
  } = $props();

  function defaultEmbed(): MessageTemplateEmbed {
    return createEmptyMessageTemplate().embed!;
  }

  function ensureShape() {
    if (message.content === undefined) message.content = '';
    if (!Array.isArray(message.linkButtons)) message.linkButtons = [];
    if (message.embed) {
      const defaults = defaultEmbed();
      const embed = message.embed;
      const author = embed.author || {};
      const footer = embed.footer || {};
      const fields = Array.isArray(embed.fields) ? embed.fields : [];
      const needsEmbedNormalization =
        embed.title === undefined ||
        embed.description === undefined ||
        embed.url === undefined ||
        embed.color === undefined ||
        embed.timestamp === undefined ||
        embed.thumbnailUrl === undefined ||
        embed.imageUrl === undefined ||
        !Array.isArray(embed.fields) ||
        embed.author == null ||
        embed.author.name === undefined ||
        embed.author.url === undefined ||
        embed.author.iconUrl === undefined ||
        embed.footer == null ||
        embed.footer.text === undefined ||
        embed.footer.iconUrl === undefined;
      if (needsEmbedNormalization) {
        message.embed = {
          ...defaults,
          ...embed,
          author: { ...defaults.author, ...author },
          footer: { ...defaults.footer, ...footer },
          fields
        };
      }
    }
  }

  function enableEmbed() {
    if (!message.embed) message.embed = defaultEmbed();
    ensureShape();
  }

  function setEmbedEnabled(enabled: boolean) {
    if (enabled) enableEmbed();
    else message.embed = null;
  }

  function updateEmbed(patch: Partial<MessageTemplateEmbed>) {
    enableEmbed();
    message.embed = { ...(message.embed || defaultEmbed()), ...patch };
  }

  function updateAuthor(patch: { name?: string; url?: string; iconUrl?: string }) {
    enableEmbed();
    message.embed = {
      ...(message.embed || defaultEmbed()),
      author: { ...(message.embed?.author || {}), ...patch }
    };
  }

  function updateFooter(patch: { text?: string; iconUrl?: string }) {
    enableEmbed();
    message.embed = {
      ...(message.embed || defaultEmbed()),
      footer: { ...(message.embed?.footer || {}), ...patch }
    };
  }

  $effect(() => {
    ensureShape();
  });
</script>

<div class="space-y-4">
  <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
    <div>
      <p class="text-sm font-semibold">Message</p>
      <p class="text-xs text-muted-foreground">Click anywhere on the embed to edit. Use the left bar to change color.</p>
    </div>
    <div class="flex items-center gap-3">
      {#if showLibraryInsert && libraryItems.length > 0}
        <select
          class="rounded-md border border-input bg-background px-3 py-2 text-sm"
          onchange={(event) => {
            const selected = libraryItems.find((item) => item.snowflakeID === event.currentTarget.value);
            if (selected) onInsertLibrary(selected);
            event.currentTarget.value = '';
          }}
        >
          <option value="">Insert from library</option>
          {#each libraryItems as item}
            <option value={item.snowflakeID}>{item.title || item.content || item.snowflakeID}</option>
          {/each}
        </select>
      {/if}
      <div class="flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2">
        <Label class="text-xs font-medium">Enable embed</Label>
        <Switch checked={!!message.embed} onCheckedChange={(checked) => setEmbedEnabled(!!checked)} />
      </div>
    </div>
  </div>

  <div class="rounded-lg border border-border bg-card p-4">
    {#if message.embed}
      <EmbedInlineEditor
        messageContent={message.content || ''}
        {serverId}
        title={message.embed.title || ''}
        description={message.embed.description || ''}
        url={message.embed.url || ''}
        color={message.embed.color ?? '#5865F2'}
        authorName={message.embed.author?.name || ''}
        authorUrl={message.embed.author?.url || ''}
        authorIconUrl={message.embed.author?.iconUrl || ''}
        thumbnailUrl={message.embed.thumbnailUrl || ''}
        imageUrl={message.embed.imageUrl || ''}
        footerText={message.embed.footer?.text || ''}
        footerIconUrl={message.embed.footer?.iconUrl || ''}
        timestamp={!!message.embed.timestamp}
        fields={message.embed.fields || []}
        linkButtons={message.linkButtons || []}
        {availableOutputs}
        onMessageContentChange={(v) => (message.content = v)}
        onTitleChange={(v) => updateEmbed({ title: v })}
        onDescriptionChange={(v) => updateEmbed({ description: v })}
        onUrlChange={(v) => updateEmbed({ url: v })}
        onColorChange={(v) => updateEmbed({ color: v })}
        onAuthorNameChange={(v) => updateAuthor({ name: v })}
        onAuthorUrlChange={(v) => updateAuthor({ url: v })}
        onAuthorIconUrlChange={(v) => updateAuthor({ iconUrl: v })}
        onThumbnailUrlChange={(v) => updateEmbed({ thumbnailUrl: v })}
        onImageUrlChange={(v) => updateEmbed({ imageUrl: v })}
        onFooterTextChange={(v) => updateFooter({ text: v })}
        onFooterIconUrlChange={(v) => updateFooter({ iconUrl: v })}
        onTimestampChange={(v) => updateEmbed({ timestamp: v })}
        onFieldsChange={(fields) => {
          enableEmbed();
          message.embed!.fields = fields;
        }}
        onLinkButtonsChange={(buttons) =>
          (message.linkButtons = (buttons || []).map((b) => ({
            label: b?.label ?? '',
            url: b?.url ?? '',
            emoji: b?.emoji ?? ''
          })))}
      />
    {:else}
      <div class="rounded-md border border-input bg-muted/30 p-3">
        <TemplateEditor
          value={message.content || ''}
          onchange={(v) => (message.content = v)}
          placeholder="Message text (optional). Enable embed above to add a rich card."
          {serverId}
          {availableOutputs}
        />
      </div>
    {/if}
  </div>
</div>
