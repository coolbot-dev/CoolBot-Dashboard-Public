<script lang="ts">
	/**
	 * Single roster card for public showcase and dashboard preview.
	 * Reusable so embed page and showcase config preview render the same UI.
	 */
	export interface RosterShowcaseCardData {
		rosterId: string;
		name: string;
		description?: string | null;
		mediaUrls?: string[] | null;
		count?: number | null;
		fromArchive?: boolean;
		durationSeconds?: number | null;
		startTime?: number | null; // unix seconds
		/** When true, show the date on the card (from startTime) */
		showDate?: boolean;
	}

	let { card, class: className = '', hideDateSubtitle = false }: { card: RosterShowcaseCardData; class?: string; hideDateSubtitle?: boolean } = $props();

	function formatDuration(seconds: number): string {
		if (seconds < 60) return `${seconds}m`;
		const mins = Math.floor(seconds / 60);
		const hrs = Math.floor(mins / 60);
		if (hrs > 0) return `${hrs}h ${mins % 60}m`;
		return `${mins}m`;
	}
</script>

<div class="roster-showcase-card {className}">
	<div class="roster-showcase-card-image">
		{#if card.mediaUrls && card.mediaUrls.length > 0}
			<img src={card.mediaUrls[0]} alt="" />
		{:else}
			<div class="roster-showcase-card-placeholder">No image</div>
		{/if}
	</div>
	<div class="roster-showcase-card-body">
		<div class="roster-showcase-card-title">{card.name}</div>
		{#if !hideDateSubtitle && card.showDate && card.startTime != null}
			<div class="roster-showcase-card-date-subtitle">
				{new Date(card.startTime * 1000).toLocaleDateString(undefined, {
					month: 'short',
					day: 'numeric',
					year: 'numeric'
				})}
			</div>
		{/if}
		{#if card.description}
			<p class="roster-showcase-card-desc">{card.description}</p>
		{/if}
		<div class="roster-showcase-card-meta">
			{#if card.count != null}
				<span class="roster-showcase-badge"
					>{card.count} {card.fromArchive ? 'attended' : 'signed up'}</span
				>
			{/if}
			{#if card.durationSeconds != null}
				<span class="roster-showcase-badge">{formatDuration(card.durationSeconds)}</span>
			{/if}
			{#if card.showDate && card.startTime}
				<span class="roster-showcase-date">
					{new Date(card.startTime * 1000).toLocaleDateString(undefined, {
						month: 'short',
						day: 'numeric',
						year: 'numeric'
					})}
				</span>
			{/if}
		</div>
	</div>
</div>

<style>
	.roster-showcase-card {
		border-radius: 0.5rem;
		overflow: hidden;
		border: 1px solid hsl(var(--border));
		background: hsl(var(--card));
		color: hsl(var(--card-foreground));
		display: flex;
		flex-direction: column;
	}
	.roster-showcase-card-image {
		aspect-ratio: 16 / 10;
		background: hsl(var(--muted));
		position: relative;
	}
	.roster-showcase-card-image img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.roster-showcase-card-placeholder {
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 0.75rem;
		color: hsl(var(--muted-foreground));
	}
	.roster-showcase-card-body {
		padding: 0.75rem 1rem;
		flex: 1;
	}
	.roster-showcase-card-title {
		font-weight: 600;
		font-size: 0.9375rem;
		margin-bottom: 0.25rem;
	}
	.roster-showcase-card-date-subtitle {
		font-size: 0.75rem;
		color: hsl(var(--muted-foreground));
		margin-bottom: 0.25rem;
	}
	.roster-showcase-card-desc {
		font-size: 0.8125rem;
		color: hsl(var(--muted-foreground));
		margin: 0 0 0.5rem 0;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.roster-showcase-card-meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem 0.5rem;
		align-items: center;
	}
	.roster-showcase-badge {
		font-size: 0.75rem;
		padding: 0.15rem 0.4rem;
		border-radius: 0.25rem;
		background: hsl(var(--muted));
		color: hsl(var(--muted-foreground));
	}
	.roster-showcase-date {
		font-size: 0.75rem;
		color: hsl(var(--muted-foreground));
	}
</style>
