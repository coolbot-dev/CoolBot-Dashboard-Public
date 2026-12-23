<script lang="ts">
  import { Root as Popover, Trigger as PopoverTrigger, Content as PopoverContent } from '$lib/components/ui/popover';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Checkbox } from '$lib/components/ui/checkbox';
  import { Input } from '$lib/components/ui/input';
  import { ScrollArea } from '$lib/components/ui/scroll-area';
  import { Search, X, ChevronDown } from 'lucide-svelte';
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
    selectedValues?: string[];
    disabled?: boolean;
    placeholder?: string;
    /** Label for "No X available" / "No X found" (e.g. "roles" or "articles") */
    itemLabel?: string;
    /** Placeholder for search input (e.g. "Search roles..." or "Search articles...") */
    searchPlaceholder?: string;
    /** When true, do not show selected items as badges (e.g. when showing them in a separate list with remove buttons) */
    hideSelectedBadges?: boolean;
    selectedTrayMaxHeight?: string;
    selectedTrayCollapsedCount?: number;
    /** Max number of selections allowed; when at max, unselected options are disabled and trigger shows "X / max selected" */
    max?: number;
    class?: string;
  }

  let {
    options,
    selectedValues = $bindable([]),
    disabled = false,
    placeholder = 'Select roles...',
    itemLabel = 'roles',
    searchPlaceholder = 'Search roles...',
    hideSelectedBadges = false,
    selectedTrayMaxHeight = '4.5rem',
    selectedTrayCollapsedCount = 6,
    max,
    class: className
  }: Props = $props();

  let isOpen = $state(false);
  let searchTerm = $state('');
  let checkboxStates = $state<Record<string, boolean>>({});

  // Clean selected values (remove placeholder values)
  const cleanSelectedValues = $derived(
    selectedValues.filter(
      (v) => v && v !== 'DEFAULT_VALUE' && v !== '' && v !== 'unknown' && v !== 'null' && v !== 'undefined'
    )
  );

  // Sync checkbox states with selected values
  $effect(() => {
    const newStates: Record<string, boolean> = {};
    options.forEach((opt) => {
      newStates[opt.object_id] = cleanSelectedValues.includes(opt.object_id);
    });
    checkboxStates = newStates;
  });

  // Filter options based on search
  const filteredOptions = $derived(
    options.filter((opt) =>
      opt.object_name.toLowerCase().includes(searchTerm.toLowerCase())
    )
  );

  function toggleRole(roleId: string) {
    if (disabled) return;

    const currentValues = cleanSelectedValues;
    if (currentValues.includes(roleId)) {
      selectedValues = currentValues.filter((id) => id !== roleId);
      checkboxStates[roleId] = false;
    } else {
      if (max != null && currentValues.length >= max) return;
      selectedValues = [...currentValues, roleId];
      checkboxStates[roleId] = true;
    }
    checkboxStates = { ...checkboxStates };
    selectedValues = [...selectedValues];
  }

  function removeRole(roleId: string) {
    if (disabled) return;
    selectedValues = cleanSelectedValues.filter((id) => id !== roleId);
  }

  function clearAll() {
    if (disabled) return;
    selectedValues = [];
  }

  function getRoleName(roleId: string) {
    return options.find((opt) => opt.object_id === roleId)?.object_name || roleId;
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

  function getRoleColor(roleId: string) {
    const option = options.find((opt) => opt.object_id === roleId);
    return normalizeColor(option?.object_color ?? option?.colorRaw ?? option?.color);
  }
</script>

<div class={cn('w-full', className)}>
  <!-- Selected Roles as Badges (optional) -->
  {#if !hideSelectedBadges && cleanSelectedValues.length > 0}
    <div class="mb-2 rounded-md border bg-muted/20 p-2">
      <div class="flex max-h-[--selected-tray-max-height] flex-wrap gap-2 overflow-y-auto [--selected-tray-max-height:4.5rem]" style={`--selected-tray-max-height:${selectedTrayMaxHeight};`}>
      {#each cleanSelectedValues.slice(0, selectedTrayCollapsedCount) as roleId}
        <Badge variant="secondary" class="gap-1 pr-1">
          {#if getRoleColor(roleId)}
            <span class="h-2.5 w-2.5 rounded-full border border-black/10 shrink-0" style={`background-color: ${getRoleColor(roleId)};`}></span>
          {/if}
          {getRoleName(roleId)}
          <button
            type="button"
            onclick={() => removeRole(roleId)}
            disabled={disabled}
            class="ml-1 rounded-full hover:bg-destructive/20 p-0.5 transition-colors"
          >
            <X class="h-3 w-3" />
          </button>
        </Badge>
      {/each}
      {#if cleanSelectedValues.length > selectedTrayCollapsedCount}
        <Badge variant="outline">+{cleanSelectedValues.length - selectedTrayCollapsedCount} more</Badge>
      {/if}
      </div>
    </div>
  {/if}

  <!-- Popover Trigger: use default button with children so popover open/close works -->
  <Popover bind:open={isOpen}>
    <PopoverTrigger
      type="button"
      disabled={disabled}
      class={cn(
        'flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        !hideSelectedBadges && cleanSelectedValues.length > 0 && 'h-auto min-h-10 py-2',
        className
      )}
    >
      {#snippet children()}
        <span class="truncate">
          {#if cleanSelectedValues.length > 0}
            {max != null
              ? `${cleanSelectedValues.length} / ${max} ${itemLabel} selected`
              : `${cleanSelectedValues.length} ${cleanSelectedValues.length === 1 ? itemLabel.replace(/s$/, '') : itemLabel} selected`}
          {:else}
            {placeholder}
          {/if}
        </span>
        <ChevronDown class="ml-2 h-4 w-4 shrink-0 opacity-50" />
      {/snippet}
    </PopoverTrigger>
    <PopoverContent class="w-[var(--bits-popover-anchor-width)] p-0" align="start">
      <div class="p-2">
        <!-- Search Input -->
        <div class="relative mb-2">
          <Search class="absolute left-2 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
          <Input
            type="text"
            placeholder={searchPlaceholder}
            bind:value={searchTerm}
            class="pl-8 h-9"
          />
        </div>

        <!-- Clear All Button -->
        {#if cleanSelectedValues.length > 0}
          <Button
            variant="ghost"
            size="sm"
            class="w-full mb-2 h-8"
            onclick={clearAll}
          >
            <X class="h-4 w-4 mr-2" />
            Clear All
          </Button>
        {/if}

        <!-- Role List -->
        <ScrollArea class="h-[200px]">
          <div class="space-y-1 p-1">
            {#if filteredOptions.length === 0}
              <div class="text-sm text-muted-foreground p-2 text-center">
                {searchTerm ? `No ${itemLabel} found` : `No ${itemLabel} available`}
              </div>
            {:else}
              {#each filteredOptions as option (option.object_id)}
                {@const roleId = option.object_id}
                {@const isChecked = checkboxStates[roleId] ?? false}
                {@const atMax = max != null && cleanSelectedValues.length >= max}
                {@const optionDisabled = disabled || (!isChecked && atMax)}
                <button
                  type="button"
                  class="flex w-full items-center gap-2 p-2 rounded-md text-left {optionDisabled && !isChecked ? 'opacity-60 cursor-not-allowed' : 'hover:bg-accent cursor-pointer'}"
                  onclick={() => toggleRole(roleId)}
                  disabled={optionDisabled}
                >
                  <Checkbox checked={checkboxStates[roleId] ?? false} disabled />
                  {#if normalizeColor(option.object_color ?? option.colorRaw ?? option.color)}
                    <span class="h-2.5 w-2.5 rounded-full border border-black/10 shrink-0" style={`background-color: ${normalizeColor(option.object_color ?? option.colorRaw ?? option.color)};`}></span>
                  {/if}
                  <span class="text-sm flex-1">{option.object_name}</span>
                </button>
              {/each}
            {/if}
          </div>
        </ScrollArea>
      </div>
    </PopoverContent>
  </Popover>
</div>

