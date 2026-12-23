<script lang="ts">
	import type { PageData } from './$types';
	import { Page, PageToolbar, PageBody, PageState, Panel } from '$lib/components/page';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
	import { ArrowLeft, Download, CheckCircle2 } from 'lucide-svelte';
	import { invalidateAll } from '$app/navigation';
	import { normalizeReportRowToTableRow } from '$lib/compare/compareLogic';
	import CompareTableViewer from '$lib/compare/CompareTableViewer.svelte';

	export let data: PageData;

	const report = data.report;
	const serverId = data.serverId;
	const reportId = data.reportId;
	const rawRows = report?.rows ?? [];
	const tableRows = rawRows.map((r: any) => normalizeReportRowToTableRow(r));
	const summary = report?.summary ?? {};
	const pendingRoleChanges = report?.pendingRoleChanges ?? [];

	// Set of Discord user IDs that have the inactive role (for Approve gating warning)
	const inactiveUserIds = new Set(
		rawRows.filter((r: any) => r?.hasInactiveRole === true && (r?.discordId ?? r?.discordUserId)).map((r: any) => r.discordId ?? r.discordUserId)
	);

	// Map backend summary keys to display (camelCase or snake_case)
	const perfect = summary.perfect ?? 0;
	const wrongRole = summary.wrongRole ?? summary.wrong_role ?? 0;
	const nameMismatch = summary.nameMismatch ?? summary.name_mismatch ?? 0;
	const rsiOnly = summary.rsiOnly ?? summary.rsi_only ?? 0;
	const discordOnly = summary.discordOnly ?? summary.discord_only ?? 0;
	const total = summary.total ?? ((perfect + wrongRole + nameMismatch + rsiOnly + discordOnly) || rawRows.length);

	let approving = false;
	let approvingKey: string | null = null;
	let approveError: string | null = null;

	function pcKey(pc: { discordUserId?: string; discordRoleId?: string; action?: string }) {
		return `${pc.discordUserId ?? ''}|${pc.discordRoleId ?? ''}|${pc.action ?? ''}`;
	}

	async function approveSingleChange(pc: { discordUserId?: string; discordRoleId?: string; action?: string }) {
		if (approving || !serverId || !reportId || !pc.discordUserId || !pc.discordRoleId || !pc.action) return;
		approving = true;
		approvingKey = pcKey(pc);
		approveError = null;
		try {
			const res = await fetch(
				`/api/compare/reports/${reportId}/approve-single?guild=${encodeURIComponent(serverId)}&userId=${encodeURIComponent(pc.discordUserId)}&roleId=${encodeURIComponent(pc.discordRoleId)}&action=${encodeURIComponent(pc.action)}`,
				{ method: 'POST' }
			);
			const body = await res.json().catch(() => ({}));
			if (!res.ok) {
				const err = body?.error;
				approveError =
					typeof err === 'string' ? err : (typeof err === 'object' && err?.message) ?? `Request failed (${res.status})`;
				return;
			}
			await invalidateAll();
		} catch (e) {
			approveError = e instanceof Error ? e.message : 'Failed to approve';
		} finally {
			approving = false;
			approvingKey = null;
		}
	}

	async function approveRoleChanges() {
		if (approving || !serverId || !reportId) return;
		approving = true;
		approveError = null;
		try {
			const res = await fetch(`/api/compare/reports/${reportId}/approve?guild=${encodeURIComponent(serverId)}`, { method: 'POST' });
			const body = await res.json().catch(() => ({}));
			if (!res.ok) {
				const err = body?.error;
				approveError =
					typeof err === 'string' ? err : (typeof err === 'object' && err?.message) ?? `Request failed (${res.status})`;
				return;
			}
			await invalidateAll();
		} catch (e) {
			approveError = e instanceof Error ? e.message : 'Failed to approve';
		} finally {
			approving = false;
		}
	}

	function downloadCsv() {
		const cols = ['status', 'discordId', 'discordName', 'discordConfiguredRoleNames', 'rsiHandle', 'rsiRank', 'orgStatus', 'visibility', 'engagementScore', 'verified', 'reportFlag'];
		const lines = [cols.join(',')];
		for (const row of rawRows) {
			const raw = (v: unknown) => (v ?? '').toString().replace(/,/g, ';');
			lines.push(cols.map((c) => c === 'discordConfiguredRoleNames'
				? (Array.isArray(row[c]) ? (row[c] as string[]).join(';') : raw(row[c]))
				: raw(row[c])
			).join(','));
		}
		const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `rsi-compare-${reportId}.csv`;
		a.click();
		URL.revokeObjectURL(url);
	}
</script>

<svelte:head>
	<title>RSI Compare Report – {reportId}</title>
</svelte:head>

