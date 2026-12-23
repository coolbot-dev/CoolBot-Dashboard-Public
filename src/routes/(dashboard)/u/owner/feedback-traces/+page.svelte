<script lang="ts">
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import FeedbackTraceViewer from '$lib/components/trace/FeedbackTraceViewer.svelte';
  import { parseTraceZipFile, type ParsedFeedbackTrace } from '$lib/trace/parseTraceZip';
  import { Archive, Loader2, Upload } from 'lucide-svelte';
  import { DashboardPageContent } from '$lib/components/dashboard';

  let parsed = $state<ParsedFeedbackTrace | null>(null);
  let isParsing = $state(false);
  let error = $state<string | null>(null);
  let dragOver = $state(false);
  let fileInput: HTMLInputElement | undefined = $state();

  async function handleFiles(fileList: FileList | File[] | null) {
    if (!fileList?.length) return;
    const file = fileList[0];
    if (!file.name.toLowerCase().endsWith('.zip')) {
      error = 'Please upload a feedback trace .zip file.';
      return;
    }
    isParsing = true;
    error = null;
    parsed = null;
    try {
      parsed = await parseTraceZipFile(file);
    } catch (e: unknown) {
      error = e instanceof Error ? e.message : 'Failed to parse zip file';
    } finally {
      isParsing = false;
    }
  }

  function onFileInputChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    void handleFiles(input.files);
    input.value = '';
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragOver = false;
    void handleFiles(e.dataTransfer?.files ?? null);
  }

  function onDragOver(e: DragEvent) {
    e.preventDefault();
    dragOver = true;
  }

  function onDragLeave() {
    dragOver = false;
  }

  function clear() {
    parsed = null;
    error = null;
  }
</script>

<svelte:head>
  <title>Feedback traces - Owner</title>
</svelte:head>

<DashboardPageContent>
  <Card>
    <CardHeader>
      <CardTitle class="text-xl">Feedback trace analyzer</CardTitle>
      <CardDescription>
        Upload a <code class="text-xs bg-muted px-1 rounded">feedback-*-trace.zip</code> from Discord to
        inspect client activity, console output, and server logs from the last 5 minutes.
      </CardDescription>
    </CardHeader>
  </Card>

  {#if !parsed}
    <Card
      class="border-dashed transition-colors {dragOver ? 'border-primary bg-primary/5' : ''}"
      ondrop={onDrop}
      ondragover={onDragOver}
      ondragleave={onDragLeave}
      role="region"
      aria-label="Upload feedback trace zip"
    >
      <CardHeader>
        <CardTitle class="flex items-center gap-2 text-base">
          <Upload class="h-5 w-5" />
          Upload trace archive
        </CardTitle>
        <CardDescription>Drag and drop or choose a .zip file (max ~8MB typical from Discord).</CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col items-center gap-4 py-8">
        <input
          bind:this={fileInput}
          type="file"
          accept=".zip,application/zip"
          class="hidden"
          onchange={onFileInputChange}
        />
        <Archive class="h-12 w-12 text-muted-foreground" />
        <Button disabled={isParsing} onclick={() => fileInput?.click()}>
          {#if isParsing}
            <Loader2 class="h-4 w-4 mr-2 animate-spin" />
            Parsing…
          {:else}
            Choose zip file
          {/if}
        </Button>
        {#if error}
          <p class="text-sm text-destructive">{error}</p>
        {/if}
      </CardContent>
    </Card>
  {:else}
    <FeedbackTraceViewer trace={parsed} onClear={clear} />
  {/if}
</DashboardPageContent>
