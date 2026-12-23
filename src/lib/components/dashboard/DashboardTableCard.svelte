<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Card, CardContent } from '$lib/components/ui/card';
	import { cn } from '$lib/utils';

	interface Props {
		class?: string;
		contentClass?: string;
		children?: Snippet;
		[key: string]: unknown;
	}

	let { class: className = '', contentClass = 'p-0', children, ...rest }: Props = $props();
</script>

<Card class={className} {...rest}>
	<CardContent class={cn('p-0', contentClass)}>
		{#if children}
			{@render children()}
		{/if}
	</CardContent>
</Card>
