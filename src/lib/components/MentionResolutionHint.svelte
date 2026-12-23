<script lang="ts">
  import GuildRenderedContent from '$lib/components/GuildRenderedContent.svelte';
  import { hasDiscordMentionSyntax } from '$lib/utils/discordMentions';

  interface Props {
    content?: string | null;
    serverId?: string | null;
    label?: string;
    class?: string;
  }

  let {
    content = '',
    serverId = '',
    label = 'Mention preview',
    class: className = ''
  }: Props = $props();

  const shouldShow = $derived(
    Boolean(serverId && content && hasDiscordMentionSyntax(content))
  );
</script>

{#if shouldShow}
  <div class={`mt-2 rounded-md border border-border/60 bg-muted/30 px-3 py-2 ${className}`.trim()}>
    <div class="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
      {label}
    </div>
    <div class="prose prose-sm max-w-none whitespace-pre-wrap break-words text-sm">
      <GuildRenderedContent content={content} serverId={serverId} />
    </div>
  </div>
{/if}
