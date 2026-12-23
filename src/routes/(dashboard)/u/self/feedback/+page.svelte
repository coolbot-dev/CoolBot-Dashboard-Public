<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { DashboardPageContent } from '$lib/components/dashboard';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Textarea } from '$lib/components/ui/textarea';
  import { Label } from '$lib/components/ui/label';
  import { MessageSquare, Loader2, Send, X } from 'lucide-svelte';
  import ImageUploadZone from '$lib/components/ImageUploadZone.svelte';
  import { exportSnapshot } from '$lib/trace';

  type FeedbackType = 'feature' | 'bug';

  let type = $state<FeedbackType>('bug');
  let title = $state('');
  let description = $state('');

  onMount(() => {
    const t = $page.url.searchParams.get('title');
    if (t != null && t.trim()) title = t;
    const d = $page.url.searchParams.get('description');
    if (d != null && d.trim()) description = d;
  });
  let imageUrls = $state<string[]>([]);
  let isSubmitting = $state(false);
  let error = $state<string | null>(null);
  let success = $state(false);

  function onFeedbackImagesUploaded(files: { ufsUrl: string }[]) {
    imageUrls = [...imageUrls, ...files.map((f) => f.ufsUrl)];
  }

  function removeImage(url: string) {
    imageUrls = imageUrls.filter((u) => u !== url);
  }

  async function submit() {
    if (!title.trim() || !description.trim()) {
      error = 'Title and description are required.';
      return;
    }
    isSubmitting = true;
    error = null;
    success = false;
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          title: title.trim(),
          description: description.trim(),
          imageUrls,
          clientTrace: exportSnapshot()
        })
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result?.error?.message || result?.error || 'Failed to submit');
      }
      success = true;
      type = 'bug';
      title = '';
      description = '';
      imageUrls = [];
    } catch (e: any) {
      error = e?.message || 'Failed to submit feedback';
    } finally {
      isSubmitting = false;
    }
  }
</script>

<svelte:head>
  <title>Feedback - Dashboard</title>
</svelte:head>

<DashboardPageContent>
  <Card>
    <CardHeader class="flex flex-row items-center justify-between gap-4 space-y-0 pb-6">
      <div class="space-y-1">
        <CardTitle class="text-xl">Feedback</CardTitle>
        <CardDescription>Submit bug reports and feature requests.</CardDescription>
      </div>
    </CardHeader>
  </Card>

  {#if success}
    <Card class="border-green-500/50 bg-green-500/5">
      <CardContent class="pt-6">
        <p class="text-green-600 dark:text-green-400">Thanks! Your feedback has been submitted.</p>
      </CardContent>
    </Card>
  {:else}
    <Card>
      <CardHeader>
        <CardTitle>Submit feedback</CardTitle>
        <CardDescription>Choose type, add a title and description. You can attach images (optional).</CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        {#if error}
          <p class="text-sm text-destructive">{error}</p>
        {/if}

        <div class="space-y-2">
          <Label>Type</Label>
          <div class="flex gap-4">
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="type" value="bug" bind:group={type} />
              <span>Bug report</span>
            </label>
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="type" value="feature" bind:group={type} />
              <span>Feature request</span>
            </label>
          </div>
        </div>

        <div class="space-y-2">
          <Label for="title">Title</Label>
          <Input id="title" bind:value={title} placeholder="Short summary" maxlength={200} />
        </div>

        <div class="space-y-2">
          <Label for="description">Description</Label>
          <Textarea
            id="description"
            bind:value={description}
            placeholder="Describe the bug or feature in detail..."
            rows={5}
            class="resize-y"
          />
        </div>

        <div class="space-y-2">
          <Label>Images (optional)</Label>
          <ImageUploadZone endpoint="feedbackImage" onComplete={onFeedbackImagesUploaded} onError={(msg: string) => (error = msg)} />
          <div class="flex flex-wrap gap-2 items-start pt-2">
            {#each imageUrls as url (url)}
              <div class="relative inline-block">
                <img src={url} alt="Upload" class="h-20 w-20 object-cover rounded border" />
                <button
                  type="button"
                  class="absolute -top-1 -right-1 rounded-full bg-destructive text-destructive-foreground p-0.5 hover:opacity-90"
                  onclick={() => removeImage(url)}
                  aria-label="Remove image"
                >
                  <X class="h-3 w-3" />
                </button>
              </div>
            {/each}
          </div>
        </div>

        <Button onclick={submit} disabled={isSubmitting} class="w-full sm:w-auto">
          {#if isSubmitting}
            <Loader2 class="h-4 w-4 mr-2 animate-spin" />
          {:else}
            <Send class="h-4 w-4 mr-2" />
          {/if}
          Submit feedback
        </Button>
      </CardContent>
    </Card>
  {/if}
</DashboardPageContent>
