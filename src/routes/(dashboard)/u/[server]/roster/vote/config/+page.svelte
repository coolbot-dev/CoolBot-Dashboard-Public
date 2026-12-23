<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { Page, PageState } from '$lib/components/page';

  // Redirect to vote page; parent load already does server redirect, this is a fallback
  $effect(() => {
    const serverId = (page.params as { server?: string })?.server;
    if (serverId) goto(`/u/${serverId}/roster/vote`, { replaceState: true });
  });
</script>

<Page>
  <PageState variant="empty" title="Redirecting to vote…" />
</Page>
