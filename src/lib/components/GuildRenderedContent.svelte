<script lang="ts">
  import {
    currentGuildMentionServerId,
    discordMentionStore,
    ensureGuildResources,
    ensureUsers
  } from '$lib/stores/discordMentionStore';
  import {
    extractDiscordUserIds,
    hasDiscordMentionSyntax,
    type GuildMentionDirectory
  } from '$lib/utils/discordMentions';
  import { renderMarkdown, renderRichContent } from '$lib/utils/markdown';

  interface Props {
    content?: string | null;
    serverId?: string | null;
    allowImages?: boolean;
    mode?: 'markdown' | 'rich';
    emptyHtml?: string;
  }

  const EMPTY_DIRECTORY: GuildMentionDirectory = {
    rolesById: {},
    channelsById: {},
    usersById: {}
  };

  let {
    content = '',
    serverId = '',
    allowImages = false,
    mode = 'markdown',
    emptyHtml = ''
  }: Props = $props();

  const effectiveServerId = $derived((serverId || $currentGuildMentionServerId || '').trim());
  const mentionDirectory = $derived.by(() => {
    const guildId = effectiveServerId;
    return guildId ? ($discordMentionStore[guildId]?.directory ?? EMPTY_DIRECTORY) : EMPTY_DIRECTORY;
  });
  const renderedHtml = $derived.by(() => {
    const value = content ?? '';
    if (!value) return emptyHtml;
    if (mode === 'rich') {
      return renderRichContent(value, { allowImages, mentionDirectory });
    }
    return renderMarkdown(value, { allowImages, mentionDirectory });
  });

  $effect(() => {
    const value = content ?? '';
    const guildId = effectiveServerId;
    if (!guildId || !value || !hasDiscordMentionSyntax(value)) return;
    void ensureGuildResources(guildId);
    void ensureUsers(guildId, extractDiscordUserIds(value));
  });
</script>

{@html renderedHtml}
