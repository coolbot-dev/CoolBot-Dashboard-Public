<script lang="ts">
  import type { OurFileRouter } from '$lib/server/uploadthing';
  import { createUploader } from '$lib/utils/uploadthing';
  import { UploadDropzone } from '@uploadthing/svelte';
  import { ImagePlus } from 'lucide-svelte';

  interface Props {
    /** UploadThing route slug (e.g. 'kbImage', 'feedbackImage', 'rosterMedia') */
    endpoint: keyof OurFileRouter;
    /** Called with uploaded file URLs (and names for markdown alt when available) */
    onComplete: (files: { ufsUrl: string; name?: string }[]) => void;
    /** Optional error callback */
    onError?: (message: string) => void;
    /** Override label text (default: "Drop images here or click to choose") */
    label?: string;
    /** Optional short hint above the dropzone (e.g. "Add images (drag and drop or click)") */
    hint?: string;
    /** Use smaller padding for a shorter dropzone */
    compact?: boolean;
  }

  let { endpoint, onComplete, onError = () => {}, label = 'Drop images here or click to choose', hint, compact = false }: Props = $props();

  const uploader = createUploader(endpoint, {
    onClientUploadComplete: (res) => {
      if (!res) return;
      const files = Array.isArray(res) ? res : [res];
      const result: { ufsUrl: string; name?: string }[] = [];
      for (const f of files) {
        if (f?.ufsUrl) result.push({ ufsUrl: f.ufsUrl, name: f.name });
      }
      if (result.length) onComplete(result);
    },
    onUploadError: (err) => {
      onError(err?.message ?? 'Upload failed');
    }
  });
</script>

<div class="space-y-1">
  {#if hint}
    <p class="text-sm text-muted-foreground">{hint}</p>
  {/if}
  <UploadDropzone
    uploader={uploader}
    class="mt-0 rounded-lg border border-dashed border-border bg-muted/30 px-6 text-center transition-colors hover:border-primary/40 hover:bg-muted/50 data-[is-drag-active]:border-primary/50 data-[is-drag-active]:bg-primary/5 [&_[data-ut-element=label]]:text-muted-foreground [&_[data-ut-element=label]]:hover:text-foreground [&_[data-ut-element=allowed-content]]:text-muted-foreground [&_button]:min-w-[7.5rem] [&_button]:bg-primary [&_button]:text-primary-foreground [&_button:hover]:bg-primary/90 [&_.mt-2]:mt-0 {compact ? 'py-4' : 'py-8'}"
  >
    <svelte:fragment slot="upload-icon">
      <ImagePlus class="mx-auto h-10 w-10 text-muted-foreground" />
    </svelte:fragment>
    <svelte:fragment slot="label" let:state>
      {state.ready ? label : 'Loading…'}
    </svelte:fragment>
  </UploadDropzone>
</div>
