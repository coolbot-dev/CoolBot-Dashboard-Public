<script lang="ts">
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Button } from '$lib/components/ui/button';
  import { Trash2 } from 'lucide-svelte';
  import JsonPathHelper from './JsonPathHelper.svelte';

  interface JsonPathOutput {
    id: string;
    name: string;
    jsonPath: string;
    dataType: 'string' | 'number' | 'boolean' | 'object' | 'array';
    description?: string;
  }

  interface JsonPathPreview {
    outputId: string;
    jsonPath: string;
    previewValue: any;
    isValid: boolean;
    error?: string;
  }

  interface Props {
    output: JsonPathOutput;
    preview?: JsonPathPreview;
    onUpdate: (updates: Partial<JsonPathOutput>) => void;
    onPreview: (jsonPath: string) => void;
    onRemove: () => void;
    jsonInput: string;
  }

  let { output, preview, onUpdate, onPreview, onRemove, jsonInput }: Props = $props();

  let showHelper = $state(false);

  function handleJsonPathChange(event: Event) {
    const target = event.target as HTMLInputElement;
    const jsonPath = target.value;
    onUpdate({ jsonPath });
    onPreview(jsonPath);
  }

  function selectPattern(pattern: string) {
    onUpdate({ jsonPath: pattern });
    onPreview(pattern);
    showHelper = false;
  }

  function formatPreviewValue(value: any): string {
    if (value === null || value === undefined) {
      return 'null';
    }
    if (typeof value === 'string') {
      return `"${value}"`;
    }
    if (typeof value === 'object') {
      return JSON.stringify(value, null, 2);
    }
    return String(value);
  }
</script>

<div class="jsonpath-output-config space-y-3">
  <div class="flex gap-2 items-end">
    <div class="flex-1 space-y-1.5">
      <Label for="output-name">Output Name</Label>
      <Input
        id="output-name"
        type="text"
        value={output.name}
        oninput={(e) => onUpdate({ name: (e.target as HTMLInputElement).value })}
        placeholder="Output name"
        class="w-full"
      />
    </div>
    <div class="w-32 space-y-1.5">
      <Label for="output-type">Type</Label>
      <select
        id="output-type"
        class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        value={output.dataType}
        onchange={(e) => onUpdate({ dataType: (e.target as HTMLSelectElement).value as 'string' | 'number' | 'boolean' | 'object' | 'array' })}
      >
        <option value="string">String</option>
        <option value="number">Number</option>
        <option value="boolean">Boolean</option>
        <option value="object">Object</option>
        <option value="array">Array</option>
      </select>
    </div>
  </div>

  <div class="space-y-1.5">
    <div class="flex items-center justify-between">
      <Label for="jsonpath-input">JSONPath Expression</Label>
      <button 
        type="button" 
        class="text-xs text-muted-foreground hover:text-foreground transition-colors"
        onclick={() => showHelper = !showHelper}
      >
        {showHelper ? 'Hide Helper' : 'Show Helper'}
      </button>
    </div>
    
    <Input
      id="jsonpath-input"
      type="text"
      value={output.jsonPath}
      oninput={handleJsonPathChange}
      placeholder="e.g., $.user.name, $[0].id"
      class="w-full font-mono"
    />

    {#if showHelper}
      <JsonPathHelper 
        onSelectPattern={selectPattern}
        currentPath={output.jsonPath}
      />
    {/if}
  </div>

  {#if preview}
    <div class="preview-section">
      <div class={`preview-result ${preview.isValid ? 'valid' : 'invalid'}`}>
        <strong>Preview:</strong>
        {#if preview.isValid}
          <code class="preview-value">{formatPreviewValue(preview.previewValue)}</code>
        {:else}
          <span class="error">{preview.error}</span>
        {/if}
      </div>
    </div>
  {/if}

  <div class="pt-2">
    <Button 
      variant="destructive"
      size="sm"
      onclick={onRemove}
      class="w-full"
    >
      <Trash2 class="h-4 w-4 mr-2" />
      Delete Output
    </Button>
  </div>
</div>

<style>
  .jsonpath-output-config {
    border: 1px solid hsl(var(--border));
    border-radius: 8px;
    padding: 12px;
    background: hsl(var(--muted) / 0.3);
  }

  .preview-section {
    margin-top: 8px;
  }

  .preview-result {
    padding: 8px;
    border-radius: 4px;
    font-size: 0.9rem;
  }

  .preview-result.valid {
    background: hsl(var(--muted) / 0.5);
    border: 1px solid hsl(var(--primary) / 0.3);
    color: hsl(var(--primary));
  }

  .preview-result.invalid {
    background: hsl(var(--destructive) / 0.1);
    border: 1px solid hsl(var(--destructive) / 0.3);
    color: hsl(var(--destructive));
  }

  .preview-value {
    display: block;
    margin-top: 4px;
    background: hsl(var(--muted));
    padding: 4px 8px;
    border-radius: 4px;
    font-family: var(--font-mono);
    font-size: 0.8rem;
    word-break: break-all;
    max-height: 100px;
    overflow-y: auto;
  }

  .error {
    color: hsl(var(--destructive));
    font-weight: 500;
  }
</style>
