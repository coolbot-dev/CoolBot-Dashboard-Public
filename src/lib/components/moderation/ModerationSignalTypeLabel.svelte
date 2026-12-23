<script lang="ts">
  import * as Tooltip from '$lib/components/ui/tooltip';
  import { getModerationSignalTypeInfo } from '$lib/moderation/signalTypeInfo';

  let { signalType }: { signalType: string | undefined } = $props();

  const info = $derived(getModerationSignalTypeInfo(signalType));
</script>

<Tooltip.Root delayDuration={200}>
  <Tooltip.Trigger
    class="max-w-[min(280px,100%)] cursor-help text-left underline decoration-dotted decoration-muted-foreground/60 underline-offset-2"
  >
    <div class="font-medium leading-snug text-foreground">{info.title}</div>
    <div class="mt-0.5 font-mono text-[10px] text-muted-foreground">{signalType ?? '—'}</div>
  </Tooltip.Trigger>
  <Tooltip.Content side="top" class="max-w-sm text-left text-xs">
    <p class="font-semibold">{info.title}</p>
    <p class="mt-1.5 text-muted-foreground">{info.description}</p>
  </Tooltip.Content>
</Tooltip.Root>
