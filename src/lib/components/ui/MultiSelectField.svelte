<script lang="ts">
  import { Root as Popover, Trigger as PopoverTrigger, Content as PopoverContent } from '$lib/components/ui/popover';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { Input } from '$lib/components/ui/input';
  import { ScrollArea } from '$lib/components/ui/scroll-area';
  import { ChevronDown, Hash, Layers3, Search, Shield, X } from 'lucide-svelte';
  import { cn } from '$lib/utils';

  interface Option {
    object_id: string;
    object_name: string;
    object_color?: string | number | null;
    color?: string | number | null;
    colorRaw?: string | number | null;
  }

  interface Props {
    options: Option[];
    selectedValues: string[];
    disabled?: boolean;
    placeholder?: string;
    searchPlaceholder?: string;
    type: 'channel' | 'role' | 'template';
    emptyValueBehavior?: 'placeholder' | 'empty-array';
    class?: string;
  }

  let {
    options,
    selectedValues = $bindable(),
    disabled = false,
    placeholder = '',
    searchPlaceholder = '',
    type,
    emptyValueBehavior = 'placeholder',
    class: className
  }: Props = $props();

  let isOpen = $state(false);
  let searchTerm = $state('');
  const collapsedBadgeCount = 5;

  const cleanSelectedValues = $derived(
    selectedValues.filter(
      (value) =>
        value &&
        value !== 'DEFAULT_VALUE' &&
        value !== '' &&
        value !== 'unknown' &&
        value !== 'null' &&
        value !== 'undefined'
    )
  );

  const filteredOptions = $derived(
    searchTerm.trim() === ''
      ? options.filter((option) => option.object_id !== 'DEFAULT_VALUE')
      : options.filter(
          (option) =>
            option.object_id !== 'DEFAULT_VALUE' &&
            option.object_name.toLowerCase().includes(searchTerm.toLowerCase())
        )
  );

  function normalizeColor(value: string | number | null | undefined) {
    if (value == null || value === '' || value === 0 || value === '0') return null;
    if (typeof value === 'number') return `#${value.toString(16).padStart(6, '0')}`;
    const raw = String(value).trim();
    if (!raw) return null;
    if (raw.startsWith('#')) return raw;
    if (/^\d+$/.test(raw)) return `#${Number(raw).toString(16).padStart(6, '0')}`;
    return raw;
  }

  function getOption(id: string) {
    return options.find((option) => option.object_id === id) ?? null;
  }

  function addValue(id: string) {
    if (disabled) return;
    selectedValues = [...cleanSelectedValues, id];
  }

  function removeValue(id: string) {
    if (disabled) return;
    const nextValues = cleanSelectedValues.filter((value) => value !== id);
    selectedValues = nextValues.length === 0 && emptyValueBehavior !== 'empty-array' ? ['DEFAULT_VALUE'] : nextValues;
  }

  function clearAll() {
    if (disabled) return;
    selectedValues = emptyValueBehavior === 'empty-array' ? [] : ['DEFAULT_VALUE'];
  }

  function toggleValue(id: string) {
    if (cleanSelectedValues.includes(id)) {
      removeValue(id);
      return;
    }
    addValue(id);
  }
</script>

