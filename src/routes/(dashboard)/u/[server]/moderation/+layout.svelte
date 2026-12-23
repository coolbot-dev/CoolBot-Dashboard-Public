<script lang="ts">
  import { moderationRealtime } from '$lib/client/moderationRealtime';
  import { Callout } from '$lib/components/page';

  let { data, children } = $props();
  const serverId = $derived((data as { serverId?: string }).serverId ?? '');
  let readinessReady = $state(true);
  let readinessMissing = $state<string[]>([]);

  $effect(() => {
    const id = serverId;
    if (!id) return;
    let cancelled = false;
    void moderationRealtime
      .getContext(id)
      .then((ctx: any) => {
        if (cancelled) return;
        readinessReady = Boolean(ctx?.moderationReady);
        readinessMissing = Array.isArray(ctx?.moderationReadinessMissing) ? ctx.moderationReadinessMissing : [];
      })
      .catch(() => {
        if (!cancelled) readinessReady = true;
      });
    return () => {
      cancelled = true;
    };
  });
</script>

<div class="flex h-full min-h-0 flex-col">
  {#if !readinessReady}
    <Callout variant="warning" class="shrink-0 rounded-none border-x-0 border-t-0">
      <p class="font-medium">Moderation is not fully configured</p>
      {#if readinessMissing.length}
        <p class="text-muted-foreground">Missing: {readinessMissing.join(', ')}</p>
      {/if}
      <a
        class="inline-flex text-primary underline underline-offset-4 hover:text-primary/90"
        href="/u/{serverId}/moderation/config">Open moderation settings</a>
    </Callout>
  {/if}

  <div class="min-h-0 flex-1">
    {#if children}{@render children()}{/if}
  </div>
</div>
