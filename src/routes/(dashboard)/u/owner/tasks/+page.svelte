<script lang="ts">
  import { onMount } from 'svelte';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import * as Table from '$lib/components/ui/table';
  import { Loader2, PlayCircle, AlertCircle, RefreshCw } from 'lucide-svelte';
  import { DashboardPageActions, DashboardPageContent, DashboardStateCard, DashboardTableCard } from '$lib/components/dashboard';

  interface TaskItem {
    id: string;
    name: string;
    description: string;
  }

  let list = $state<TaskItem[]>([]);
  let isLoading = $state(true);
  let error = $state<string | null>(null);
  let runningId = $state<string | null>(null);

  async function loadTasks() {
    isLoading = true;
    error = null;
    try {
      const response = await fetch('/api/owner/tasks');
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.error?.message || data?.error || 'Failed to load tasks');
      }
      const result = await response.json();
      list = Array.isArray(result?.data) ? result.data : [];
    } catch (e: unknown) {
      error = e instanceof Error ? e.message : 'Failed to load tasks';
      list = [];
    } finally {
      isLoading = false;
    }
  }

  async function runTask(id: string) {
    runningId = id;
    error = null;
    try {
      const response = await fetch(`/api/owner/tasks/${encodeURIComponent(id)}/run`, {
        method: 'POST'
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result?.error?.message || result?.error || 'Run failed');
      }
      // Success: task was scheduled; no need to refresh list
    } catch (e: unknown) {
      error = e instanceof Error ? e.message : 'Run failed';
    } finally {
      runningId = null;
    }
  }

  onMount(() => {
    loadTasks();
  });
</script>

<svelte:head>
  <title>Scheduled tasks - Owner</title>
</svelte:head>

<DashboardPageContent>
  <Card>
    <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
      <div class="space-y-1">
        <CardTitle class="text-xl">Scheduled tasks</CardTitle>
        <CardDescription>Run maintenance tasks on demand.</CardDescription>
      </div>
      <DashboardPageActions>
        <Button variant="outline" onclick={loadTasks} disabled={isLoading}>
          <RefreshCw class="h-4 w-4 mr-2 {isLoading ? 'animate-spin' : ''}" />
          Refresh
        </Button>
      </DashboardPageActions>
    </CardHeader>
  </Card>

  {#if error}
    <DashboardStateCard variant="error" message={error} onRetry={loadTasks} />
  {:else if isLoading}
    <DashboardStateCard variant="loading" loadingLabel="Loading tasks…" />
  {:else if list.length === 0}
    <DashboardStateCard variant="empty" message="No tasks available." />
  {:else}
    <DashboardTableCard>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>Task</Table.Head>
              <Table.Head>Description</Table.Head>
              <Table.Head class="w-[120px] text-right">Actions</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each list as task (task.id)}
              <Table.Row class="hover:bg-muted/50">
                <Table.Cell class="font-medium">{task.name}</Table.Cell>
                <Table.Cell class="text-muted-foreground text-sm">{task.description}</Table.Cell>
                <Table.Cell class="text-right" onclick={(e) => e.stopPropagation()}>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={runningId !== null}
                    onclick={() => runTask(task.id)}
                  >
                    {#if runningId === task.id}
                      <Loader2 class="h-4 w-4 mr-1.5 animate-spin" />
                    {:else}
                      <PlayCircle class="h-4 w-4 mr-1.5" />
                    {/if}
                    Run
                  </Button>
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
    </DashboardTableCard>
  {/if}
</DashboardPageContent>
