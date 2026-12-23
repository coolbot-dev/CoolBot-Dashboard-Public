<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '$lib/utils';

	interface Props {
		class?: string;
		children?: Snippet;
	}

	let { class: className = '', children }: Props = $props();
</script>

<div class={cn('flex justify-end gap-2 border-t pt-4', className)}>
	{#if children}
		{@render children()}
	{/if}
</div>
