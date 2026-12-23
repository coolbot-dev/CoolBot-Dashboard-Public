<script lang="ts">
  import { Page, PageState } from '$lib/components/page';
  import { Lock } from 'lucide-svelte';
  import { page } from '$app/state';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const permission = $derived(page.url.searchParams.get('permission') || 'access');
  const serverName = $derived((data.server as any)?.object_name || 'this server');
</script>

<svelte:head>
  <title>No Access - {serverName}</title>
</svelte:head>

<Page>
  <PageState
    variant="error"
    title="Access denied"
    message="You don't have {permission} permission for {serverName}. Please contact a server administrator if you believe this is an error."
  >
    <Lock class="size-8 text-muted-foreground" />
  </PageState>
</Page>
