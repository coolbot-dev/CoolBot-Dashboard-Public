<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { startTraceCollectors, stopTraceCollectors, setTraceMetaOverrides } from '$lib/trace';

  let { gitRef = 'local', gitSha = 'local' }: { gitRef?: string; gitSha?: string } = $props();

  onMount(() => {
    setTraceMetaOverrides({ gitRef, gitSha });
    startTraceCollectors();
  });

  onDestroy(() => {
    stopTraceCollectors();
  });
</script>
