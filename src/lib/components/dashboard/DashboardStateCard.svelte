<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
	import { AlertCircle } from 'lucide-svelte';

	type Variant = 'loading' | 'empty' | 'filtered-empty' | 'error';

	interface Props {
		variant: Variant;
		title?: string;
		message?: string;
		loadingLabel?: string;
		onRetry?: () => void;
		onClearFilters?: () => void;
		children?: Snippet;
	}

	let {
		variant,
		title,
		message,
		loadingLabel = 'Loading…',
		onRetry,
		onClearFilters,
		children
	}: Props = $props();

	const displayTitle = $derived.by(() => {
		if (title) return title;
		if (variant === 'error') return 'Something went wrong';
		if (variant === 'filtered-empty') return 'No matches';
		return 'Nothing here yet';
	});

	const displayMessage = $derived.by(() => {
		if (message) return message;
		if (variant === 'loading') return loadingLabel;
		if (variant === 'filtered-empty') return 'No items match your filters.';
		if (variant === 'error') return 'Try again in a moment.';
		return 'There is nothing to show right now.';
	});
</script>

<Card>
	{#if variant === 'error'}
		<CardHeader>
			<CardTitle class="flex items-center gap-2 text-destructive">
				<AlertCircle class="size-5 shrink-0" />
				{displayTitle}
			</CardTitle>
			<CardDescription>{displayMessage}</CardDescription>
		</CardHeader>
		<CardContent class="pt-0">
			{#if onRetry}
				<Button variant="outline" onclick={onRetry}>Retry</Button>
			{/if}
			{#if children}
				{@render children()}
			{/if}
		</CardContent>
	{:else}
		<CardContent class="pt-6">
			<div class="flex flex-col items-center justify-center py-12 text-center">
				{#if variant === 'loading'}
					<LoadingSpinner size="large" />
					<p class="text-muted-foreground mt-4">{displayMessage}</p>
				{:else}
					<p class="text-muted-foreground text-lg mb-4">{displayMessage}</p>
					{#if variant === 'filtered-empty' && onClearFilters}
						<Button variant="outline" onclick={onClearFilters}>Clear filters</Button>
					{/if}
					{#if children}
						<div class="mt-4">
							{@render children()}
						</div>
					{/if}
				{/if}
			</div>
		</CardContent>
	{/if}
</Card>
