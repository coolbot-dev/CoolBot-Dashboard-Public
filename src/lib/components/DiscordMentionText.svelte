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
    replaceDiscordMentions,
    type GuildMentionDirectory
  } from '$lib/utils/discordMentions';

  interface Props {
    content?: string | null;
    serverId?: string | null;
    tag?: keyof HTMLElementTagNameMap;
    class?: string;
  }

  const EMPTY_DIRECTORY: GuildMentionDirectory = {
    rolesById: {},
    channelsById: {},
    usersById: {}
  };

  let {
    content = '',
    serverId = '',
    tag = 'div',
    class: className = ''
  }: Props = $props();

  const effectiveServerId = $derived((serverId || $currentGuildMentionServerId || '').trim());
  const mentionDirectory = $derived.by(() => {
    const guildId = effectiveServerId;
    return guildId ? ($discordMentionStore[guildId]?.directory ?? EMPTY_DIRECTORY) : EMPTY_DIRECTORY;
  });
  const resolvedText = $derived.by(() => {
    const value = content ?? '';
    if (!value || !effectiveServerId) return value;
    return replaceDiscordMentions(value, mentionDirectory);
  });

  $effect(() => {
    const value = content ?? '';
    const guildId = effectiveServerId;
    if (!guildId || !value || !hasDiscordMentionSyntax(value)) return;
    void ensureGuildResources(guildId);
    void ensureUsers(guildId, extractDiscordUserIds(value));
  });
</script>

<svelte:element this={tag} class={className}>{resolvedText}</svelte:element>
