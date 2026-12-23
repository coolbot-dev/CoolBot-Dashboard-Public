<script lang="ts">
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import StatusBadge from '$lib/components/ui/status-badge.svelte';
  import { Callout, Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import * as Table from '$lib/components/ui/table';
  import type { PageData } from './$types';
  import { enhance } from '$app/forms';
  import { goto, invalidateAll } from '$app/navigation';

  let { data, form }: { data: PageData; form: any } = $props();

  let createMode = $state('together');

  $effect(() => {
    if (form?.message) {
      if (form.success) toast.success(form.message);
      else toast.error(form.message);
    }
  });

  const serverId = $derived(data.serverId);
  const serverName = $derived(String((data.server as any)?.object_name ?? (data.server as any)?.name ?? 'Server'));
  const federations = $derived(Array.isArray(data.federations) ? data.federations : []);
  const federationsSorted = $derived.by(() =>
    [...federations].sort((a, b) => {
      const ta = String(a.title?.trim() || a.id || '').toLowerCase();
      const tb = String(b.title?.trim() || b.id || '').toLowerCase();
      const c = ta.localeCompare(tb);
      return c !== 0 ? c : String(a.id).localeCompare(String(b.id));
    })
  );
  const canManage = $derived(Boolean(data.canCreateOrManageRoster));

  function isHost(f: { hostGuildId?: string }) {
    return f.hostGuildId != null && String(f.hostGuildId) === String(serverId);
  }

  function openFederation(fedId: string) {
    void goto(`/u/${serverId}/roster/federation/${fedId}`);
  }
</script>

<svelte:head>
  <title>Federated operations - {serverName}</title>
</svelte:head>

<Page>
  <PageToolbar>
    {#if canManage}
      <form
        method="POST"
        action="?/create"
        class="flex flex-wrap items-end gap-3"
        use:enhance={() =>
          async ({ result }) => {
            if (result.type === 'success') {
              await invalidateAll();
              const id = (result.data as { createdFederationId?: string } | undefined)?.createdFederationId;
              if (id) {
                await goto(`/u/${serverId}/roster/federation/${id}`);
              }
            }
          }}
      >
        <div class="w-[min(100%,10rem)] space-y-1">
          <Label for="fed-create-mode" class="text-xs text-muted-foreground">Mode</Label>
          <select
            id="fed-create-mode"
            name="mode"
            bind:value={createMode}
            class="h-8 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm"
          >
            <option value="together">Together</option>
            <option value="versus">Versus</option>
          </select>
        </div>
        <div class="min-w-[min(100%,12rem)] space-y-1">
          <Label for="fed-create-title" class="text-xs text-muted-foreground">Title (optional)</Label>
          <Input id="fed-create-title" name="title" placeholder="Joint op" class="h-8" />
        </div>
        {#if createMode === 'versus'}
          <div class="w-[min(100%,9rem)] space-y-1">
            <Label for="fed-create-cap" class="text-xs text-muted-foreground">Max signups (this server)</Label>
            <Input
              id="fed-create-cap"
              name="maxSignupsHost"
              type="number"
              min="1"
              placeholder="Optional"
              class="h-8"
            />
          </div>
        {/if}
        <Button type="submit" size="sm" class="shrink-0">Create</Button>
      </form>
    {/if}
    {#snippet actions()}
      <span class="hidden text-xs text-muted-foreground md:inline">
        {canManage
          ? 'Hosting requires Pro. Partners can accept invites on any tier.'
          : 'Hosting requires roster create or manage permission.'}
      </span>
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if data.loadError}
      <div class="p-4">
        <Callout variant="danger">Could not load federated operations: {data.loadError}</Callout>
      </div>
    {/if}

    <div data-guide="federation-list">
      {#if federationsSorted.length === 0}
        <PageState
          variant="empty"
          title="No federated operations yet"
          message={canManage
            ? 'Create one above, or accept an invite from another server.'
            : 'Accept an invite from another server, or ask an admin to host one.'}
        />
      {:else}
        <!-- Native table: Table.Root wraps in an overflow container which would break the sticky header. -->
        <table class="w-full caption-bottom text-sm">
          <Table.Header class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
            <Table.Row>
              <Table.Head class="h-10">Name</Table.Head>
              <Table.Head class="h-10">Mode</Table.Head>
              <Table.Head class="h-10">Status</Table.Head>
              <Table.Head class="h-10">Role</Table.Head>
              <Table.Head class="h-10 w-[120px] text-right">Actions</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each federationsSorted as f (f.id)}
              <Table.Row class="cursor-pointer hover:bg-muted/50" onclick={() => openFederation(String(f.id))}>
                <Table.Cell>
                  <div class="flex flex-col gap-0.5">
                    <span class="font-medium text-foreground">{f.title?.trim() ? f.title : f.id}</span>
                    {#if f.title?.trim()}
                      <span class="font-mono text-[0.8125rem] text-muted-foreground">{f.id}</span>
                    {/if}
                  </div>
                </Table.Cell>
                <Table.Cell class="capitalize text-muted-foreground">{f.mode}</Table.Cell>
                <Table.Cell><StatusBadge status={f.status} /></Table.Cell>
                <Table.Cell>
                  {#if isHost(f)}
                    <Badge variant="info" class="font-normal">Host</Badge>
                  {:else}
                    <Badge variant="muted" class="font-normal">Participant</Badge>
                  {/if}
                </Table.Cell>
                <Table.Cell class="text-right" onclick={(e) => e.stopPropagation()}>
                  <Button variant="outline" size="sm" href="/u/{serverId}/roster/federation/{f.id}">Open</Button>
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </table>
      {/if}
    </div>
  </PageBody>
</Page>
