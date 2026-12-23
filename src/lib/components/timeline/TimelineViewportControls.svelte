<script lang="ts">
  import { ChevronLeft, ChevronRight } from 'lucide-svelte';
  import { Button } from '$lib/components/ui/button';
  import { ButtonGroup } from '$lib/components/ui/button-group';
  import type { TimelineZoomPreset } from './model.js';

  let {
    presets,
    selectedPresetKey,
    onSelectPreset,
    onPageBack,
    onPageForward,
    disablePaging = false
  }: {
    presets: TimelineZoomPreset[];
    selectedPresetKey: string;
    onSelectPreset: (key: string) => void;
    onPageBack: () => void;
    onPageForward: () => void;
    disablePaging?: boolean;
  } = $props();
</script>

<div class="flex flex-wrap items-center gap-3">
  <ButtonGroup>
    <Button variant="outline" size="sm" onclick={onPageBack} disabled={disablePaging} aria-label="Previous timeline window">
      <ChevronLeft class="h-4 w-4" />
    </Button>
    <Button variant="outline" size="sm" onclick={onPageForward} disabled={disablePaging} aria-label="Next timeline window">
      <ChevronRight class="h-4 w-4" />
    </Button>
  </ButtonGroup>
  <ButtonGroup class="flex-wrap">
    {#each presets as preset}
      <Button
        size="sm"
        variant={selectedPresetKey === preset.key ? 'default' : 'outline'}
        aria-pressed={selectedPresetKey === preset.key}
        onclick={() => onSelectPreset(preset.key)}
      >
        {preset.label}
      </Button>
    {/each}
  </ButtonGroup>
</div>
