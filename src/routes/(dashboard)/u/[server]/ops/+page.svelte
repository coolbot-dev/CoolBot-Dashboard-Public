<script lang="ts">
  import type { PageData } from './$types';
  import { Page } from '$lib/components/page';
  import OpsConsole from '$lib/components/server/OpsConsole.svelte';

  let { data }: { data: PageData } = $props();
</script>

<Page>
  <div class="min-h-0 flex-1 overflow-hidden">
    <OpsConsole {data} />
  </div>
</Page>
