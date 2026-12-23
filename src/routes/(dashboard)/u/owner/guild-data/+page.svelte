<script lang="ts">
	import type { PageData } from './$types';
	import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Label } from '$lib/components/ui/label';
	import { Input } from '$lib/components/ui/input';
	import { AlertTriangle, Download, Upload } from 'lucide-svelte';

	let { data }: { data: PageData } = $props();

	const servers = $derived((data.servers as any[]) ?? []);

	let selectedGuildId = $state('');
	let exportPassphrase = $state('');
	let exportConfirmPassphrase = $state('');
	let importPassphrase = $state('');
	let importFile = $state<File | null>(null);

	let rawGuildId = $state('');
	let rawExport = $state(false);
	let exportStatus = $state<string | null>(null);
	let exportError = $state<string | null>(null);
	let exporting = $state(false);

	let importing = $state(false);
	let importError = $state<string | null>(null);
	let importSuccess = $state<string | null>(null);

	$effect(() => {
		if (!selectedGuildId && servers.length > 0) {
			selectedGuildId = servers[0].object_id;
		}
	});

	async function startExport(raw = false) {
		if (exporting) return;
		rawExport = raw;
		const guildId = raw ? rawGuildId.trim() : selectedGuildId;
		exportError = null;
		importSuccess = null;
		if (raw && !/^[1-9]\d{16,19}$/.test(guildId)) {
			exportError = 'Enter a Discord guild ID with 17 to 20 digits.';
			return;
		}
		if (!guildId) {
			exportError = 'Select a guild first.';
			return;
		}
		if (!raw && exportPassphrase.length < 8) {
			exportError = 'Passphrase must be at least 8 characters.';
			return;
		}
		if (!raw && exportPassphrase !== exportConfirmPassphrase) {
			exportError = 'Passphrases do not match.';
			return;
		}

		exporting = true;
		exportStatus = 'starting';
		try {
			const res = await fetch(`/api/owner/guild-data/export/${encodeURIComponent(guildId)}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(raw ? { format: 'raw' } : { passphrase: exportPassphrase })
			});
			const out = await res.json();
			if (!res.ok) {
				exportError = out?.error?.message || out?.error || 'Export failed to start';
				return;
			}
			const exportJobId = out?.data?.jobId ?? out?.jobId;
			exportStatus = out?.data?.status ?? 'pending';
			if (!exportJobId) throw new Error('Missing export job ID.');
			await pollExportJob(guildId, exportJobId);
		} catch (e) {
			exportError = e instanceof Error ? e.message : 'Export failed';
		} finally {
			exporting = false;
		}
	}

	async function pollExportJob(guildId: string, exportJobId: string) {
		for (let i = 0; i < 360; i++) {
			const res = await fetch(
				`/api/owner/guild-data/status/${encodeURIComponent(guildId)}/${encodeURIComponent(exportJobId)}`
			);
			const out = await res.json();
			if (!res.ok) throw new Error(out?.error?.message || out?.error || 'Could not check export status.');
			const status = out?.data?.status ?? out?.status;
			exportStatus = status;
			if (status === 'completed') {
				window.location.href = `/api/owner/guild-data/download/${encodeURIComponent(guildId)}/${encodeURIComponent(exportJobId)}`;
				return;
			}
			if (status === 'failed') {
				exportError = out?.data?.error || out?.error || 'Export failed';
				return;
			}
			await new Promise((r) => setTimeout(r, 2000));
		}
		exportError = 'Export timed out. Try again later.';
	}

	async function startImport() {
		importError = null;
		importSuccess = null;
		if (!selectedGuildId) {
			importError = 'Select a guild first.';
			return;
		}
		if (!importFile) {
			importError = 'Choose an export file.';
			return;
		}
		if (importPassphrase.length < 8) {
			importError = 'Passphrase must be at least 8 characters.';
			return;
		}

		importing = true;
		try {
			const form = new FormData();
			form.append('file', importFile);
			form.append('passphrase', importPassphrase);
			const res = await fetch(`/api/owner/guild-data/import/${encodeURIComponent(selectedGuildId)}`, {
				method: 'POST',
				body: form
			});
			const out = await res.json();
			if (!res.ok) {
				importError = out?.error?.message || out?.error || 'Import failed';
				return;
			}
			importSuccess = `Import completed for guild ${selectedGuildId}.`;
		} catch (e) {
			importError = e instanceof Error ? e.message : 'Import failed';
		} finally {
			importing = false;
		}
	}

	function onFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		importFile = input.files?.[0] ?? null;
	}
</script>

<svelte:head>
	<title>Guild data transfer</title>
</svelte:head>

<div class="space-y-6">
	<section class="space-y-1.5">
		<p class="text-sm font-medium text-muted-foreground">Owner tools</p>
		<h1 class="text-2xl font-semibold tracking-tight">Guild data transfer</h1>
		<p class="max-w-3xl text-sm text-muted-foreground">
			Download retained records by guild ID or transfer an encrypted backup for a connected server.
		</p>
	</section>

	<Card>
		<CardHeader>
			<CardTitle>Raw export by guild ID</CardTitle>
			<CardDescription>
				Works even after CoolBot leaves. Download active and archived rosters, feedback, change
				history and other retained records as JSON with the original Discord IDs.
			</CardDescription>
		</CardHeader>
		<CardContent class="space-y-3">
			<form class="flex flex-wrap items-end gap-3" onsubmit={(event) => {
				event.preventDefault();
				startExport(true);
			}}>
				<div class="w-full max-w-sm space-y-2">
					<Label for="raw-guild-id">Discord guild ID</Label>
					<Input id="raw-guild-id" inputmode="numeric" bind:value={rawGuildId}
						placeholder="123456789012345678" disabled={exporting && rawExport} />
				</div>
				<Button type="submit" disabled={exporting}>
					<Download class="mr-2 h-4 w-4" />
					{exporting && rawExport ? `Exporting (${exportStatus})` : 'Download ZIP'}
				</Button>
			</form>
			<p class="text-sm text-muted-foreground">
				This unencrypted ZIP may contain private messages and member data. Keep it private.
				It excludes server settings and cannot be imported here.
			</p>
			{#if rawExport && exportError}
				<p role="alert" class="text-sm text-destructive">{exportError}</p>
			{/if}
		</CardContent>
	</Card>

	<Card>
		<CardHeader>
			<CardTitle>Guild</CardTitle>
			<CardDescription>Select the Discord server to export from or import into.</CardDescription>
		</CardHeader>
		<CardContent>
			<Label for="guild-select">Server</Label>
			<select
				id="guild-select"
				class="mt-2 flex h-10 w-full max-w-xl rounded-md border border-input bg-background px-3 py-2 text-sm"
				bind:value={selectedGuildId}
			>
				{#each servers as server (server.object_id)}
					<option value={server.object_id}>{server.object_name}</option>
				{/each}
			</select>
		</CardContent>
	</Card>

	<div class="grid gap-6 lg:grid-cols-2">
		<Card>
			<CardHeader>
				<CardTitle class="flex items-center gap-2"><Download class="h-4 w-4" /> Export</CardTitle>
				<CardDescription>
					Builds a <code>.coolbot-guild</code> encrypted archive of every guild-scoped document.
				</CardDescription>
			</CardHeader>
			<CardContent class="space-y-4">
				<div class="space-y-2">
					<Label for="export-pass">Passphrase</Label>
					<Input id="export-pass" type="password" bind:value={exportPassphrase} autocomplete="new-password" />
				</div>
				<div class="space-y-2">
					<Label for="export-pass-confirm">Confirm passphrase</Label>
					<Input
						id="export-pass-confirm"
						type="password"
						bind:value={exportConfirmPassphrase}
						autocomplete="new-password"
					/>
				</div>
				<Button onclick={() => startExport()} disabled={exporting}>
					{exporting && !rawExport ? `Exporting (${exportStatus ?? '...'})` : 'Start export'}
				</Button>
				{#if !rawExport && exportError}
					<p class="text-sm text-destructive">{exportError}</p>
				{/if}
			</CardContent>
		</Card>

		<Card>
			<CardHeader>
				<CardTitle class="flex items-center gap-2"><Upload class="h-4 w-4" /> Import</CardTitle>
				<CardDescription>
					Restores data into this bot instance. Existing guild documents will be overwritten.
				</CardDescription>
			</CardHeader>
			<CardContent class="space-y-4">
				<div class="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
					<AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
					<p>Import only works when the package source guild ID matches the selected server.</p>
				</div>
				<div class="space-y-2">
					<Label for="import-file">Export file</Label>
					<Input id="import-file" type="file" accept=".coolbot-guild" onchange={onFileChange} />
				</div>
				<div class="space-y-2">
					<Label for="import-pass">Passphrase</Label>
					<Input id="import-pass" type="password" bind:value={importPassphrase} autocomplete="current-password" />
				</div>
				<Button onclick={startImport} disabled={importing} variant="secondary">
					{importing ? 'Importing…' : 'Import package'}
				</Button>
				{#if importError}
					<p class="text-sm text-destructive">{importError}</p>
				{/if}
				{#if importSuccess}
					<p class="text-sm text-green-600">{importSuccess}</p>
				{/if}
			</CardContent>
		</Card>
	</div>
</div>
