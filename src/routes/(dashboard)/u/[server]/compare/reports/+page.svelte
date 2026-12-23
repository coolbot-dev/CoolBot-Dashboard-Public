<script lang="ts">
	import type { PageData } from './$types';
	import { Card, CardContent } from '$lib/components/ui/card';
	import { Page, PageToolbar, PageBody, PageState, Callout } from '$lib/components/page';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
	import ResponsiveBrowseSection from '$lib/components/dashboard/ResponsiveBrowseSection.svelte';
	import { CheckCircle2, XCircle, FileText, PlayCircle } from 'lucide-svelte';
	import { goto } from '$app/navigation';
	import { invalidateAll } from '$app/navigation';

	let { data }: { data: PageData } = $props();

	const reports = $derived(data.reports ?? []);
	const serverId = $derived(data.serverId);

	let running = $state(false);
	let runError = $state<string | null>(null);

	async function runReportNow() {
		if (running || !serverId) return;
		running = true;
		runError = null;
		try {
			const res = await fetch(`/api/compare/run?guild=${encodeURIComponent(serverId)}`, { method: 'POST' });
			const body = await res.json().catch(() => ({}));
			if (!res.ok) {
				runError = body.error ?? `Request failed (${res.status})`;
				return;
			}
			const reportId = body.reportId;
			await invalidateAll();
			if (reportId) {
				goto(`/u/${serverId}/compare/reports/${reportId}`);
			}
		} catch (e) {
			runError = e instanceof Error ? e.message : 'Failed to run compare';
		} finally {
			running = false;
		}
	}
</script>

<svelte:head>
	<title>RSI Compare Reports</title>
</svelte:head>

<Page>
	<PageToolbar>
		<span class="text-sm text-muted-foreground">Past run results (last 30 days)</span>
		{#snippet actions()}
			<a href="/u/{serverId}/compare/v2">
				<Button variant="outline" size="sm">Open Compare</Button>
			</a>
			<Button onclick={runReportNow} disabled={running} variant="default" size="sm">
				{#if running}
					<span class="animate-pulse">Running…</span>
				{:else}
					<PlayCircle class="h-4 w-4 mr-2" />
					Run Compare Now
				{/if}
			</Button>
		{/snippet}
	</PageToolbar>

	<PageBody width="full" flush>
		{#if runError}
			<div class="p-4 pb-0 md:px-6">
				<Callout variant="danger">{runError}</Callout>
			</div>
		{/if}
		{#if reports.length === 0}
			<PageState variant="empty" title="No reports yet" message="Use &quot;Run Compare Now&quot; above or wait for the daily run." />
		{:else}
			<div class="p-4 md:p-6">
				<ResponsiveBrowseSection>
							{#snippet cards()}
								<div class="space-y-3 p-4 md:p-0">
									{#each reports as report}
										<Card class="shadow-none">
											<CardContent class="pt-4 pb-4 space-y-3">
												<div class="flex flex-wrap items-start justify-between gap-2">
													<div>
														<p class="text-xs text-muted-foreground uppercase tracking-wide">Run at</p>
														<p class="font-medium text-sm">{new Date(report.runAt).toLocaleString()}</p>
													</div>
													<div>
														{#if report.success}
															<Badge variant="success" class="gap-1">
																<CheckCircle2 class="h-3 w-3" />
																Success
															</Badge>
														{:else}
															<Badge variant="danger" class="gap-1">
																<XCircle class="h-3 w-3" />
																Failed
															</Badge>
														{/if}
													</div>
												</div>
												<dl class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm">
													<div>
														<dt class="text-muted-foreground text-xs">Perfect</dt>
														<dd class="font-medium tabular-nums text-center sm:text-left">{report.summary?.perfect ?? '–'}</dd>
													</div>
													<div>
														<dt class="text-muted-foreground text-xs">Wrong role</dt>
														<dd class="font-medium tabular-nums text-center sm:text-left">{report.summary?.wrongRole ?? '–'}</dd>
													</div>
													<div>
														<dt class="text-muted-foreground text-xs">Name mismatch</dt>
														<dd class="font-medium tabular-nums text-center sm:text-left">{report.summary?.nameMismatch ?? '–'}</dd>
													</div>
													<div>
														<dt class="text-muted-foreground text-xs">RSI only</dt>
														<dd class="font-medium tabular-nums text-center sm:text-left">{report.summary?.rsiOnly ?? '–'}</dd>
													</div>
													<div>
														<dt class="text-muted-foreground text-xs">Discord only</dt>
														<dd class="font-medium tabular-nums text-center sm:text-left">{report.summary?.discordOnly ?? '–'}</dd>
													</div>
												</dl>
												<a href="/u/{serverId}/compare/reports/{report.reportId}" class="block">
													<Button variant="outline" size="sm" class="w-full sm:w-auto">
														<FileText class="h-4 w-4 mr-1" />
														View report
													</Button>
												</a>
											</CardContent>
										</Card>
									{/each}
								</div>
							{/snippet}
							{#snippet table()}
								<div class="overflow-x-auto rounded-lg border-0 md:border md:rounded-md">
									<Table>
										<TableHeader>
											<TableRow>
												<TableHead class="whitespace-nowrap">Run At</TableHead>
												<TableHead class="whitespace-nowrap w-[100px]">Status</TableHead>
												<TableHead class="whitespace-nowrap text-center">Perfect</TableHead>
												<TableHead class="whitespace-nowrap text-center">Wrong role</TableHead>
												<TableHead class="whitespace-nowrap text-center">Name mismatch</TableHead>
												<TableHead class="whitespace-nowrap text-center">RSI only</TableHead>
												<TableHead class="whitespace-nowrap text-center">Discord only</TableHead>
												<TableHead class="w-[100px]"></TableHead>
											</TableRow>
										</TableHeader>
										<TableBody>
											{#each reports as report}
												<TableRow class="hover:bg-muted/50">
													<TableCell class="font-medium whitespace-nowrap">
														{new Date(report.runAt).toLocaleString()}
													</TableCell>
													<TableCell>
														{#if report.success}
															<Badge variant="success" class="gap-1">
																<CheckCircle2 class="h-3 w-3" />
																Success
															</Badge>
														{:else}
															<Badge variant="danger" class="gap-1">
																<XCircle class="h-3 w-3" />
																Failed
															</Badge>
														{/if}
													</TableCell>
													<TableCell class="text-center tabular-nums">{report.summary?.perfect ?? '–'}</TableCell>
													<TableCell class="text-center tabular-nums">{report.summary?.wrongRole ?? '–'}</TableCell>
													<TableCell class="text-center tabular-nums">{report.summary?.nameMismatch ?? '–'}</TableCell>
													<TableCell class="text-center tabular-nums">{report.summary?.rsiOnly ?? '–'}</TableCell>
													<TableCell class="text-center tabular-nums">{report.summary?.discordOnly ?? '–'}</TableCell>
													<TableCell>
														<a href="/u/{serverId}/compare/reports/{report.reportId}">
															<Button variant="outline" size="sm">
																<FileText class="h-4 w-4 mr-1" />
																View
															</Button>
														</a>
													</TableCell>
												</TableRow>
											{/each}
										</TableBody>
									</Table>
								</div>
							{/snippet}
						</ResponsiveBrowseSection>
			</div>
		{/if}
	</PageBody>
</Page>