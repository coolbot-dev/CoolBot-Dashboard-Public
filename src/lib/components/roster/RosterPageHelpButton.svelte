<script lang="ts">
  import { page } from '$app/state';
  import type { ClassValue } from 'clsx';
  import { Button } from '$lib/components/ui/button';
  import { buildRosterTourSteps } from '$lib/roster/rosterTourRegistry';
  import { startRosterTour } from '$lib/roster/rosterTourEngine';
  import { resolveRosterTourPageId } from '$lib/roster/rosterTourPaths';
  import { cn } from '$lib/utils';
  import { CircleHelp } from 'lucide-svelte';

  type Props = { class?: ClassValue };
  let { class: className = undefined }: Props = $props();

  const tourPageId = $derived(resolveRosterTourPageId(page.url.pathname));

  function handleHelpClick() {
    const id = tourPageId;
    if (!id) return;
    const steps = buildRosterTourSteps(id);
    startRosterTour(id, steps);
  }
</script>

{#if tourPageId}
  <Button
    type="button"
    variant="ghost"
    size="sm"
    class={cn(
      'h-9 shrink-0 gap-1.5 px-2.5 text-sm font-medium text-muted-foreground hover:bg-accent/80 hover:text-foreground',
      className
    )}
    aria-label="Open page help walkthrough"
    onclick={handleHelpClick}
  >
    <CircleHelp class="size-4 shrink-0 opacity-80" aria-hidden="true" />
    Help
  </Button>
{/if}
