<script lang="ts">
  import { Root as Popover, Trigger as PopoverTrigger, Content as PopoverContent } from '$lib/components/ui/popover';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { ScrollArea } from '$lib/components/ui/scroll-area';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Check, ChevronDown, FolderTree, Hash, Loader2, Search, Shield, X } from 'lucide-svelte';
  import { cn } from '$lib/utils';

  export type DiscordEntityPickerKind = 'member' | 'role' | 'channel' | 'category';

  export type DiscordEntityOption = {
    id: string;
    label: string;
    subtitle?: string;
    avatarUrl?: string | null;
    color?: string | number | null;
    kind?: DiscordEntityPickerKind;
  };

  interface Props {
    id?: string;
    options: DiscordEntityOption[];
    value?: string;
    disabled?: boolean;
    placeholder?: string;
    emptyLabel?: string;
    searchPlaceholder?: string;
    clearable?: boolean;
    loading?: boolean;
    kind?: DiscordEntityPickerKind;
    class?: string;
    onchange?: (value: string) => void;
    onsearch?: (query: string) => void;
  }

  let {
    options,
    id,
    value = $bindable(''),
    disabled = false,
    placeholder = 'Select an option',
    emptyLabel = 'No options available',
    searchPlaceholder = 'Search...',
    clearable = true,
    loading = false,
    kind = 'channel',
    class: className,
    onchange,
    onsearch
  }: Props = $props();

  let isOpen = $state(false);
  let searchTerm = $state('');

  const normalizedOptions = $derived(
    options.filter((option) => option.id && option.label)
  );

  const filteredOptions = $derived.by(() => {
    const normalizedQuery = searchTerm.trim().toLowerCase();
    if (!normalizedQuery) return normalizedOptions;

    return normalizedOptions.filter((option) => {
      const haystack = [option.label, option.subtitle ?? ''].join(' ').toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  });

  const selectedOption = $derived(
    normalizedOptions.find((option) => option.id === value) ?? null
  );

  function selectOption(nextValue: string) {
    value = nextValue;
    onchange?.(nextValue);
    searchTerm = '';
    isOpen = false;
  }

  function clearValue() {
    value = '';
    onchange?.('');
  }

  function handleSearchInput(nextValue: string) {
    searchTerm = nextValue;
    onsearch?.(nextValue);
  }

  function normalizeColor(value: string | number | null | undefined) {
    if (value == null || value === '' || value === 0 || value === '0') return null;
    if (typeof value === 'number') return `#${value.toString(16).padStart(6, '0')}`;
    const raw = String(value).trim();
    if (!raw) return null;
    if (raw.startsWith('#')) return raw;
    if (/^\d+$/.test(raw)) return `#${Number(raw).toString(16).padStart(6, '0')}`;
    return raw;
  }

  function optionKind(option: DiscordEntityOption) {
    return option.kind ?? kind;
  }

  function initials(label: string) {
    const trimmed = label.trim();
    if (!trimmed) return '?';
    return trimmed.slice(0, 2).toUpperCase();
  }
</script>

{#snippet EntityVisual(option: DiscordEntityOption)}
  {@const resolvedKind = optionKind(option)}
  {@const color = normalizeColor(option.color)}
  {#if resolvedKind === 'member'}
    <Avatar class="h-7 w-7 shrink-0">
      <AvatarImage src={option.avatarUrl ?? undefined} alt={option.label} />
      <AvatarFallback>{initials(option.label)}</AvatarFallback>
    </Avatar>
  {:else if resolvedKind === 'role'}
    <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-muted">
      {#if color}
        <span class="h-3 w-3 rounded-full border border-black/10" style={`background-color: ${color};`}></span>
      {:else}
        <Shield class="h-4 w-4 text-muted-foreground" />
      {/if}
    </span>
  {:else if resolvedKind === 'category'}
    <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-muted">
      <FolderTree class="h-4 w-4 text-muted-foreground" />
    </span>
  {:else}
    <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-muted">
      <Hash class="h-4 w-4 text-muted-foreground" />
    </span>
  {/if}
{/snippet}

<div class={cn('w-full min-w-0 max-w-full', className)}>
  <Popover bind:open={isOpen}>
    <PopoverTrigger
      id={id}
      type="button"
      disabled={disabled}
      class={cn(
        'flex h-10 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
    >
      {#snippet children()}
        <div class="flex min-w-0 flex-1 items-center gap-2 overflow-hidden text-left">
          {#if selectedOption}
            {@render EntityVisual(selectedOption)}
          {/if}
          <div class="min-w-0 flex-1 overflow-hidden">
            <span class={cn('block truncate', selectedOption ? 'text-foreground' : 'text-muted-foreground')}>
              {selectedOption?.label || placeholder}
            </span>
          </div>
        </div>
        <div class="ml-auto flex shrink-0 items-center gap-1">
          {#if clearable && value}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              class="h-6 w-6"
              onclick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                clearValue();
              }}
            >
              <X class="h-3.5 w-3.5" />
            </Button>
          {/if}
          <ChevronDown class="h-4 w-4 shrink-0 opacity-50" />
        </div>
      {/snippet}
    </PopoverTrigger>
    <PopoverContent class="w-[var(--bits-popover-anchor-width)] p-0" align="start">
      <div class="p-2">
        <div class="relative mb-2">
          <Search class="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            value={searchTerm}
            placeholder={searchPlaceholder}
            class="h-9 pl-8 pr-8"
            oninput={(event) => handleSearchInput(event.currentTarget.value)}
          />
          {#if loading}
            <Loader2 class="absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
          {/if}
        </div>

        <ScrollArea class="h-[240px]">
          <div class="space-y-1 p-1">
            {#if filteredOptions.length === 0}
              <div class="px-2 py-6 text-center text-sm text-muted-foreground">
                {emptyLabel}
              </div>
            {:else}
              {#each filteredOptions as option (option.id)}
                <button
                  type="button"
                  class="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
                  onclick={() => selectOption(option.id)}
                >
                  <Check class={cn('h-4 w-4 shrink-0', value === option.id ? 'opacity-100' : 'opacity-0')} />
                  {@render EntityVisual(option)}
                  <div class="min-w-0 flex-1">
                    <div class="truncate font-medium">{option.label}</div>
                    {#if option.subtitle}
                      <div class="truncate text-xs text-muted-foreground">{option.subtitle}</div>
                    {/if}
                  </div>
                </button>
              {/each}
            {/if}
          </div>
        </ScrollArea>
      </div>
    </PopoverContent>
  </Popover>
</div>
