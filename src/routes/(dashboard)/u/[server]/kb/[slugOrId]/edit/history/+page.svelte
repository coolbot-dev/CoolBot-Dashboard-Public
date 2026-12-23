<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import { Page, PageToolbar, PageBody, PageState } from '$lib/components/page';
	import { toast } from '$lib/toast/toast.svelte';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
	import { renderRichContent } from '$lib/utils/markdown';
	import { RotateCcw, Eye, Loader2, ArrowLeft } from 'lucide-svelte';
	import type { PageData } from './$types';

	interface Revision {
		id: string;
		title?: string;
		content?: string;
		updatedBy?: string;
		updatedByDisplayName?: string;
		updatedByAvatarUrl?: string;
		updatedAt?: number;
	}

	interface CurrentAuthor {
		displayName?: string;
		avatarUrl?: string;
	}

	let { data }: { data: PageData } = $props();
	const serverId = $derived(data.serverId);
	const slugOrId = $derived(data.slugOrId);
	const canEdit = $derived(data.canEdit);

	let revisions = $state<Revision[]>([]);
	let loading = $state(true);
	let error = $state('');
	let currentContent = $state('');
	let currentTitle = $state('');
	let currentAuthor = $state<CurrentAuthor | null>(null);
	let selectedRevision = $state<Revision | null>(null);
	let selectedRevisionContent = $state<string | null>(null);
	let loadingRevision = $state(false);
	let revisionLoadError = $state('');
	let diffOpen = $state(false);
	let restoring = $state(false);
	let restoringId = $state('');
	const currentContentHtml = $derived.by(() =>
		currentContent
			? renderRichContent(currentContent, { allowImages: true })
			: '<p class="text-muted-foreground italic">Empty</p>'
	);
	const selectedRevisionContentHtml = $derived.by(() =>
		selectedRevisionContent
			? renderRichContent(selectedRevisionContent, { allowImages: true })
			: '<p class="text-muted-foreground italic">Empty</p>'
	);

	onMount(() => {
		loadRevisions();
		loadCurrent();
	});

	async function loadRevisions() {
		if (!serverId || !slugOrId) return;
		loading = true;
		error = '';
		try {
			const res = await fetch(`/api/guild-kb/${encodeURIComponent(slugOrId)}/revisions?guild=${serverId}`);
			const json = await res.json();
			if (!res.ok) {
				error = (json as { message?: string }).message ?? 'Failed to load revisions';
				return;
			}
			const raw = json.data ?? json;
			revisions = Array.isArray(raw) ? (raw as Revision[]) : [];
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to load';
		} finally {
			loading = false;
		}
	}

	async function loadCurrent() {
		if (!serverId || !slugOrId) return;
		try {
			const res = await fetch(`/api/guild-kb/${encodeURIComponent(slugOrId)}?guild=${serverId}`);
			const json = await res.json();
			if (res.ok) {
				const d = json.data ?? json;
				currentTitle = d.title ?? '';
				currentContent = d.content ?? '';
				const owner = d.owner;
				currentAuthor = owner && (owner.displayName != null || owner.avatarUrl != null)
					? { displayName: owner.displayName, avatarUrl: owner.avatarUrl }
					: null;
			}
		} catch (_) {}
	}

	async function openDiff(rev: Revision) {
		selectedRevision = { ...rev };
		selectedRevisionContent = null;
		revisionLoadError = '';
		diffOpen = true;
		loadingRevision = true;
		try {
			const res = await fetch(
				`/api/guild-kb/${encodeURIComponent(slugOrId)}/revisions/${encodeURIComponent(rev.id)}?guild=${serverId}`
			);
			const json = await res.json().catch(() => ({}));
			// Backend may return { data: revision } or the revision object directly (dashboard unwraps)
			const d = json && typeof json === 'object' && json.data !== undefined ? json.data : json;
			if (res.ok && d && typeof d === 'object') {
				const content = typeof d.content === 'string' ? d.content : (d.content == null || d.content === undefined ? '' : String(d.content));
				selectedRevisionContent = content;
				if (selectedRevision) {
					selectedRevision = {
						...selectedRevision,
						content,
						updatedByDisplayName: d.updatedByDisplayName ?? selectedRevision.updatedByDisplayName,
						updatedByAvatarUrl: d.updatedByAvatarUrl ?? selectedRevision.updatedByAvatarUrl,
					};
				}
			} else {
				revisionLoadError = (json && (json.message ?? json.error)) || `Request failed (${res.status})`;
			}
		} catch (e) {
			revisionLoadError = e instanceof Error ? e.message : 'Failed to load revision';
		}
		loadingRevision = false;
	}

	async function restoreRevision(revisionId: string) {
		if (!canEdit) return;
		restoring = true;
		restoringId = revisionId;
		try {
			const res = await fetch(`/api/guild-kb/${encodeURIComponent(slugOrId)}/revisions/restore?guild=${serverId}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ revisionId }),
			});
			const json = await res.json();
			if (!res.ok) {
				toast.error((json as { message?: string }).message ?? 'Failed to restore');
				return;
			}
			diffOpen = false;
			selectedRevision = null;
			selectedRevisionContent = null;
			goto(`/u/${serverId}/kb/${encodeURIComponent(slugOrId)}/edit`);
		} catch (e) {
			toast.fail(e, 'Failed to restore');
		} finally {
			restoring = false;
			restoringId = '';
		}
	}

</script>

<svelte:head>
	<title>Revision history - Guild KB</title>
</svelte:head>

<Page>
	<PageToolbar>
		<Button variant="ghost" size="icon" class="size-8" href={`/u/${serverId}/kb/${encodeURIComponent(slugOrId)}/edit`} aria-label="Back to editor">
			<ArrowLeft class="h-4 w-4" />
		</Button>
		<span class="text-sm text-muted-foreground">Revision history</span>
	</PageToolbar>
	<PageBody width="full" flush>
		{#if loading}
			<PageState variant="loading" skeleton="table" />
		{:else if error}
			<PageState variant="error" title="Could not load revisions" message={error} onRetry={loadRevisions} />
		{:else if revisions.length === 0}
			<PageState variant="empty" title="No revisions yet" message="Save the article to create the first revision." />
		{:else}
			<ul class="divide-y divide-border">
				{#each revisions as rev (rev.id)}
					<li class="flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted/30">
						<div class="flex items-center gap-3 min-w-0 flex-1">
							<Avatar class="h-9 w-9 flex-shrink-0">
								{#if rev.updatedByAvatarUrl}
									<AvatarImage src={rev.updatedByAvatarUrl} alt={rev.updatedByDisplayName ?? rev.updatedBy ?? 'Author'} />
								{/if}
								<AvatarFallback class="text-xs">
									{(rev.updatedByDisplayName ?? rev.updatedBy ?? '?')[0]?.toUpperCase() ?? '?'}
								</AvatarFallback>
							</Avatar>
							<div class="min-w-0 flex-1">
								<p class="font-medium truncate">{rev.title ?? 'Untitled'}</p>
								<p class="text-sm text-muted-foreground tabular-nums">
									{rev.updatedAt ? new Date(rev.updatedAt).toLocaleString() : '—'}
									— {rev.updatedByDisplayName ?? rev.updatedBy ?? 'Unknown'}
								</p>
							</div>
						</div>
						<div class="flex items-center gap-2 flex-shrink-0">
							<Button variant="ghost" size="sm" onclick={() => openDiff(rev)} title="View diff">
								<Eye class="h-4 w-4 mr-1" />
								View
							</Button>
							{#if canEdit}
								<Button
									variant="outline"
									size="sm"
									disabled={restoring}
									onclick={() => restoreRevision(rev.id)}
									title="Restore this version"
								>
									{#if restoring && restoringId === rev.id}
										<Loader2 class="h-4 w-4 mr-1 animate-spin" />
									{:else}
										<RotateCcw class="h-4 w-4 mr-1" />
									{/if}
									Restore
								</Button>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</PageBody>
</Page>

<!-- Diff dialog: side-by-side current vs selected revision -->
<Dialog.Root bind:open={diffOpen}>
	<Dialog.Content class="!max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
		<Dialog.Header>
			<Dialog.Title>Compare revision</Dialog.Title>
			<Dialog.Description class="flex items-center gap-2">
				{#if selectedRevision}
					<Avatar class="h-7 w-7">
						{#if selectedRevision.updatedByAvatarUrl}
							<AvatarImage src={selectedRevision.updatedByAvatarUrl} alt={selectedRevision.updatedByDisplayName ?? selectedRevision.updatedBy ?? 'Author'} />
						{/if}
						<AvatarFallback class="text-xs">
							{(selectedRevision.updatedByDisplayName ?? selectedRevision.updatedBy ?? '?')[0]?.toUpperCase() ?? '?'}
						</AvatarFallback>
					</Avatar>
					<span>
						{selectedRevision.updatedAt ? new Date(selectedRevision.updatedAt).toLocaleString() : ''}
						{#if selectedRevision.updatedByDisplayName ?? selectedRevision.updatedBy}
							— {selectedRevision.updatedByDisplayName ?? selectedRevision.updatedBy}
						{/if}
					</span>
				{/if}
			</Dialog.Description>
		</Dialog.Header>
		<div class="flex-1 min-h-0 grid grid-cols-2 gap-4 overflow-hidden py-4">
			<div class="flex flex-col min-h-0">
				<div class="flex items-center gap-2 mb-2">
					<span class="text-sm font-semibold">Current</span>
					{#if currentAuthor}
						<Avatar class="h-6 w-6">
							{#if currentAuthor.avatarUrl}
								<AvatarImage src={currentAuthor.avatarUrl} alt={currentAuthor.displayName ?? 'Author'} />
							{/if}
							<AvatarFallback class="text-[10px]">
								{(currentAuthor.displayName ?? '?')[0]?.toUpperCase() ?? '?'}
							</AvatarFallback>
						</Avatar>
						<span class="text-xs text-muted-foreground">{currentAuthor.displayName ?? '—'}</span>
					{/if}
				</div>
				<div class="flex-1 overflow-y-auto rounded border border-border bg-muted/20 p-3 text-sm min-h-[200px]">
					<div class="kb-article-content kb-article-content--edra tiptap ProseMirror prose prose-sm max-w-none text-foreground">
						{@html currentContentHtml}
					</div>
				</div>
			</div>
			<div class="flex flex-col min-h-0">
				<div class="flex items-center gap-2 mb-2">
					<span class="text-sm font-semibold">This revision</span>
					{#if selectedRevision && (selectedRevision.updatedByDisplayName ?? selectedRevision.updatedByAvatarUrl)}
						<Avatar class="h-6 w-6">
							{#if selectedRevision.updatedByAvatarUrl}
								<AvatarImage src={selectedRevision.updatedByAvatarUrl} alt={selectedRevision.updatedByDisplayName ?? 'Author'} />
							{/if}
							<AvatarFallback class="text-[10px]">
								{(selectedRevision.updatedByDisplayName ?? selectedRevision.updatedBy ?? '?')[0]?.toUpperCase() ?? '?'}
							</AvatarFallback>
						</Avatar>
						<span class="text-xs text-muted-foreground">{selectedRevision.updatedByDisplayName ?? selectedRevision.updatedBy ?? '—'}</span>
					{/if}
				</div>
				<div class="flex-1 overflow-y-auto rounded border border-border bg-muted/20 p-3 text-sm min-h-[200px]">
					{#if loadingRevision}
						<span class="text-muted-foreground">Loading…</span>
					{:else if selectedRevisionContent !== null}
						<div class="kb-article-content kb-article-content--edra tiptap ProseMirror prose prose-sm max-w-none text-foreground">
							{@html selectedRevisionContentHtml}
						</div>
					{:else}
						<div class="text-muted-foreground text-sm">
							<p>Content not available for preview.</p>
							{#if revisionLoadError}
								<p class="text-destructive mt-1">{revisionLoadError}</p>
							{:else}
								<p class="mt-1">Use Restore to load this version.</p>
							{/if}
						</div>
					{/if}
				</div>
			</div>
		</div>
		<div class="flex justify-end gap-2 pt-2 border-t">
			{#if canEdit && selectedRevision}
				<Button
					variant="default"
					disabled={restoring}
					onclick={() => selectedRevision && restoreRevision(selectedRevision.id)}
				>
					{#if restoring}
						<Loader2 class="h-4 w-4 mr-2 animate-spin" />
					{:else}
						<RotateCcw class="h-4 w-4 mr-2" />
					{/if}
					Restore this version
				</Button>
			{/if}
			<Button variant="outline" onclick={() => { diffOpen = false; selectedRevision = null; selectedRevisionContent = null; revisionLoadError = ''; }}>Close</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>
