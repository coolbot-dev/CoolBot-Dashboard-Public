<script lang="ts">
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import * as Table from '$lib/components/ui/table';

  interface LogFile {
    name: string;
    size: number;
    lastModified: number;
  }

  let { data } = $props();

  function formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  function formatDate(timestamp: number): string {
    return new Date(timestamp).toLocaleString();
  }

  function refreshLogs() {
    window.location.reload();
  }
</script>

<svelte:head>
  <title>Owner – Logs</title>
</svelte:head>

<div class="space-y-6">
  <div class="flex justify-end gap-2">
    <Button href="/u/owner/live-log" variant="outline">Live Log</Button>
    <Button onclick={refreshLogs} variant="outline">Refresh</Button>
  </div>

  {#if data.error}
    <Card class="border-destructive">
      <CardHeader>
        <CardTitle class="text-destructive">Error</CardTitle>
      </CardHeader>
      <CardContent>
        <p class="text-sm text-muted-foreground">{data.error}</p>
      </CardContent>
    </Card>
  {/if}

  <Card>
    <CardHeader>
      <CardTitle>Available Log Files</CardTitle>
      <CardDescription>{data.logFiles?.length ?? 0} log files available</CardDescription>
    </CardHeader>
    <CardContent>
      {#if data.logFiles && data.logFiles.length > 0}
        <div class="overflow-x-auto">
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.Head>Filename</Table.Head>
                <Table.Head>Size</Table.Head>
                <Table.Head>Last Modified</Table.Head>
                <Table.Head>Actions</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each data.logFiles as logFile}
                <Table.Row>
                  <Table.Cell class="font-mono text-sm">{logFile.name}</Table.Cell>
                  <Table.Cell>{formatFileSize(logFile.size)}</Table.Cell>
                  <Table.Cell>{formatDate(logFile.lastModified)}</Table.Cell>
                  <Table.Cell>
                    <Button size="sm" href={`/u/owner/logs/${encodeURIComponent(logFile.name)}`}>
                      View
                    </Button>
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </div>
      {:else}
        <p class="text-muted-foreground italic py-4">No log files available.</p>
      {/if}
    </CardContent>
  </Card>
</div>

