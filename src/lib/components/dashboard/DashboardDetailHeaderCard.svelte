<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Card, CardContent, CardHeader } from '$lib/components/ui/card';

	interface Props {
		children?: Snippet;
		actions?: Snippet;
		meta?: Snippet;
	}

	let { children, actions, meta }: Props = $props();
</script>

<Card>
	<CardHeader class="pb-3">
		<div class="flex flex-wrap items-start justify-between gap-4">
			<div class="min-w-0 flex-1 space-y-2">
				{#if children}
					{@render children()}
				{/if}
			</div>
			{#if actions}
				<div class="flex flex-wrap gap-2">
					{@render actions()}
				</div>
			{/if}
		</div>
	</CardHeader>
	{#if meta}
		<CardContent class="pt-0">
			{@render meta()}
		</CardContent>
	{/if}
</Card>
