<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import '$lib/moderation/moderationStatusRows.css';
  import { moderationCaseTableRowClass, toTitleCaseLabel } from '$lib/moderation/displayLabels';
  import * as Table from '$lib/components/ui/table';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Callout, Page, PageBody, PageState, PageToolbar, Stat, StatStrip } from '$lib/components/page';
  import { goto } from '$app/navigation';
  import { Plus } from 'lucide-svelte';
  import { moderationStore } from '$lib/stores/moderationStore';
  import { moderationRealtime } from '$lib/client/moderationRealtime';

  let { data }: { data: PageData } = $props();
  let loadError = $state<string | null>((data as any).loadError ?? null);
  let loading = $state(true);
  const guildState = $derived($moderationStore[data.serverId] ?? { cases: [], reports: [], context: null });

  function caseStatusVariant(status: string | null | undefined): 'info' | 'success' | 'muted' {
    switch (status) {
      case 'new':
        return 'info';
      case 'open':
        return 'success';
      default:
        return 'muted';
    }
  }

  onMount(() => {
    let active = true;
    (async () => {
      try {
        const [context, casesData, reportsData] = await Promise.all([
          moderationRealtime.getContext(data.serverId),
          moderationRealtime.listCases(data.serverId, 25),
          moderationRealtime.listReports(data.serverId, 25)
        ]);
        if (!active) return;
        moderationStore.setContext(data.serverId, context);
        moderationStore.setCases(data.serverId, Array.isArray(casesData?.items) ? casesData.items : []);
        moderationStore.setReports(data.serverId, Array.isArray(reportsData?.items) ? reportsData.items : []);
      } catch (error) {
        if (!active) return;
        loadError = error instanceof Error ? error.message : 'Failed to load moderation';
      } finally {
        if (active) loading = false;
      }
    })();
    return () => {
      active = false;
    };
  });
</script>

<svelte:head>
  <title>Moderation</title>
</svelte:head>

<Page>
  <PageToolbar>
    {#snippet actions()}
      <Button size="sm" onclick={() => goto(`/u/${data.serverId}/moderation/cases?create=1`)}>
        <Plus class="mr-1 h-4 w-4" aria-hidden="true" />
        Create case
      </Button>
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    <div class="space-y-4 p-4 md:p-6">
      {#if (data as any).loadError || loadError}
        <Callout variant="danger">{(data as any).loadError ?? loadError}</Callout>
      {/if}

      <StatStrip>
        <Stat label="Open cases" value={guildState.cases.filter((row: any) => row.status !== 'closed').length} />
        <Stat label="New reports" value={guildState.reports.filter((row: any) => row.status === 'new').length} />
        <Stat label="Message retention" value="{guildState.context?.config?.broadMessageRetentionDays ?? 90} days" />
      </StatStrip>
    </div>

    <div class="border-y border-border px-4 py-2">
      <h2 class="font-serif text-sm font-semibold">Latest cases</h2>
    </div>

    {#if loading && guildState.cases.length === 0}
      <PageState variant="loading" skeleton="table" />
    {:else if guildState.cases.length === 0}
      <PageState variant="empty" title="No cases yet" />
    {:else}
      <table class="w-full text-sm">
        <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
          <Table.Row>
            <Table.Head class="h-9">Case</Table.Head>
            <Table.Head class="h-9">Status</Table.Head>
            <Table.Head class="h-9">Type</Table.Head>
            <Table.Head class="h-9">Priority</Table.Head>
            <Table.Head class="h-9 text-right">Open</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each guildState.cases as row}
            <Table.Row
              class="cursor-pointer {moderationCaseTableRowClass(row.status)}"
              onclick={() => goto(`/u/${data.serverId}/moderation/cases/${row.snowflakeID}`)}
            >
              <Table.Cell class="tabular-nums">#{row.caseNumber}</Table.Cell>
              <Table.Cell>
                <Badge variant={caseStatusVariant(row.status)}>{toTitleCaseLabel(row.status)}</Badge>
              </Table.Cell>
              <Table.Cell>{toTitleCaseLabel(row.type)}</Table.Cell>
              <Table.Cell>{toTitleCaseLabel(row.priority)}</Table.Cell>
              <Table.Cell class="text-right">
                <Button
                  size="sm"
                  variant="outline"
                  onclick={(event) => {
                    event.stopPropagation();
                    goto(`/u/${data.serverId}/moderation/cases/${row.snowflakeID}`);
                  }}>View</Button
                >
              </Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </table>
    {/if}
  </PageBody>
</Page>
