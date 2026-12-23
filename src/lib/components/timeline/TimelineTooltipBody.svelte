<script lang="ts">
  let {
    title,
    subtitle = '',
    lines = [],
    avatar = null
  }: {
    title: string;
    subtitle?: string;
    lines?: string[];
    avatar?: string | null;
  } = $props();
</script>

<div class="flex max-w-72 items-start gap-3">
  {#if avatar}
    <img
      src={avatar}
      alt=""
      class="h-8 w-8 rounded-full border border-border object-cover"
      loading="lazy"
    />
  {/if}
  <div class="grid gap-1">
    <div class="font-semibold text-popover-foreground">{title}</div>
    {#if subtitle}
      <div class="text-xs text-muted-foreground">{subtitle}</div>
    {/if}
    {#if lines.length > 0}
      <ul class="grid gap-1 text-xs text-muted-foreground">
        {#each lines as line}
          <li>{line}</li>
        {/each}
      </ul>
    {/if}
  </div>
</div>
