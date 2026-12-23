<script lang="ts">
	import { Root as Popover, Trigger as PopoverTrigger, Content as PopoverContent } from '$lib/components/ui/popover';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { ScrollArea } from '$lib/components/ui/scroll-area';
	import { Search, ChevronDown } from 'lucide-svelte';
	import { cn } from '$lib/utils';

	interface Props {
		/** Sorted ship names (e.g. official catalog + extras). */
		options: string[];
		value?: string;
		/** Names that cannot be chosen (e.g. already used on another row). Current `value` stays selectable. */
		excludeNames?: string[];
		/** When false, hide “Use custom name” (catalog-only flows). Default true. */
		allowCustom?: boolean;
		/** Fired after the user picks an option from the list (or a custom name when allowed). */
		onShipSelect?: (name: string) => void;
		disabled?: boolean;
		placeholder?: string;
		searchPlaceholder?: string;
		emptyListLabel?: string;
		id?: string;
		class?: string;
	}

	let {
		options,
		value = $bindable(''),
		excludeNames = [],
		allowCustom = true,
		onShipSelect,
		disabled = false,
		placeholder = 'Select ship…',
		searchPlaceholder = 'Search ships…',
		emptyListLabel = 'ships',
		id,
		class: className
	}: Props = $props();

	let isOpen = $state(false);
	let searchTerm = $state('');

	const excludeSet = $derived(new Set(excludeNames.map((n) => n.trim()).filter(Boolean)));

	const availableOptions = $derived(
		options.filter((n) => !excludeSet.has(n.trim()) || n.trim() === value.trim())
	);

	const filteredOptions = $derived(
		availableOptions.filter((n) => n.toLowerCase().includes(searchTerm.toLowerCase()))
	);

	const canUseCustomName = $derived(
		allowCustom &&
			searchTerm.trim().length > 0 &&
			!availableOptions.some((n) => n.toLowerCase() === searchTerm.trim().toLowerCase()) &&
			!excludeSet.has(searchTerm.trim())
	);

	function select(name: string) {
		value = name;
		isOpen = false;
		searchTerm = '';
		onShipSelect?.(name);
	}

	function applyCustom() {
		const n = searchTerm.trim();
		if (!n || excludeSet.has(n)) return;
		value = n;
		isOpen = false;
		searchTerm = '';
		onShipSelect?.(n);
	}

	$effect(() => {
		if (!isOpen) {
			searchTerm = '';
		}
	});
</script>

<div class={cn('w-full min-w-0', className)}>
	<Popover bind:open={isOpen}>
		<PopoverTrigger
			type="button"
			{id}
			disabled={disabled}
			class={cn(
				'flex h-10 w-full min-w-0 items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
			)}
		>
			{#snippet children()}
				<span class="truncate text-left">{value.trim() ? value : placeholder}</span>
				<ChevronDown class="ml-2 h-4 w-4 shrink-0 opacity-50" />
			{/snippet}
		</PopoverTrigger>
		<PopoverContent class="w-[var(--bits-popover-anchor-width)] max-w-[min(100vw-2rem,28rem)] p-0" align="start">
			<div class="p-2">
				<div class="relative mb-2">
					<Search class="text-muted-foreground absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 transform" />
					<Input
						type="text"
						placeholder={searchPlaceholder}
						bind:value={searchTerm}
						class="h-9 pl-8"
						autocomplete="off"
					/>
				</div>

				<ScrollArea class="h-[min(50vh,280px)]">
					<div class="space-y-1 p-1">
						{#if canUseCustomName}
							<Button type="button" variant="secondary" class="mb-1 h-auto w-full justify-start py-2 text-left" onclick={applyCustom}>
								<span class="text-sm">Use custom name: <span class="font-medium">{searchTerm.trim()}</span></span>
							</Button>
						{/if}
						{#if filteredOptions.length === 0}
							<div class="text-muted-foreground p-2 text-center text-sm">
								{searchTerm.trim() ? `No ${emptyListLabel} match` : `No ${emptyListLabel} available`}
							</div>
						{:else}
							{#each filteredOptions as name (name)}
								<button
									type="button"
									class="hover:bg-accent flex w-full cursor-pointer items-center rounded-md p-2 text-left text-sm"
									onclick={() => select(name)}
								>
									<span class="flex-1 truncate">{name}</span>
								</button>
							{/each}
						{/if}
					</div>
				</ScrollArea>
			</div>
		</PopoverContent>
	</Popover>
</div>
