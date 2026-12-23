<script lang="ts">
	import { Root as Popover, Trigger as PopoverTrigger, Content as PopoverContent } from '$lib/components/ui/popover';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { ScrollArea } from '$lib/components/ui/scroll-area';
	import { Check, ChevronDown, Search, X } from 'lucide-svelte';
	import { cn } from '$lib/utils';
	import type { WorkflowResourceOption } from '../resources/workflowResourceService';

	interface Props {
		options: WorkflowResourceOption[];
		value?: string;
		disabled?: boolean;
		placeholder?: string;
		emptyLabel?: string;
		searchPlaceholder?: string;
		class?: string;
		onchange?: (value: string) => void;
	}

	let {
		options,
		value = $bindable(''),
		disabled = false,
		placeholder = 'Select an option',
		emptyLabel = 'No options available',
		searchPlaceholder = 'Search...',
		class: className,
		onchange
	}: Props = $props();

	let isOpen = $state(false);
	let searchTerm = $state('');

	function splitLegacyTitleAndTags(name: string | undefined) {
		const normalized = String(name ?? '').trim();
		const dateSuffixMatch = normalized.match(/^(.*?)(\s+—\s+.+)$/);
		const candidate = dateSuffixMatch ? dateSuffixMatch[1] : normalized;
		const suffix = dateSuffixMatch ? dateSuffixMatch[2] : '';
		const match = candidate.match(/^(.*)\s+\(([^()]+)\)$/);
		if (!match) {
			return { title: normalized, tags: [] as string[] };
		}

		const tags = match[2]
			.split(',')
			.map((tag) => tag.trim())
			.filter(Boolean);

		const looksLikeTags =
			tags.length > 1 ||
			(tags.length === 1 && /^[A-Z0-9][A-Z0-9_\-/ ]*$/.test(tags[0]));

		if (!looksLikeTags) {
			return { title: normalized, tags: [] as string[] };
		}

		return {
			title: `${match[1].trim()}${suffix}`,
			tags
		};
	}

	function getLegacyTagsFromName(name: string | undefined) {
		return splitLegacyTitleAndTags(name).tags;
	}

	function getOptionTags(option: WorkflowResourceOption) {
		return Array.isArray(option.tags) && option.tags.length > 0 ? option.tags : getLegacyTagsFromName(option.object_name);
	}

	function getOptionDisplayName(option: WorkflowResourceOption | undefined) {
		if (!option) return '';
		return splitLegacyTitleAndTags(option.object_name).title;
	}

	const filteredOptions = $derived(
		options.filter((option) => {
			const needle = searchTerm.toLowerCase();
			if (option.object_name.toLowerCase().includes(needle)) return true;
			if (getOptionDisplayName(option).toLowerCase().includes(needle)) return true;
			if (option.description?.toLowerCase().includes(needle)) return true;
			return getOptionTags(option).some((tag) => String(tag).toLowerCase().includes(needle));
		})
	);
	const selectedOption = $derived(options.find((option) => option.object_id === value));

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
</script>

<div class="w-full">
	<Popover bind:open={isOpen}>
		<PopoverTrigger
			type="button"
			disabled={disabled}
			class={cn(
				'flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
				className
			)}
		>
			{#snippet children()}
				<div class="min-w-0 flex-1 text-left">
					<span class={selectedOption ? 'text-foreground' : 'text-muted-foreground'}>
						{selectedOption ? getOptionDisplayName(selectedOption) : placeholder}
					</span>
				</div>
				<div class="ml-2 flex items-center gap-1">
					{#if value}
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
					<Input type="text" bind:value={searchTerm} placeholder={searchPlaceholder} class="h-9 pl-8" />
				</div>
				<ScrollArea class="h-[220px]">
					<div class="space-y-1 p-1">
						{#if filteredOptions.length === 0}
							<div class="px-2 py-6 text-center text-sm text-muted-foreground">{emptyLabel}</div>
						{:else}
							{#each filteredOptions as option (option.object_id)}
								<button
									type="button"
									class="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
									onclick={() => selectOption(option.object_id)}
								>
									<Check class={cn('h-4 w-4 shrink-0', value === option.object_id ? 'opacity-100' : 'opacity-0')} />
									<div class="min-w-0 flex-1">
										<div class="truncate font-medium">{getOptionDisplayName(option)}</div>
										{#if getOptionTags(option).length > 0}
											<div class="mt-1 flex flex-wrap gap-1">
												{#each getOptionTags(option) as tag}
													<span class="inline-flex items-center rounded border border-border/60 bg-muted/60 px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground">
														{tag}
													</span>
												{/each}
											</div>
										{/if}
										{#if option.description}
											<div class="truncate text-xs text-muted-foreground">{option.description}</div>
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