<Page>
	<PageToolbar>
		<span class="text-sm text-muted-foreground tabular-nums">
			Run at {report?.runAt ? new Date(report.runAt).toLocaleString() : '–'}
		</span>
		{#if report?.success}
			<Badge variant="success">Success</Badge>
		{:else}
			<Badge variant="danger">Failed</Badge>
		{/if}
		<span class="font-mono text-[0.8125rem] text-muted-foreground">{reportId}</span>
		{#snippet actions()}
			<a href="/u/{serverId}/compare/reports">
				<Button variant="ghost" size="sm">
					<ArrowLeft class="h-4 w-4 mr-2" />
					Back to Reports
				</Button>
			</a>
			<a href="/u/{serverId}/compare/v2">
				<Button variant="outline" size="sm">Open Compare</Button>
			</a>
			{#if serverId}
				<a href="/u/{serverId}/lifecycle">
					<Button variant="outline" size="sm">View Lifecycle</Button>
				</a>
			{/if}
			<Button variant="outline" size="sm" onclick={downloadCsv}>
				<Download class="h-4 w-4 mr-2" />
				Download CSV
			</Button>
		{/snippet}
	</PageToolbar>

	<PageBody width="full">
		<div class="space-y-4">
			{#if tableRows.length > 0}
				<div class="flex flex-wrap items-center gap-4 py-2 px-3 rounded-md border border-border">
					<span class="text-sm font-medium">Total</span>
					<span class="text-sm text-muted-foreground tabular-nums">{total}</span>
					<span class="text-muted-foreground">|</span>
					<span class="text-sm text-success tabular-nums">Perfect {perfect}</span>
					<span class="text-sm text-warning tabular-nums">Wrong role {wrongRole}</span>
					<span class="text-sm text-warning tabular-nums">Similar {nameMismatch}</span>
					<span class="text-sm text-danger tabular-nums">RSI only {rsiOnly}</span>
					<span class="text-sm text-danger tabular-nums">Discord only {discordOnly}</span>
				</div>
			{/if}

			{#if pendingRoleChanges.length > 0}
				<Panel title="{pendingRoleChanges.length} pending role change(s)" bodyClass="space-y-4 p-4">
					{#if inactiveUserIds.size > 0}
						<p class="text-sm text-muted-foreground">
							Some members are marked inactive in Lifecycle; the server may skip adding roles until they are restored.
							<a href="/u/{serverId}/lifecycle" class="underline text-primary">View Lifecycle</a> to restore.
						</p>
					{/if}
					<div class="overflow-x-auto rounded-md border">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Action</TableHead>
										<TableHead>User</TableHead>
										<TableHead>Role</TableHead>
										<TableHead>RSI Rank</TableHead>
										<TableHead>Reason</TableHead>
										<TableHead class="w-[120px]">Approve</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{#each pendingRoleChanges as pc}
										<TableRow>
											<TableCell>
												<Badge variant={pc.action === 'add' ? 'success' : 'muted'}>
													{pc.action === 'add' ? 'Add' : 'Remove'}
												</Badge>
											</TableCell>
											<TableCell>{pc.discordUserName ?? pc.discordUserId ?? '-'}</TableCell>
											<TableCell>{pc.roleName ?? '-'}</TableCell>
											<TableCell>{pc.rsiRank ?? '-'}</TableCell>
											<TableCell class="text-muted-foreground text-sm max-w-[200px] truncate" title={pc.reason ?? ''}>
												{pc.reason ?? '-'}
											</TableCell>
											<TableCell>
												<div class="flex flex-wrap items-center gap-1.5">
													{#if pc.discordUserId && inactiveUserIds.has(pc.discordUserId)}
														<Badge variant="muted" class="text-xs">Inactive</Badge>
													{/if}
													<Button
														variant="outline"
														size="sm"
														onclick={() => approveSingleChange(pc)}
														disabled={approving}
													>
														{#if approving && approvingKey === pcKey(pc)}
															<span class="animate-pulse">Applying…</span>
														{:else}
															<CheckCircle2 class="h-3 w-3 mr-1" />
															Approve
														{/if}
													</Button>
												</div>
											</TableCell>
										</TableRow>
									{/each}
								</TableBody>
							</Table>
						</div>
					{#if approveError}
						<p class="text-danger text-sm">{approveError}</p>
					{/if}
					<Button
						onclick={approveRoleChanges}
						disabled={approving}
						variant="secondary"
					>
						{#if approving && approvingKey === null}
							<span class="animate-pulse">Applying all…</span>
						{:else}
							<CheckCircle2 class="h-4 w-4 mr-2" />
							Approve all role changes
						{/if}
					</Button>
				</Panel>
			{/if}

			{#if tableRows.length === 0}
				<PageState variant="empty" title="No rows in this report" />
			{:else}
				<Panel title="Compare results ({tableRows.length} rows)" bodyClass="p-0">
					<CompareTableViewer rows={tableRows} />
				</Panel>
			{/if}
		</div>
	</PageBody>
</Page>