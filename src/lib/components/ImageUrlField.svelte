<script lang="ts">
  import type { OurFileRouter } from '$lib/server/uploadthing';
  import ImageUploadZone from '$lib/components/ImageUploadZone.svelte';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Button } from '$lib/components/ui/button';

  interface Props {
    label: string;
    value: string;
    endpoint?: keyof OurFileRouter;
    hint?: string;
    id?: string;
    /** Use a shorter dropzone */
    compact?: boolean;
    onchange?: () => void;
    onvaluechange?: (value: string) => void;
  }

  let {
    label,
    value = $bindable(''),
    endpoint = 'embedImage',
    hint,
    id: propId,
    compact = false,
    onchange,
    onvaluechange
  }: Props = $props();

  const fieldId = $derived(propId ?? `image-url-${label.replace(/\s+/g, '-').toLowerCase()}`);

  function setValue(nextValue: string) {
    value = nextValue;
    onvaluechange?.(nextValue);
    onchange?.();
  }
</script>

<div class="space-y-2">
  <Label for={fieldId}>{label}</Label>
  {#if hint}
    <p class="text-sm text-muted-foreground">{hint}</p>
  {/if}
  {#if value}
    <div class="flex flex-wrap items-start gap-3">
      <img src={value} alt="" class="max-h-20 rounded-lg border object-contain" role="presentation" />
      <Button type="button" variant="outline" size="sm" onclick={() => setValue('')}>
        Remove
      </Button>
    </div>
  {/if}
  <ImageUploadZone
    {endpoint}
    {compact}
    label="Drop image here or click to choose"
    onComplete={(files) => {
      const uploadedUrl = files[0]?.ufsUrl ?? '';
      if (uploadedUrl) setValue(uploadedUrl);
    }}
  />
  <div class="grid gap-1">
    <Label for={fieldId} class="text-xs text-muted-foreground">Or paste image URL</Label>
    <Input
      id={fieldId}
      type="url"
      value={value}
      oninput={(event) => setValue((event.currentTarget as HTMLInputElement).value)}
      placeholder="https://..."
      class="max-w-md"
    />
  </div>
</div>
