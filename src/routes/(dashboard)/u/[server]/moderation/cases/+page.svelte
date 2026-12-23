<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageData } from './$types';
  import { page } from '$app/stores';
  import '$lib/moderation/moderationStatusRows.css';
  import { moderationCaseTableRowClass, toTitleCaseLabel } from '$lib/moderation/displayLabels';
  import { Page, PageBody, PageState, PageToolbar } from '$lib/components/page';
  import { toast } from '$lib/toast/toast.svelte';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import * as Dialog from '$lib/components/ui/dialog';
  import { goto } from '$app/navigation';
  import { moderationStore } from '$lib/stores/moderationStore';
  import { moderationRealtime } from '$lib/client/moderationRealtime';
  import { Plus, RefreshCw } from 'lucide-svelte';

  let { data }: { data: PageData } = $props();
  let loadError = $state<string | null>(null);
  let loading = $state(true);
  let statusFilter = $state('');
  let search = $state('');
  const guildState = $derived($moderationStore[data.serverId] ?? { cases: [] });
  let createOpen = $state(false);
  let createPending = $state(false);
  let createError = $state<string | null>(null);
  let createForm = $state({
    title: '',
    summary: '',
    type: 'other',
    subjectUserId: ''
  });

  const selectClass = 'h-8 rounded-md border border-input bg-background px-2 text-sm';

  async function reload() {
    loadError = null;
    loading = true;
    try {
      const [context, casesData] = await Promise.all([
        moderationRealtime.getContext(data.serverId),
        moderationRealtime.listCases(data.serverId, 200)
      ]);
      moderationStore.setContext(data.serverId, context);
      moderationStore.setCases(data.serverId, Array.isArray(casesData?.items) ? casesData.items : []);
    } catch (error) {
      loadError = error instanceof Error ? error.message : 'Failed to load cases';
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void reload();
  });

  $effect(() => {
    const sp = $page.url.searchParams;
    statusFilter = sp.get('status') ?? '';
    search = sp.get('q') ?? '';
    if (sp.get('create') === '1') {
      createOpen = true;
      goto(`/u/${data.serverId}/moderation/cases`, { replaceState: true });
    }
  });

  async function submitCreateCase() {
    createError = null;
    const title = createForm.title.trim();
    if (!title) {
      createError = 'Title is required.';
      return;
    }
    createPending = true;
    try {
      const body: Record<string, string> = {
        title,
        summary: createForm.summary.trim(),
        type: createForm.type || 'other',
        priority: 'normal',
        severity: 'info'
      };
      const sid = createForm.subjectUserId.trim();
      if (sid) body.subjectUserId = sid;
      const res = await moderationRealtime.createCase(data.serverId, body);
      const created = res?.item;
      if (created?.snowflakeID) {
        moderationStore.upsertCase(data.serverId, created);
        createOpen = false;
        createForm = { title: '', summary: '', type: 'other', subjectUserId: '' };
        toast.success('Case created');
        await reload();
        goto(`/u/${data.serverId}/moderation/cases/${created.snowflakeID}`);
      }
    } catch (e) {
      createError = e instanceof Error ? e.message : 'Could not create case';
    } finally {
      createPending = false;
    }
  }

  const rows = $derived.by(() => {
    const all = guildState.cases ?? [];
    return all.filter((row: any) => {
      if (statusFilter && String(row.status) !== statusFilter) return false;
      if (search.trim()) {
        const hay = `${row.caseNumber} ${row.summary ?? ''} ${row.type ?? ''}`.toLowerCase();
        if (!hay.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  });

  function caseStatusVariant(status: string | undefined | null) {
    const s = String(status ?? '').toLowerCase();
    if (s === 'new') return 'info' as const;
    if (s === 'open') return 'success' as const;
    return 'muted' as const;
  }

  function applyQuery() {
    const q = new URLSearchParams();
    if (statusFilter) q.set('status', statusFilter);
    if (search.trim()) q.set('q', search.trim());
    goto(`/u/${data.serverId}/moderation/cases${q.toString() ? `?${q}` : ''}`);
  }
</script>

<Page>
  <PageToolbar>
    <Input
      class="h-8 w-64"
      placeholder="Search summary / number"
      bind:value={search}
    />
    <select class={selectClass} bind:value={statusFilter} aria-label="Status">
      <option value="">All statuses</option>
      <option value="new">{toTitleCaseLabel('new')}</option>
      <option value="open">{toTitleCaseLabel('open')}</option>
      <option value="closed">{toTitleCaseLabel('closed')}</option>
    </select>
    <Button variant="outline" size="sm" onclick={applyQuery}>Apply</Button>
    {#snippet actions()}
      <Button variant="outline" size="sm" onclick={() => reload()} disabled={loading}>
        <RefreshCw class="mr-2 h-4 w-4" />
        Refresh
      </Button>
      <Button size="sm" onclick={() => (createOpen = true)}>
        <Plus class="mr-2 h-4 w-4" />
        Create case
      </Button>
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if loading && (guildState.cases ?? []).length === 0}
      <PageState variant="loading" skeleton="table" />
    {:else if loadError && (guildState.cases ?? []).length === 0}
      <PageState variant="error" title="Cases unavailable" message={loadError} onRetry={reload} />
    {:else if rows.length === 0}
      <PageState variant="empty" title="No cases match" />
    {:else}
      <table class="w-full text-sm">
        <thead class="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
          <tr class="text-left text-xs font-medium text-muted-foreground">
            <th class="h-9 px-4">#</th>
            <th class="h-9 px-4">Status</th>
            <th class="h-9 px-4">Type</th>
            <th class="h-9 px-4">Summary</th>
            <th class="h-9 px-4 text-right">Open</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          {#each rows as row (row.snowflakeID)}
            <tr
              class="cursor-pointer {moderationCaseTableRowClass(row.status)}"
              onclick={() => goto(`/u/${data.serverId}/moderation/cases/${row.snowflakeID}`)}
            >
              <td class="px-4 py-2 font-mono text-[0.8125rem] tabular-nums text-muted-foreground">#{row.caseNumber}</td>
              <td class="px-4 py-2">
                <Badge variant={caseStatusVariant(row.status)}>{toTitleCaseLabel(row.status)}</Badge>
              </td>
              <td class="px-4 py-2">{toTitleCaseLabel(row.type)}</td>
              <td class="max-w-md truncate px-4 py-2">{row.summary ?? '—'}</td>
              <td class="px-4 py-2 text-right">
                <Button
                  size="sm"
                  variant="outline"
                  onclick={(event: MouseEvent) => {
                    event.stopPropagation();
                    goto(`/u/${data.serverId}/moderation/cases/${row.snowflakeID}`);
                  }}>View</Button
                >
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </PageBody>
</Page>

<Dialog.Root bind:open={createOpen}>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>Create case</Dialog.Title>
      <Dialog.Description>New moderation case for this server.</Dialog.Description>
    </Dialog.Header>
    <div class="grid gap-3 py-2">
      <div class="space-y-2">
        <Label for="cc-title">Title</Label>
        <Input id="cc-title" bind:value={createForm.title} placeholder="Short title" />
      </div>
      <div class="space-y-2">
        <Label for="cc-summary">Summary</Label>
        <Textarea id="cc-summary" class="min-h-[80px]" bind:value={createForm.summary} placeholder="What should moderators know?" />
      </div>
      <div class="space-y-2">
        <Label for="cc-type">Type</Label>
        <select
          id="cc-type"
          class="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          bind:value={createForm.type}
        >
          <option value="behavior">Behavior</option>
          <option value="spam">Spam</option>
          <option value="harassment">Harassment</option>
          <option value="voice">Voice</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div class="space-y-2">
        <Label for="cc-subject">Subject user ID (optional)</Label>
        <Input id="cc-subject" class="font-mono text-[0.8125rem]" bind:value={createForm.subjectUserId} placeholder="Discord user id" />
      </div>
      {#if createError}
        <p class="text-sm text-danger">{createError}</p>
      {/if}
    </div>
    <Dialog.Footer class="gap-2 sm:gap-0">
      <Button variant="outline" onclick={() => (createOpen = false)}>Cancel</Button>
      <Button disabled={createPending} onclick={() => submitCreateCase()}>{createPending ? 'Creating…' : 'Create'}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
