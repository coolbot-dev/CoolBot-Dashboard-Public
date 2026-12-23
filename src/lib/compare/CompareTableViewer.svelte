<script lang="ts">
	import type { CompareTableRow } from '$lib/compare/compareTypes';
	import { Badge } from '$lib/components/ui/badge';
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
	import { cn } from '$lib/utils.js';

	/** Rows in CompareTableRow shape (e.g. from normalizeReportRowToTableRow). */
	export let rows: CompareTableRow[] = [];
</script>

<div class="overflow-x-auto rounded-md border">
	<Table>
		<TableHeader>
			<TableRow>
				<TableHead class="whitespace-nowrap">Status</TableHead>
				<TableHead
					class={cn(
						'whitespace-nowrap max-lg:sticky max-lg:left-0 max-lg:z-20 max-lg:bg-card max-lg:border-r max-lg:border-border max-lg:shadow-[4px_0_12px_-6px_rgba(0,0,0,0.12)]',
						'lg:static lg:z-auto lg:border-0 lg:shadow-none'
					)}
				>
					Member
				</TableHead>
				<TableHead class="whitespace-nowrap hidden xl:table-cell">Discord roles</TableHead>
				<TableHead class="text-right whitespace-nowrap hidden lg:table-cell">Engagement</TableHead>
				<TableHead class="whitespace-nowrap hidden lg:table-cell">Suggested rank</TableHead>
				<TableHead class="whitespace-nowrap">RSI rank</TableHead>
			</TableRow>
		</TableHeader>
		<TableBody>
			{#each rows as row}
				<TableRow
					class={
						row.status === 'perfect'
							? 'bg-green-500/5'
							: row.status === 'role-mismatch'
								? 'bg-yellow-500/5'
								: row.status === 'name-mismatch'
									? 'bg-orange-500/5'
									: row.status === 'rsi-only' || row.status === 'discord-only'
										? 'bg-red-500/5'
										: ''
					}
				>
					<TableCell>
						<div class="flex flex-wrap items-center gap-1.5">
							<Badge
								variant="outline"
								class="text-xs {row.status === 'perfect' ? 'text-green-600' : row.status === 'role-mismatch' ? 'text-yellow-600' : row.status === 'name-mismatch' ? 'text-orange-600' : (row.status === 'rsi-only' || row.status === 'discord-only') ? 'text-red-600' : ''}"
							>
								{#if row.status === 'perfect'}✓ Perfect
								{:else if row.status === 'role-mismatch'}Wrong role
								{:else if row.status === 'name-mismatch'}Similar
								{:else if row.status === 'rsi-only'}RSI only
								{:else}Discord only
								{/if}
							</Badge>
							{#if row.rsi?.orgStatus && row.rsi.orgStatus !== 'main'}
								<Badge variant="secondary" class="text-xs bg-muted text-muted-foreground">Affiliate</Badge>
							{/if}
							{#if row._backendRaw?.hasInactiveRole}
								<Badge variant="secondary" class="text-xs bg-muted text-muted-foreground">Inactive</Badge>
							{/if}
						</div>
						{#if row.status === 'role-mismatch' && row.rsi?.orgStatus && row.rsi.orgStatus !== 'main'}
							<div class="mt-1 text-[11px] text-muted-foreground">Affiliate member: compare may use affiliate rank mapping.</div>
						{/if}
					</TableCell>
					<TableCell
						class={cn(
							'max-lg:sticky max-lg:left-0 max-lg:z-20 max-lg:border-r max-lg:border-border max-lg:shadow-[4px_0_12px_-6px_rgba(0,0,0,0.1)]',
							'lg:static lg:z-auto lg:border-0 lg:shadow-none',
							row.status === 'perfect'
								? 'max-lg:bg-green-500/5'
								: row.status === 'role-mismatch'
									? 'max-lg:bg-yellow-500/5'
									: row.status === 'name-mismatch'
										? 'max-lg:bg-orange-500/5'
										: row.status === 'rsi-only' || row.status === 'discord-only'
											? 'max-lg:bg-red-500/5'
											: 'max-lg:bg-card'
						)}
					>
						{#if row.discord}
							<div class="flex items-center gap-2">
								{#if row.discord.avatar_url}
									<img
										src={row.discord.avatar_url}
										alt=""
										class="h-7 w-7 rounded-full"
									/>
								{/if}
								<div>
									<div class="font-medium text-sm">{row.discord.object_name}</div>
									<div class="text-xs text-muted-foreground">@{row.discord.global_name || row.discord.user_name}</div>
								</div>
							</div>
						{:else}
							—
						{/if}
						{#if row.rsi}
							<div class="text-xs text-muted-foreground mt-0.5">RSI: {row.rsi.handle} ({row._backendRaw?.verified ? '✓' : '✗'})</div>
							{#if row.rsi.orgStatus && row.rsi.orgStatus !== 'main'}
								<div class="text-xs text-muted-foreground">Org status: Affiliate</div>
							{/if}
						{/if}
					</TableCell>
					<TableCell class="hidden xl:table-cell">
						{#if row._backendRaw?.discordConfiguredRoleNames?.length}
							<Badge variant="secondary" class="text-xs">
								{row._backendRaw.discordConfiguredRoleNames[0]}
							</Badge>
						{:else}
							<span class="text-muted-foreground text-sm">—</span>
						{/if}
					</TableCell>
					<TableCell class="hidden lg:table-cell text-right tabular-nums text-sm">
						{#if row._backendRaw?.engagementScore != null}
							{row._backendRaw.engagementScore.toFixed(1)}
						{:else}
							—
						{/if}
					</TableCell>
					<TableCell class="hidden lg:table-cell text-sm">
						{row._backendRaw?.suggestedRank ?? '—'}
					</TableCell>
					<TableCell>
						{#if row.rsi}
							<Badge variant="secondary" class="text-xs">{row.rsi.rank}</Badge>
						{:else}
							—
						{/if}
					</TableCell>
				</TableRow>
			{/each}
		</TableBody>
	</Table>
</div>
