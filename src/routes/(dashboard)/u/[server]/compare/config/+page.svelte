<script lang="ts">
	import type { PageData } from './$types';
	import { onMount } from 'svelte';
	import { Page, PageToolbar, PageBody, PageSection, PageFooter, Callout } from '$lib/components/page';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Switch } from '$lib/components/ui/switch';
	import DiscordEntityPicker, { type DiscordEntityOption } from '$lib/components/ui/DiscordEntityPicker.svelte';
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
	import { Save } from 'lucide-svelte';

	export let data: PageData;

	type RoleRule = {
		autoPromote: boolean;
		autoDemote: boolean;
		requireMainOrg: boolean;
		minEngagementScore: number;
	};

	const serverId = data.serverId;
	let orgSlug = '';
	let onboardingFetching = false;
	let onboardingResult: { ranks: string[]; sampleHandles: string[]; memberCount: number } | null = null;
	let roleMappings: Record<string, string> = {};
	/** RSI rank id -> display name from org titles page (for setRank API). */
	let rankMappings: Record<string, string> = {};
	let roleRules: Record<string, RoleRule> = {};
	let affiliateRankLabel = '';
	/** Committed affiliate rank for table; set on blur to avoid adding partial input as new rows */
	let affiliateRankCommitted = '';
	let prevAffiliateRankCommitted = '';
	let maxPages = 10;
	let matchingThreshold = 65;
	let affiliateRoleId = '';
	let syncNicknameOnLink = false;
	/** When true, RSI admin roster is source of truth (wrong role = sync to RSI rank; no auto promote/demote/engagement rules). Kept for backward compat; prefer sourceOfTruth. */
	let rsiRosterAsSourceOfTruth = false;
	/** Source of truth for role assignment: rsi_roster | engagement | lifecycle. When lifecycle, Compare does not apply roles; Lifecycle applies them when its gates are met. */
	let sourceOfTruth: 'rsi_roster' | 'engagement' | 'lifecycle' = 'engagement';
	/** When true and engagement is source of truth: only RSI roster members get role rules; discord_only are skipped and their mapped rank roles are staged for removal. */
	let requireRsiOrgMembership = false;
	let configSaving = false;
	let configSaveError = '';
	let configSaveSuccess = '';
	let rankMappingsFetching = false;
	let rankMappingsMessage = '';

	const serverRoles = data.roles || [];

	type RoleOption = {
		id: string;
		label: string;
		position: number;
	};

	function normalizeKey(rank: string) {
		return rank.toLowerCase().trim().replace(/\s+/g, ' ');
	}
	/** Rank id from rankMappings for this display name (for showing "Rank 5" next to "Fleet Command"). */
	function rankIdForName(rankName: string): string | null {
		if (!rankName || !rankMappings || typeof rankMappings !== 'object') return null;
		const key = normalizeKey(rankName);
		for (const [id, name] of Object.entries(rankMappings)) {
			if (normalizeKey(name) === key) return id;
		}
		return null;
	}
	/** Title-case for display (e.g. "crew member" -> "Crew Member"). Lookup/comparison uses normalizeKey. */
	function toTitleCase(s: string) {
		if (!s?.trim()) return s;
		return s
			.trim()
			.toLowerCase()
			.replace(/\s+/g, ' ')
			.replace(/\b\w/g, (c) => c.toUpperCase());
	}

	function normalizeRolePosition(role: any): number {
		const candidate = Number(role?.position ?? role?.object_position ?? role?.positionRaw ?? role?.rawPosition ?? -1);
		return Number.isFinite(candidate) ? candidate : -1;
	}

	$: discordRoleOptions = (serverRoles || [])
		.map((role: any) => ({
			id: String(role?.object_id ?? role?.id ?? ''),
			label: String(role?.object_name ?? role?.name ?? ''),
			color: role?.object_color ?? role?.colorRaw ?? role?.color ?? null,
			position: normalizeRolePosition(role)
		}))
		.filter((role: RoleOption) => role.id && role.label)
		.sort((left: RoleOption, right: RoleOption) => {
			if (left.position !== right.position) return right.position - left.position;
			return left.label.localeCompare(right.label, undefined, { sensitivity: 'base' });
		});

	$: discordRolePickerOptions = discordRoleOptions.map((role: any) => ({
		id: role.id,
		label: role.label,
		color: role.color,
		kind: 'role'
	})) as DiscordEntityOption[];

	/** Ranks to show in table: from saved roleMappings and fetched ranks, one row per rank (case-insensitive). Affiliate: exactly one slot. */
	$: ranksForTable = (() => {
		const fromSaved = Object.keys(roleMappings || {});
		const fromFetch = onboardingResult?.ranks ?? [];
		const label = affiliateRankCommitted.trim();
		// One entry per normalizeKey; use title-case for display (comparison stays case-insensitive via normalizeKey)
		const byKey = new Map<string, string>();
		for (const r of fromFetch) {
			if (!r?.trim()) continue;
			const k = normalizeKey(r);
			if (!byKey.has(k)) byKey.set(k, toTitleCase(r));
		}
		for (const r of fromSaved) {
			if (!r?.trim()) continue;
			const k = normalizeKey(r);
			if (!byKey.has(k)) byKey.set(k, toTitleCase(r));
		}
		let combined = Array.from(byKey.values());
		if (prevAffiliateRankCommitted) {
			combined = combined.filter((r) => normalizeKey(r) !== normalizeKey(prevAffiliateRankCommitted));
		}
		prevAffiliateRankCommitted = label;
		if (label) {
			combined = combined.filter((r) => normalizeKey(r) !== normalizeKey(label));
			combined.push(toTitleCase(label));
		}
		return combined.sort((a, b) => {
			const aId = rankIdForName(a);
			const bId = rankIdForName(b);
			if (aId && bId) {
				const aNum = Number(aId);
				const bNum = Number(bId);
				if (Number.isFinite(aNum) && Number.isFinite(bNum) && aNum !== bNum) return aNum - bNum;
				if (aId !== bId) return aId.localeCompare(bId, undefined, { numeric: true, sensitivity: 'base' });
			}
			if (aId && !bId) return -1;
			if (!aId && bId) return 1;
			return a.localeCompare(b, undefined, { sensitivity: 'base' });
		});
	})();

	async function fetchOnboarding() {
		if (!serverId || !orgSlug.trim()) return;
		onboardingFetching = true;
		onboardingResult = null;
		configSaveError = '';
		try {
			const res = await fetch(`/api/compare/onboarding-fetch?guild=${encodeURIComponent(serverId)}&orgSlug=${encodeURIComponent(orgSlug.trim())}`);
			const json = await res.json();
			if (!res.ok) throw new Error(json?.error || 'Failed to fetch RSI data');
			const result = json.data;
			if (!result?.ranks) throw new Error('Invalid response: no ranks');
			onboardingResult = result;
			const newMappings: Record<string, string> = {};
			const newRules: Record<string, RoleRule> = {};
			result.ranks.forEach((rank: string) => {
				const key = normalizeKey(rank);
				const match = serverRoles?.find((r: any) => normalizeKey(r.object_name || '') === key);
				newMappings[key] = roleMappings[key] ?? match?.object_id ?? '';
				newRules[key] = roleRules[key] || {
					autoPromote: false,
					autoDemote: false,
					requireMainOrg: false,
					minEngagementScore: 0
				};
			});
			roleMappings = { ...roleMappings, ...newMappings };
			roleRules = { ...roleRules, ...newRules };
		} catch (e: any) {
			configSaveError = e?.message || 'Fetch failed';
		} finally {
			onboardingFetching = false;
		}
	}

	async function saveConfig() {
		if (!serverId) return;
		configSaving = true;
		configSaveError = '';
		configSaveSuccess = '';
		try {
			const payload = {
				guildId: serverId,
				orgSlug: orgSlug.trim() || undefined,
				roleMappings: Object.fromEntries(Object.entries(roleMappings).filter(([, v]) => v)),
				rankMappings: Object.keys(rankMappings).length ? rankMappings : undefined,
				roleRules,
				affiliateRankLabel: affiliateRankLabel.trim() || undefined,
				maxPages,
				matchingThresholdPercent: matchingThreshold,
				affiliateRoleId: affiliateRoleId || undefined,
				syncNicknameOnLink,
				sourceOfTruth,
				rsiRosterAsSourceOfTruth: sourceOfTruth === 'rsi_roster',
				requireRsiOrgMembership
			};
			const res = await fetch(`/api/compare/config?guild=${encodeURIComponent(serverId)}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const json = await res.json();
			if (!res.ok) throw new Error(json?.error || 'Failed to save config');
			configSaveSuccess = 'Config saved.';
			setTimeout(() => (configSaveSuccess = ''), 4000);
		} catch (e: any) {
			configSaveError = e?.message || 'Save failed';
		} finally {
			configSaving = false;
		}
	}

	onMount(() => {
		const cfg = data.rsiCompareConfig;
		if (cfg) {
			if (cfg.orgSlug) orgSlug = cfg.orgSlug;
			if (cfg.affiliateRankLabel) {
				affiliateRankLabel = cfg.affiliateRankLabel;
				affiliateRankCommitted = cfg.affiliateRankLabel;
			}
			if (cfg.maxPages != null) maxPages = Math.max(1, Math.min(50, cfg.maxPages));
			if (cfg.matchingThresholdPercent != null) matchingThreshold = Math.max(0, Math.min(100, cfg.matchingThresholdPercent));
			if (cfg.affiliateRoleId) affiliateRoleId = cfg.affiliateRoleId;
			if (cfg.syncNicknameOnLink !== undefined) syncNicknameOnLink = !!cfg.syncNicknameOnLink;
			if (cfg.rsiRosterAsSourceOfTruth !== undefined) rsiRosterAsSourceOfTruth = !!cfg.rsiRosterAsSourceOfTruth;
			if (cfg.sourceOfTruth === 'rsi_roster' || cfg.sourceOfTruth === 'engagement' || cfg.sourceOfTruth === 'lifecycle') {
				sourceOfTruth = cfg.sourceOfTruth;
			} else {
				sourceOfTruth = rsiRosterAsSourceOfTruth ? 'rsi_roster' : 'engagement';
			}
			if (cfg.requireRsiOrgMembership !== undefined) requireRsiOrgMembership = !!cfg.requireRsiOrgMembership;
			if (cfg.roleMappings && Object.keys(cfg.roleMappings).length) roleMappings = { ...cfg.roleMappings };
			if (cfg.rankMappings && typeof cfg.rankMappings === 'object' && Object.keys(cfg.rankMappings).length)
				rankMappings = { ...cfg.rankMappings };
			if (cfg.roleRules && typeof cfg.roleRules === 'object') {
				roleRules = {};
				for (const [k, v] of Object.entries(cfg.roleRules as Record<string, any>)) {
					roleRules[k] = {
						autoPromote: !!v?.autoPromote,
						autoDemote: !!v?.autoDemote,
						requireMainOrg: !!v?.requireMainOrg,
						minEngagementScore: typeof v?.minEngagementScore === 'number' ? v.minEngagementScore : 0
					};
				}
			}
		}
	});

	function listenForRankMappingsResult() {
		const handler = (event: MessageEvent) => {
			if (event.data?.type !== 'COOLBOT_RSI_RANK_MAPPINGS_RESULT') return;
			window.removeEventListener('message', handler);
			rankMappingsFetching = false;
			if (event.data.ok && event.data.rankMappings && typeof event.data.rankMappings === 'object') {
				rankMappings = { ...event.data.rankMappings };
				rankMappingsMessage = `Loaded ${Object.keys(rankMappings).length} rank mappings. Save config to persist.`;
			} else {
				rankMappingsMessage = event.data.error || 'Failed to fetch rank mappings';
			}
			setTimeout(() => (rankMappingsMessage = ''), 6000);
		};
		window.addEventListener('message', handler);
		setTimeout(() => {
			window.removeEventListener('message', handler);
			if (rankMappingsFetching) rankMappingsFetching = false;
		}, 30000);
	}

	function refreshRankMappings() {
		if (!orgSlug?.trim()) {
			rankMappingsMessage = 'Set org slug first';
			setTimeout(() => (rankMappingsMessage = ''), 3000);
			return;
		}
		rankMappingsFetching = true;
		rankMappingsMessage = 'Requesting extension to open RSI titles page…';
		window.postMessage({ type: 'COOLBOT_RSI_FETCH_RANK_MAPPINGS', orgSlug: orgSlug.trim() }, '*');
		listenForRankMappingsResult();
	}
</script>

<svelte:head>
	<title>RSI Compare Config</title>
</svelte:head>

<Page>
	<PageToolbar>
		{#snippet actions()}
			<a href="/u/{serverId}/compare/v2">
				<Button variant="outline" size="sm">Compare</Button>
			</a>
		{/snippet}
	</PageToolbar>

	<form onsubmit={(e) => { e.preventDefault(); saveConfig(); }} class="flex min-h-0 flex-1 flex-col">
		<PageBody width="narrow">
			{#if configSaveSuccess}
				<Callout variant="success" class="mb-4">Configuration saved successfully!</Callout>
			{/if}

			{#if configSaveError}
				<Callout variant="danger" class="mb-4">{configSaveError}</Callout>
			{/if}

				<!-- Account linking (not reporting) -->
				<PageSection title="Account linking" description="When members link their RSI account via /rsi link">
					<div class="flex items-center gap-3">
						<Switch id="syncNick" bind:checked={syncNicknameOnLink} />
						<Label for="syncNick" class="text-sm font-medium">Sync nickname on RSI link</Label>
					</div>
				</PageSection>

				<!-- Source of truth -->
				<PageSection title="Source of truth" description="Who applies compare-mapped Discord roles.">
					<div class="flex flex-col gap-1.5">
						<Label for="sourceOfTruth" class="text-sm font-medium">Role assignment</Label>
						<select
							id="sourceOfTruth"
							bind:value={sourceOfTruth}
							class="h-10 w-full max-w-md rounded-md border border-input bg-background px-3 text-sm"
							aria-describedby="source-of-truth-hint"
						>
							<option value="rsi_roster">RSI roster</option>
							<option value="engagement">Engagement rules</option>
							<option value="lifecycle">Lifecycle</option>
						</select>
						<p id="source-of-truth-hint" class="text-sm text-muted-foreground">
							{#if sourceOfTruth === 'lifecycle'}
								Compare does not apply roles. Lifecycle adds or removes compare-mapped roles when stage gates are met.
							{:else if sourceOfTruth === 'rsi_roster'}
								Wrong-role fixes use the RSI rank → Discord mapping only; table rules below are ignored.
							{:else}
								Auto promote, demote, and min engagement from the table; approve pending role changes on the Compare report.
							{/if}
						</p>
					</div>
					{#if sourceOfTruth === 'engagement'}
						<div class="flex items-center gap-3 pt-2">
							<Switch
								id="requireRsiOrg"
								checked={requireRsiOrgMembership}
								onCheckedChange={(v) => { requireRsiOrgMembership = v; }}
							/>
							<Label for="requireRsiOrg" class="text-sm font-medium">Require RSI org membership</Label>
						</div>
						<p class="text-xs text-muted-foreground">When on, only members who appear in the RSI org roster are considered for auto-promote/demote. Discord-only members are skipped, and any mapped RSI rank roles they have are staged for removal (apply via report approval).</p>
					{/if}
				</PageSection>

				<!-- RSI org & role mapping -->
				<PageSection title="RSI org & role mapping" description="Org slug and rank → role. Fetch admin HTML on the Compare page.">
					<div class="flex gap-2 items-center flex-wrap">
						<Input
							type="text"
							bind:value={orgSlug}
							placeholder="e.g. TLEA"
							disabled={onboardingFetching}
							class="flex-1 min-w-[200px]"
						/>
						<Button type="button" onclick={fetchOnboarding} disabled={onboardingFetching || !orgSlug.trim()}>
							{onboardingFetching ? 'Fetching...' : 'Fetch RSI Data'}
						</Button>
						<Button
							type="button"
							variant="outline"
							onclick={refreshRankMappings}
							disabled={rankMappingsFetching || !orgSlug.trim()}
							title="Open RSI org titles page in extension and sync rank id → name (for Set rank on Compare)"
						>
							{rankMappingsFetching ? 'Loading…' : 'Refresh rank mappings'}
						</Button>
					</div>
					{#if rankMappingsMessage}
						<p class="text-sm {rankMappingsMessage.startsWith('Loaded') ? 'text-success' : 'text-muted-foreground'}">{rankMappingsMessage}</p>
					{/if}

					{#if ranksForTable.length > 0}
						<div class="space-y-2">
							{#if onboardingResult}
								<p class="text-xs text-muted-foreground">{onboardingResult.memberCount} members, {onboardingResult.ranks.length} ranks.</p>
							{/if}
							<div class="overflow-x-auto">
								<Table>
									<TableHeader>
										<TableRow>
											<TableHead>RSI Rank</TableHead>
											<TableHead>Discord Role</TableHead>
											{#if sourceOfTruth === 'engagement'}
												<TableHead class="text-center">Auto-promote</TableHead>
												<TableHead class="text-center">Auto-demote</TableHead>
												<TableHead class="text-center">Require main org</TableHead>
												<TableHead>Min engagement</TableHead>
											{/if}
										</TableRow>
									</TableHeader>
									<TableBody>
										{#each ranksForTable as rank}
											{@const key = normalizeKey(rank)}
											{@const rule = roleRules[key] || { autoPromote: false, autoDemote: false, requireMainOrg: false, minEngagementScore: 0 }}
											{@const rsiRankId = rankIdForName(rank)}
											<TableRow>
												<TableCell class="font-medium">
													<span>{rank}</span>
													{#if rsiRankId}
														<span class="ml-1.5 text-xs font-normal text-muted-foreground font-mono">(Rank {rsiRankId})</span>
													{/if}
												</TableCell>
												<TableCell>
													<DiscordEntityPicker
														kind="role"
														options={discordRolePickerOptions}
														value={roleMappings[key] || ''}
														onchange={(value) => {
															roleMappings[key] = value || '';
															roleMappings = roleMappings;
														}}
														placeholder="Select role"
														emptyLabel="No roles available"
														searchPlaceholder="Search roles..."
													/>
												</TableCell>
												{#if sourceOfTruth === 'engagement'}
													<TableCell class="text-center">
														<Switch
															checked={rule.autoPromote}
															onCheckedChange={(v) => {
																roleRules[key] = { ...rule, autoPromote: v };
																roleRules = roleRules;
															}}
														/>
													</TableCell>
													<TableCell class="text-center">
														<Switch
															checked={rule.autoDemote}
															onCheckedChange={(v) => {
																roleRules[key] = { ...rule, autoDemote: v };
																roleRules = roleRules;
															}}
														/>
													</TableCell>
													<TableCell class="text-center">
														<Switch
															checked={rule.requireMainOrg}
															onCheckedChange={(v) => {
																roleRules[key] = { ...rule, requireMainOrg: v };
																roleRules = roleRules;
															}}
														/>
													</TableCell>
													<TableCell>
														<Input
															type="number"
															min="0"
															step="0.1"
															value={rule.minEngagementScore}
															oninput={(e) => {
																const v = parseFloat((e.target as HTMLInputElement).value) || 0;
																roleRules[key] = { ...rule, minEngagementScore: v };
																roleRules = roleRules;
															}}
															class="w-20 h-9"
														/>
													</TableCell>
												{/if}
											</TableRow>
										{/each}
									</TableBody>
								</Table>
							</div>
						</div>

					<!-- Affiliate rank -->
						<div class="space-y-2">
							<Label for="affiliateRank">RSI rank for affiliates</Label>
							<Input
								id="affiliateRank"
								type="text"
								bind:value={affiliateRankLabel}
								onblur={() => (affiliateRankCommitted = affiliateRankLabel.trim())}
								placeholder="e.g. Affiliate or Member"
								class="max-w-xs mt-1"
							/>
							<p class="text-xs text-muted-foreground">
								{#if sourceOfTruth === 'engagement'}
									For affiliate members, Compare uses this label for rank→role lookup and role-rule evaluation.
								{:else}
									For affiliate members, Compare uses this label for rank→role lookup.
								{/if}
							</p>
						</div>
					{/if}
				</PageSection>

				<!-- Reporting options -->
				<PageSection title="Reporting options">
					<div class="grid grid-cols-1 md:grid-cols-2 gap-6">
						<div class="space-y-2">
							<Label for="maxPages">Max fetch pages (1–50)</Label>
							<Input id="maxPages" type="number" bind:value={maxPages} min="1" max="50" class="mt-1 w-24" />
						</div>
						<div class="space-y-2">
							<Label for="threshold">Matching threshold %</Label>
							<Input id="threshold" type="number" bind:value={matchingThreshold} min="0" max="100" class="mt-1 w-24" />
						</div>
						<div class="space-y-2">
							<Label for="affiliateRole">Affiliate role</Label>
							<DiscordEntityPicker
								id="affiliateRole"
								kind="role"
								options={discordRolePickerOptions}
								value={affiliateRoleId}
								onchange={(value) => {
									affiliateRoleId = value || '';
								}}
								placeholder="Select affiliate role"
								emptyLabel="No roles available"
								searchPlaceholder="Search roles..."
							/>
						</div>
					</div>
				</PageSection>

						</PageBody>
		<PageFooter>
			<Button type="submit" disabled={configSaving}>
				<Save class="h-4 w-4 mr-2" />
				{configSaving ? 'Saving...' : 'Save Configuration'}
			</Button>
		</PageFooter>
	</form>
</Page>