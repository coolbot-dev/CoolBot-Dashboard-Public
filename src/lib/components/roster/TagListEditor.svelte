<script lang="ts">
  import { Badge } from '$lib/components/ui/badge';
  import { Input } from '$lib/components/ui/input';
  import { Button } from '$lib/components/ui/button';
  import { normalizeTag } from '$lib/utils/tags';
  import X from '@lucide/svelte/icons/x';
  import Plus from '@lucide/svelte/icons/plus';

  interface Props {
    tags?: string[];
    disabled?: boolean;
    placeholder?: string;
    maxTags?: number;
    maxLength?: number;
    id?: string;
  }

  let {
    tags = $bindable([]),
    disabled = false,
    placeholder = 'e.g. PVP, COMBAT, MINING-OP',
    maxTags = 10,
    maxLength = 20,
    id = 'tag-list-editor'
  }: Props = $props();

  let inputValue = $state('');

  function addTag(raw: string) {
    const normalized = normalizeTag(raw);
    if (normalized == null) return;
    if (normalized.length > maxLength) return;
    if (tags.length >= maxTags) return;
    if (tags.includes(normalized)) return;
    tags = [...tags, normalized];
  }

  function removeTag(index: number) {
    tags = tags.filter((_, i) => i !== index);
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const v = e.key === ',' ? inputValue : inputValue;
      if (v.trim()) {
        addTag(v);
        inputValue = '';
      }
    }
  }

  function onAddClick() {
    if (inputValue.trim()) {
      addTag(inputValue);
      inputValue = '';
    }
  }

  const canAdd = $derived(
    tags.length < maxTags &&
      inputValue.trim() !== '' &&
      normalizeTag(inputValue) != null &&
      (normalizeTag(inputValue)?.length ?? 0) <= maxLength
  );
</script>

<div class="space-y-2" id={id}>
  <div class="flex flex-wrap gap-2 items-center min-h-10 rounded-md border border-input bg-background px-3 py-2">
    {#each tags as tag, i}
      <Badge variant="secondary" class="gap-1 pr-1 font-normal">
        <span>{tag}</span>
        <button
          type="button"
          class="rounded-full p-0.5 hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring disabled:pointer-events-none"
          aria-label="Remove tag {tag}"
          onclick={() => removeTag(i)}
          {disabled}
        >
          <X class="h-3 w-3" />
        </button>
      </Badge>
    {/each}
    {#if tags.length < maxTags}
      <div class="flex flex-1 min-w-[120px] gap-1 items-center">
        <input
          type="text"
          class="flex-1 min-w-0 border-0 bg-transparent px-0 py-0.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50"
          placeholder={placeholder}
          bind:value={inputValue}
          onkeydown={onKeydown}
          {disabled}
          maxlength={maxLength + 5}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          class="h-7 w-7 shrink-0"
          aria-label="Add tag"
          onclick={onAddClick}
          disabled={!canAdd || disabled}
        >
          <Plus class="h-4 w-4" />
        </Button>
      </div>
    {/if}
  </div>
</div>
