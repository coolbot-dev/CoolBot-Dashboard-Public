<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { BookOpen, Plus, Loader2, Edit, Trash2, FileText } from 'lucide-svelte';
  import { DashboardPageActions, DashboardPageContent, DashboardStateCard } from '$lib/components/dashboard';

  interface KbArticle {
    id: string;
    slug: string;
    title: string;
    order?: number;
  }

  let list = $state<KbArticle[]>([]);
  let isLoading = $state(true);
  let error = $state<string | null>(null);

  async function loadList() {
    isLoading = true;
    error = null;
    try {
      const response = await fetch('/api/kb');
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.error?.message || data?.error || 'Failed to load');
      }
      const data = await response.json();
      list = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
    } catch (e: any) {
      error = e?.message || 'Failed to load KB';
      list = [];
    } finally {
      isLoading = false;
    }
  }

  async function deleteArticle(slugOrId: string) {
    if (!confirm('Delete this article?')) return;
    try {
      const response = await fetch(`/api/kb/${encodeURIComponent(slugOrId)}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Delete failed');
      await loadList();
    } catch (e: any) {
      error = e?.message || 'Delete failed';
    }
  }

  onMount(() => {
    loadList();
  });
</script>

<svelte:head>
  <title>Knowledge Base - Owner</title>
</svelte:head>

<DashboardPageContent>
  <Card>
    <CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
      <div class="space-y-1">
        <CardTitle class="text-xl">Knowledge Base</CardTitle>
        <CardDescription>Manage global KB articles shown to users.</CardDescription>
      </div>
      <DashboardPageActions>
        <Button onclick={() => goto('/u/owner/kb/new/edit')}>
          <Plus class="h-4 w-4 mr-2" />
          New article
        </Button>
      </DashboardPageActions>
    </CardHeader>
  </Card>

  {#if error}
    <DashboardStateCard variant="error" message={error} onRetry={loadList} />
  {:else if isLoading}
    <DashboardStateCard variant="loading" loadingLabel="Loading articles…" />
  {:else if list.length === 0}
    <DashboardStateCard variant="empty" title="No articles" message="Create one to get started.">
      <Button onclick={() => goto('/u/owner/kb/new/edit')}>
        <Plus class="h-4 w-4 mr-2" />
        New article
      </Button>
    </DashboardStateCard>
  {:else}
    <div class="space-y-2">
      {#each list as article (article.id)}
        <Card>
          <CardContent class="py-4 flex items-center justify-between gap-4">
            <div class="min-w-0">
              <p class="font-medium truncate">{article.title}</p>
              <p class="text-sm text-muted-foreground">/kb/{article.slug}</p>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0">
              <Button variant="ghost" size="sm" onclick={() => goto(`/u/owner/kb/${encodeURIComponent(article.slug ?? article.id)}/edit`)}>
                <Edit class="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                class="text-destructive hover:text-destructive"
                onclick={() => deleteArticle(article.slug ?? article.id)}
              >
                <Trash2 class="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      {/each}
    </div>
  {/if}
</DashboardPageContent>
