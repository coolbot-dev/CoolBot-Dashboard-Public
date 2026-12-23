<script lang="ts">
	import { onMount } from 'svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Callout, Panel } from '$lib/components/page';
	import ImageUploadZone from '$lib/components/ImageUploadZone.svelte';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Separator } from '$lib/components/ui/separator';
	import { Switch } from '$lib/components/ui/switch';
	import { Textarea } from '$lib/components/ui/textarea';
	import { toast } from '$lib/toast/toast.svelte';
	import { ChevronDown, Loader2, Paintbrush, Wand2 } from 'lucide-svelte';

	interface Props {
		serverId: string;
		initialBranding: any;
	}

	let { serverId, initialBranding }: Props = $props();

	function normalizeBranding(source: any) {
		const data = source ?? {};
		const profile = data.profile ?? {};
		return {
			profile: {
				nickname: profile.nickname ?? '',
				bio: profile.bio ?? '',
				avatarUrl: profile.avatarUrl ?? '',
				bannerUrl: profile.bannerUrl ?? '',
				resetNickname: Boolean(profile.resetNickname),
				resetBio: Boolean(profile.resetBio),
				resetAvatar: Boolean(profile.resetAvatar),
				resetBanner: Boolean(profile.resetBanner),
				lastAppliedAt: profile.lastAppliedAt ?? null,
				lastAppliedBy: profile.lastAppliedBy ?? null,
				lastApplyStatus: profile.lastApplyStatus ?? null,
				lastApplyError: profile.lastApplyError ?? null,
				lastAppliedSnapshot: profile.lastAppliedSnapshot ?? {}
			},
			currentBotProfile: data.currentBotProfile ?? {},
			applyStatus: data.applyStatus ?? {},
			capabilities: data.capabilities ?? {}
		};
	}

	let branding = $state(normalizeBranding(initialBranding));
	let form = $state({ ...branding.profile });
	let lastSavedForm = $state({ ...branding.profile });
	let isSaving = $state(false);
	let isApplying = $state(false);
	let isRefreshing = $state(false);
	let errorMessage = $state('');
	let isExpanded = $state(false);
	let lastInitialBrandingKey = $state(JSON.stringify(normalizeBranding(initialBranding)));

	$effect(() => {
		const nextBranding = normalizeBranding(initialBranding);
		const nextKey = JSON.stringify(nextBranding);
		if (nextKey === lastInitialBrandingKey) {
			return;
		}

		lastInitialBrandingKey = nextKey;
		branding = nextBranding;
		form = { ...nextBranding.profile };
		lastSavedForm = { ...nextBranding.profile };
	});

	let dirty = $derived.by(() => JSON.stringify(form) !== JSON.stringify(lastSavedForm));

	onMount(() => {
		if (!initialBranding) {
			void refreshBranding();
		}
	});

	async function refreshBranding() {
		isRefreshing = true;
		try {
			const response = await fetch(`/api/server-branding/${serverId}`);
			const payload = await response.json().catch(() => ({}));
			if (!response.ok || !payload?.success) {
				throw new Error(payload?.error?.message || payload?.error || 'Failed to refresh branding');
			}
			branding = normalizeBranding(payload.data);
			form = { ...branding.profile };
			lastSavedForm = { ...branding.profile };
		} catch (error) {
			console.error('Failed to refresh branding:', error);
		} finally {
			isRefreshing = false;
		}
	}

	async function saveBranding() {
		isSaving = true;
		errorMessage = '';
		try {
			const response = await fetch(`/api/server-branding/${serverId}`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(form)
			});
			const payload = await response.json().catch(() => ({}));
			if (!response.ok || !payload?.success) {
				throw new Error(payload?.error?.message || payload?.error || 'Failed to save branding');
			}
			branding = normalizeBranding(payload.data);
			form = { ...branding.profile };
			lastSavedForm = { ...branding.profile };
			toast.success('Branding draft saved.');
		} catch (error) {
			errorMessage = error instanceof Error ? error.message : 'Failed to save branding';
			toast.error(errorMessage);
		} finally {
			isSaving = false;
		}
	}

	async function applyBranding() {
		isApplying = true;
		errorMessage = '';
		try {
			const response = await fetch(`/api/server-branding/${serverId}/apply`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' }
			});
			const payload = await response.json().catch(() => ({}));
			if (!response.ok || !payload?.success) {
				throw new Error(payload?.error?.message || payload?.error || 'Failed to apply branding');
			}

			const nextData = payload.data ?? {};
			branding = normalizeBranding({
				...branding,
				...nextData
			});
			form = { ...branding.profile };
			lastSavedForm = { ...branding.profile };
			toast.success('Branding applied in Discord.');
		} catch (error) {
			errorMessage = error instanceof Error ? error.message : 'Failed to apply branding';
			toast.error(errorMessage);
		} finally {
			isApplying = false;
		}
	}

	function formatDate(timestamp: number | null | undefined) {
		if (!timestamp) return 'Never';
		return new Date(timestamp).toLocaleString();
	}

	function setImage(field: 'avatarUrl' | 'bannerUrl', url: string) {
		form = {
			...form,
			[field]: url,
			[field === 'avatarUrl' ? 'resetAvatar' : 'resetBanner']: false
		};
	}

	function statusTone(status: string | null | undefined) {
		switch (String(status ?? '').toLowerCase()) {
			case 'success':
				return 'success';
			case 'partial':
				return 'warning';
			case 'failed':
				return 'danger';
			default:
				return 'muted';
		}
	}

	function fieldStatus(result: any) {
		return result?.ok ? 'success' : 'failed';
	}