<div class={cn('w-full max-w-full min-w-0', className)}>
  <Popover bind:open={isOpen}>
    <PopoverTrigger
      type="button"
      disabled={disabled}
      class={cn(
        'flex w-full min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        cleanSelectedValues.length > 0 ? 'h-auto min-h-10' : 'h-10',
        className
      )}
    >
      {#snippet children()}
        <div class="min-w-0 flex-1">
          {#if cleanSelectedValues.length > 0}
            <div class="flex min-w-0 flex-wrap items-center gap-1.5">
              {#each cleanSelectedValues.slice(0, collapsedBadgeCount) as valueId}
                {@const option = getOption(valueId)}
                {#if option}
                  {@const color = normalizeColor(option.object_color ?? option.colorRaw ?? option.color)}
                  <Badge variant="secondary" class="inline-flex max-w-full items-center gap-1 pr-1">
                    {#if type === 'role'}
                      <span class="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border bg-muted">
                        {#if color}
                          <span class="h-2 w-2 rounded-full border border-black/10" style={`background-color: ${color};`}></span>
                        {:else}
                          <Shield class="h-2.5 w-2.5 text-muted-foreground" />
                        {/if}
                      </span>
                    {:else if type === 'channel'}
                      <span class="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border bg-muted">
                        <Hash class="h-2.5 w-2.5 text-muted-foreground" />
                      </span>
                    {:else}
                      <span class="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border bg-muted">
                        <Layers3 class="h-2.5 w-2.5 text-muted-foreground" />
                      </span>
                    {/if}
                    <span class="truncate">{option.object_name}</span>
                    <button
                      type="button"
                      onclick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        removeValue(valueId);
                      }}
                      disabled={disabled}
                      class="ml-1 shrink-0 rounded-full p-0.5 transition-colors hover:bg-destructive/20"
                    >
                      <X class="h-3 w-3" />
                    </button>
                  </Badge>
                {/if}
              {/each}
              {#if cleanSelectedValues.length > collapsedBadgeCount}
                <Badge variant="outline" class="shrink-0">+{cleanSelectedValues.length - collapsedBadgeCount} more</Badge>
              {/if}
            </div>
          {:else}
            <span class="block truncate text-left text-muted-foreground">{placeholder || `Select ${type}s...`}</span>
          {/if}
        </div>
        <ChevronDown class="ml-auto h-4 w-4 shrink-0 opacity-50" />
      {/snippet}
    </PopoverTrigger>

    <PopoverContent class="w-[var(--bits-popover-anchor-width)] p-0" align="start" sideOffset={4}>
      <div class="p-2">
        <div class="relative mb-2">
          <Search class="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            placeholder={searchPlaceholder || `Search ${type}s...`}
            bind:value={searchTerm}
            class="h-9 pl-8"
          />
        </div>

        {#if cleanSelectedValues.length > 0}
          <Button variant="ghost" size="sm" class="mb-2 h-8 w-full" onclick={clearAll}>
            <X class="mr-2 h-4 w-4" />
            Clear all
          </Button>
        {/if}

        <ScrollArea class="h-[220px] rounded-md border">
          <div class="space-y-1 p-1">
            {#if filteredOptions.length === 0}
              <div class="py-4 text-center text-sm text-muted-foreground">
                {searchTerm ? 'No matches' : 'No more options'}
              </div>
            {:else}
              {#each filteredOptions as option (option.object_id)}
                {@const color = normalizeColor(option.object_color ?? option.colorRaw ?? option.color)}
                {@const isSelected = cleanSelectedValues.includes(option.object_id)}
                <button
                  type="button"
                  class="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
                  onclick={() => toggleValue(option.object_id)}
                >
                  <Checkbox checked={isSelected} disabled />
                  {#if type === 'role'}
                    <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-muted">
                      {#if color}
                        <span class="h-3 w-3 rounded-full border border-black/10" style={`background-color: ${color};`}></span>
                      {:else}
                        <Shield class="h-4 w-4 text-muted-foreground" />
                      {/if}
                    </span>
                  {:else if type === 'channel'}
                    <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-muted">
                      <Hash class="h-4 w-4 text-muted-foreground" />
                    </span>
                  {:else}
                    <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-muted">
                      <Layers3 class="h-4 w-4 text-muted-foreground" />
                    </span>
                  {/if}
                  <span class="min-w-0 flex-1 truncate">{option.object_name}</span>
                </button>
              {/each}
            {/if}
          </div>
        </ScrollArea>
      </div>
    </PopoverContent>
  </Popover>
</div>
