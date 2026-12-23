<script lang="ts">
  import { page } from '$app/state';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { FileText } from 'lucide-svelte';

  let { data } = $props();
  const articles = data?.articles ?? [];
</script>

<svelte:head>
  <title>Knowledge Base - {page.data.site?.brandName ?? 'Cool Bot'}</title>
</svelte:head>

<div class="container mx-auto p-6 max-w-7xl">
  <div class="mb-8">
    <h1 class="text-3xl font-bold">Knowledge Base</h1>
  </div>

  {#if articles.length === 0}
    <Card>
      <CardContent class="pt-6 text-center py-12">
        <FileText class="h-12 w-12 mx-auto text-muted-foreground mb-4" />
        <p class="text-muted-foreground">No articles yet.</p>
      </CardContent>
    </Card>
  {:else}
    <ul class="space-y-2">
      {#each articles as article (article.id)}
        <li>
          <a
            href="/kb/{article.slug ?? article.id}"
            class="block rounded-lg border border-border bg-card p-4 hover:bg-accent/50 hover:border-primary/30 transition-colors"
          >
            <span class="font-medium">{article.title}</span>
            {#if article.slug}
              <span class="text-muted-foreground text-sm ml-2">/kb/{article.slug}</span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>