</script>

<div class="space-y-4">
	<Panel class="overflow-hidden" bodyClass="p-0">
		<button type="button" class="w-full text-left" onclick={() => (isExpanded = !isExpanded)}>
			<div class="p-4">
				<div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
					<div class="space-y-2">
						<div class="flex items-center gap-2">
							<div class="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
								<Paintbrush class="h-5 w-5" />
							</div>
							{#if dirty}
								<Badge variant="outline">Draft changed</Badge>
							{/if}
						</div>
						<div>
							<h3 class="font-serif text-base font-semibold">Server Branding</h3>
							<p class="max-w-2xl text-sm text-muted-foreground">
								Bot nickname, bio, avatar, and banner.
							</p>
						</div>
					</div>
					<div class="flex flex-col gap-3 lg:flex-row lg:items-center">
						<div class="grid gap-3 rounded-2xl border bg-background/80 p-4 text-sm sm:grid-cols-2">
							<div>
								<div class="text-muted-foreground">Current display name</div>
								<div class="font-medium">{branding.currentBotProfile?.effectiveName || 'Unknown'}</div>
							</div>
							<div>
								<div class="text-muted-foreground">Last apply</div>
								<div class="font-medium">{formatDate(branding.applyStatus?.lastAppliedAt)}</div>
							</div>
						</div>
						<div class="flex items-center gap-2 self-end lg:self-auto">
							<span class="inline-flex h-9 items-center rounded-md border border-input bg-background px-3 py-2 text-sm font-medium shadow-sm">
								{isExpanded ? 'Collapse' : 'Manage'}
								<ChevronDown class={`ml-2 h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
							</span>
						</div>
					</div>
				</div>
			</div>
		</button>
	</Panel>

	{#if isExpanded}
		{#if errorMessage}
			<Callout variant="danger">{errorMessage}</Callout>
		{/if}

		<div class="grid gap-4">
			<Panel title="Branding draft" bodyClass="space-y-6 p-4">
				<div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
					<p class="text-xs text-muted-foreground">Save your changes, then apply them in Discord.</p>
						<div class="flex flex-wrap gap-2">
							<Button variant="outline" onclick={saveBranding} disabled={isSaving || !dirty}>
								{#if isSaving}
									<Loader2 class="mr-2 h-4 w-4 animate-spin" />
								{/if}
								Save branding
							</Button>
							<Button onclick={applyBranding} disabled={isApplying || dirty}>
								{#if isApplying}
									<Loader2 class="mr-2 h-4 w-4 animate-spin" />
								{:else}
									<Wand2 class="mr-2 h-4 w-4" />
								{/if}
								Apply in Discord
							</Button>
						</div>
				</div>
					<div class="grid gap-4 md:grid-cols-2">
						<div class="space-y-2">
							<Label for="branding-nickname">Nickname</Label>
							<Input id="branding-nickname" bind:value={form.nickname} maxlength={32} />
							<div class="flex items-center justify-between rounded-xl border px-3 py-2">
								<div>
									<div class="text-sm font-medium">Reset nickname</div>
									<div class="text-xs text-muted-foreground">Clear on apply.</div>
								</div>
								<Switch bind:checked={form.resetNickname} />
							</div>
						</div>
						<div class="space-y-2">
							<Label for="branding-bio">Bio</Label>
							<Textarea id="branding-bio" bind:value={form.bio} rows={5} />
							<div class="flex items-center justify-between rounded-xl border px-3 py-2">
								<div>
									<div class="text-sm font-medium">Reset bio</div>
									<div class="text-xs text-muted-foreground">Clear on apply.</div>
								</div>
								<Switch bind:checked={form.resetBio} />
							</div>
						</div>
					</div>

					<Separator />

					<div class="grid gap-6 lg:grid-cols-2">
						<div class="space-y-4">
							<div class="space-y-2">
								<Label for="branding-avatar">Avatar URL</Label>
								<Input id="branding-avatar" bind:value={form.avatarUrl} placeholder="https://..." />
							</div>
							<ImageUploadZone
								endpoint="brandingImage"
								label="Upload avatar"
								hint="Upload or paste a URL."
								onComplete={(files) => {
									const first = files[0];
									if (first?.ufsUrl) setImage('avatarUrl', first.ufsUrl);
								}}
								onError={(message) => toast.error(message)}
							/>
							<div class="flex items-center justify-between rounded-xl border px-3 py-2">
								<div>
									<div class="text-sm font-medium">Reset avatar</div>
									<div class="text-xs text-muted-foreground">Use the default avatar.</div>
								</div>
								<Switch bind:checked={form.resetAvatar} />
							</div>
						</div>

						<div class="space-y-4">
							<div class="space-y-2">
								<Label for="branding-banner">Banner URL</Label>
								<Input id="branding-banner" bind:value={form.bannerUrl} placeholder="https://..." />
							</div>
							<ImageUploadZone
								endpoint="brandingImage"
								label="Upload banner"
								hint="Upload or paste a URL."
								onComplete={(files) => {
									const first = files[0];
									if (first?.ufsUrl) setImage('bannerUrl', first.ufsUrl);
								}}
								onError={(message) => toast.error(message)}
							/>
							<div class="flex items-center justify-between rounded-xl border px-3 py-2">
								<div>
									<div class="text-sm font-medium">Reset banner</div>
									<div class="text-xs text-muted-foreground">Clear on apply.</div>
								</div>
								<Switch bind:checked={form.resetBanner} />
							</div>
						</div>
					</div>
			</Panel>

			<div class="space-y-4">
				<Panel title="Apply status" bodyClass="space-y-4 p-4 text-sm">
						<div class="flex items-center justify-between">
							<span class="text-muted-foreground">Status</span>
							<Badge variant={statusTone(branding.applyStatus?.lastApplyStatus)}>
								{branding.applyStatus?.lastApplyStatus || 'not applied'}
							</Badge>
						</div>
						<div class="flex items-center justify-between">
							<span class="text-muted-foreground">Last applied</span>
							<span>{formatDate(branding.applyStatus?.lastAppliedAt)}</span>
						</div>
						{#if branding.applyStatus?.lastApplyError}
							<div class="rounded-xl border border-danger/30 bg-danger/10 p-3 text-danger">
								{branding.applyStatus.lastApplyError}
							</div>
						{/if}
						{#if dirty}
							<div class="rounded-xl border bg-muted/50 p-3 text-muted-foreground">
								Apply is disabled until this draft is saved.
							</div>
						{/if}
						{#if branding.applyStatus?.lastApplyResults?.workers?.length}
							<Separator />
							<div class="space-y-2">
								<div class="text-sm font-medium">Worker results</div>
								{#each branding.applyStatus.lastApplyResults.workers as worker}
									<div class="rounded-xl border p-3">
										<div class="flex items-center justify-between gap-3">
											<div>
												<div class="font-medium">
													{worker.botName || 'Worker Bot'} - Worker {worker.workerIndex}
												</div>
												<div class="text-xs text-muted-foreground">
													{worker.botUserId}
												</div>
											</div>
											<Badge variant={worker.ok ? 'success' : 'danger'}>
												{worker.ok ? 'Applied' : 'Issue'}
											</Badge>
										</div>
									</div>
								{/each}
							</div>
						{/if}
				</Panel>

				<Panel title="Current bot profile" bodyClass="space-y-3 p-4 text-sm">
						<div class="flex items-center justify-between gap-4">
							<span class="text-muted-foreground">Effective name</span>
							<span class="truncate text-right font-medium">{branding.currentBotProfile?.effectiveName || 'Unknown'}</span>
						</div>
						<div class="flex items-center justify-between gap-4">
							<span class="text-muted-foreground">Nickname</span>
							<span class="truncate text-right">{branding.currentBotProfile?.nickname || 'Not set'}</span>
						</div>
						<div class="flex items-center justify-between gap-4">
							<span class="text-muted-foreground">Avatar</span>
							<span class="truncate text-right">{branding.currentBotProfile?.avatarUrl || 'Default'}</span>
						</div>
						<div class="flex items-center justify-between gap-4">
							<span class="text-muted-foreground">Banner</span>
							<span class="truncate text-right">{branding.currentBotProfile?.bannerUrl || 'Not set'}</span>
						</div>
						<div class="flex items-center justify-between gap-4">
							<span class="text-muted-foreground">Bio</span>
							<span class="truncate text-right">{branding.currentBotProfile?.bio || 'Not set'}</span>
						</div>
				</Panel>
			</div>
		</div>
	{/if}
</div>
