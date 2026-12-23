<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		reason?: string;
		compact?: boolean;
		guildId?: string;
		children?: Snippet;
	}

	let { reason, compact = false, guildId, children }: Props = $props();
</script>

<div class="absolute inset-0 z-20 flex {children ? 'items-start' : 'items-center'} justify-center rounded-lg border border-amber-500/20 bg-background/70 p-4 text-center backdrop-blur-sm">
	<div class="max-w-md rounded-xl border border-amber-500/30 bg-card/95 px-5 py-4 shadow-lg {compact ? 'space-y-1' : 'space-y-2'}">
		<p class="{compact ? 'text-sm' : 'text-base'} font-semibold text-foreground">AI has been disabled</p>
		{#if reason}
			<p class="{compact ? 'text-xs' : 'text-sm'} text-muted-foreground">{reason}</p>
		{:else}
			<p class="{compact ? 'text-xs' : 'text-sm'} text-muted-foreground">AI features are unavailable right now.</p>
		{/if}
		{#if children}
			{@render children()}
		{:else if guildId}
			<a class="inline-block text-sm font-medium underline underline-offset-4" href="/u/{encodeURIComponent(guildId)}/ai">Add an OpenRouter key</a>
		{/if}
	</div>
</div>
