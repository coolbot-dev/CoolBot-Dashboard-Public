<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { PageData, ActionData } from './$types';
	import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Textarea } from '$lib/components/ui/textarea';
	import { Input } from '$lib/components/ui/input';
	import { Badge } from '$lib/components/ui/badge';
	import { RotateCcw, Save, ChevronDown, ChevronRight, MessageSquare, Cpu, ListChecks } from 'lucide-svelte';
	import { DashboardPageActions, DashboardPageContent } from '$lib/components/dashboard';

	/** Short descriptions for known global prompt keys (bot-wide, used when no DB override). */
	const PROMPT_DESCRIPTIONS: Record<string, string> = {
		analytics: 'Analytics & operations assistant (dashboard chat, rosters, KB, RAG)',
		kb_draft: 'KB article draft generator (uses {query})',
		kb_summarize: 'KB article summarization',
		kb_suggested_tags: 'KB suggested tags',
		kb_article_title: 'KB article title from question',
		summarize_conversation: 'Discord conversation summarization',
		legacy_chat: 'Legacy /chat command',
		legacy_answer: 'Legacy /answer command',
		legacy_code: 'Legacy /code command',
		mention_reply: 'When the bot is @mentioned or replied to',
		default_fallback: 'Fallback when no guild/system prompt is set',
		admin_channel_agent: 'Agent-style intro in admin_tools_channels (Discord); use tools proactively, data-backed answers',
		rag_query_rewrite: 'RAG query rewrite: system prompt for the cheap model that turns vague user messages into a short search query'
	};

	let { data }: { data: PageData } = $props();

	/** Form action result (from ?/updatePrompt or ?/resetPrompt) */
	const formResult = $derived((data as { form?: ActionData })?.form);

	/** Which key is currently expanded for editing */
	let expandedKey = $state<string | null>(null);
	/** Draft content while editing (key -> content) */
	let draftContent = $state<Record<string, string>>({});
	/** Key currently submitting (for loading state) */
	let submittingKey = $state<string | null>(null);
	/** RAG rewrite model id (owner-configured cheap model for vague query rewrite) */
	let ragRewriteModelId = $state<string>(data?.ragRewriteModel ?? '');
	/** Submitting RAG rewrite model form */
	let submittingRagModel = $state(false);
	/** Show the "all scenarios" reference list */
	let showScenarioReference = $state(false);

	$effect(() => {
		const v = data?.ragRewriteModel ?? '';
		if (v !== undefined) ragRewriteModelId = v;
	});

	const prompts = $derived(data?.prompts ?? {});
	const entries = $derived(Object.entries(prompts).sort(([a], [b]) => a.localeCompare(b)));
	const loadError = $derived((data as { loadError?: string })?.loadError);

	function getDescription(key: string): string {
		return PROMPT_DESCRIPTIONS[key] ?? 'Global system prompt';
	}

	function isExpanded(key: string): boolean {
		return expandedKey === key;
	}

	function toggleExpand(key: string) {
		if (expandedKey === key) {
			expandedKey = null;
			return;
		}
		expandedKey = key;
		draftContent[key] = prompts[key] ?? '';
	}

	function getDraft(key: string): string {
		return draftContent[key] ?? prompts[key] ?? '';
	}

	function setDraft(key: string, value: string) {
		draftContent = { ...draftContent, [key]: value };
	}

	function isSubmitting(key: string): boolean {
		return submittingKey === key;
	}
</script>

<svelte:head>
	<title>Global AI Prompts — Owner</title>
</svelte:head>

<DashboardPageContent>
	<Card>
		<CardHeader class="flex flex-row items-start justify-between gap-4 space-y-0">
			<div class="space-y-1">
				<CardTitle class="text-xl">Global AI Prompts</CardTitle>
				<CardDescription>
					Bot-wide system prompts stored in the database. Edits apply everywhere; reset restores the in-code default.
				</CardDescription>
			</div>
			<DashboardPageActions>
				<Button href="/u/owner/dashboard" variant="outline">Back to Owner Dashboard</Button>
			</DashboardPageActions>
		</CardHeader>
	</Card>

	{#if formResult?.error && !formResult?.success}
		<div class="rounded-md bg-destructive/10 text-destructive text-sm px-4 py-2">
			{formResult.error}
		</div>
	{/if}
	{#if formResult?.success}
		<div class="rounded-md bg-green-500/10 text-green-700 dark:text-green-400 text-sm px-4 py-2">
			{formResult.message}
		</div>
	{/if}

	{#if loadError}
		<div class="rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 text-sm px-4 py-2">
			Could not load from bot: {loadError}. Showing default prompt keys – sign in as bot owner and ensure the bot API is reachable, then refresh. You can still edit and save to create overrides.
		</div>
	{/if}

	<Card>
		<CardHeader>
			<CardTitle class="flex items-center gap-2">
				<Cpu class="h-5 w-5" />
				RAG rewrite model
			</CardTitle>
			<CardDescription>
				Cheap model used to rewrite vague user messages into a short search query before RAG. Charged to the guild. Leave empty to use bot default (qwen/qwen3-32b). OpenRouter model id, e.g. qwen/qwen3-32b or openai/gpt-3.5-turbo.
			</CardDescription>
		</CardHeader>
		<CardContent>
			<form
				method="POST"
				action="?/updateRagRewriteModel"
				use:enhance={() => {
					submittingRagModel = true;
					return async ({ result }) => {
						submittingRagModel = false;
						if (result.type === 'success' && result.data?.success) {
							await invalidateAll();
						}
					};
				}}
				class="flex flex-wrap items-end gap-3"
			>
				<div class="flex-1 min-w-[200px] space-y-2">
					<label for="rag-rewrite-model" class="text-sm font-medium">OpenRouter model id</label>
					<Input
						id="rag-rewrite-model"
						name="modelId"
						type="text"
						bind:value={ragRewriteModelId}
						placeholder="qwen/qwen3-32b"
						class="font-mono"
					/>
				</div>
				<Button type="submit" size="default" disabled={submittingRagModel}>
					<Save class="mr-2 h-4 w-4" />
					{submittingRagModel ? 'Saving…' : 'Save'}
				</Button>
			</form>
		</CardContent>
	</Card>

	<Card>
		<CardHeader>
			<CardTitle class="flex items-center gap-2">
				<MessageSquare class="h-5 w-5" />
				Prompts
			</CardTitle>
			<CardDescription>
				All known prompt scenarios are listed below. When the bot API is available, each is prefilled with the current value (saved override or in-code default). Click a prompt to expand and edit. Save writes to the DB; Reset removes the override so the in-code default is used again.
			</CardDescription>
			<Button
				type="button"
				variant="ghost"
				size="sm"
				class="mt-2"
				onclick={() => (showScenarioReference = !showScenarioReference)}
			>
				<ListChecks class="h-4 w-4 mr-2" />
				{showScenarioReference ? 'Hide' : 'Show'} all scenario keys (reference)
			</Button>
		</CardHeader>
		<CardContent class="space-y-2">
			{#if showScenarioReference}
				<div class="rounded-lg border bg-muted/30 p-4 mb-4">
					<h3 class="text-sm font-semibold mb-3">All prompt scenarios</h3>
					<ul class="text-sm space-y-2 max-h-64 overflow-y-auto">
						{#each Object.entries(PROMPT_DESCRIPTIONS).sort(([a], [b]) => a.localeCompare(b)) as [key, desc]}
							<li class="flex gap-2">
								<code class="shrink-0 font-mono text-xs bg-muted px-1.5 py-0.5 rounded">{key}</code>
								<span class="text-muted-foreground">{desc}</span>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
			{#if entries.length === 0}
				<p class="text-sm text-muted-foreground py-6 text-center">No prompts available.</p>
			{:else}
				{#each entries as [key, content]}
					<div class="rounded-lg border bg-card">
						<button
							type="button"
							class="w-full flex items-center gap-2 p-4 text-left hover:bg-muted/50 transition-colors"
							onclick={() => toggleExpand(key)}
						>
							{#if isExpanded(key)}
								<ChevronDown class="h-4 w-4 shrink-0" />
							{:else}
								<ChevronRight class="h-4 w-4 shrink-0" />
							{/if}
							<span class="font-medium">{key}</span>
							<Badge variant="secondary" class="ml-2 text-xs">{getDescription(key)}</Badge>
						</button>

						{#if isExpanded(key)}
							<div class="border-t px-4 pb-4 pt-2 space-y-3">
								<p class="text-xs text-muted-foreground">{getDescription(key)}</p>
								<form
									method="POST"
									action="?/updatePrompt"
									use:enhance={() => {
										submittingKey = key;
										return async ({ result }) => {
											submittingKey = null;
											if (result.type === 'success' && result.data?.success) {
												expandedKey = null;
												await invalidateAll();
											}
										};
									}}
									class="space-y-3"
								>
									<input type="hidden" name="key" value={key} />
									<Textarea
										name="content"
										value={getDraft(key)}
										oninput={(e) => setDraft(key, e.currentTarget.value)}
										rows={12}
										class="font-mono text-sm resize-y min-h-[200px]"
										placeholder="System prompt content..."
									/>
									<div class="flex flex-wrap gap-2">
										<Button type="submit" size="sm" disabled={isSubmitting(key)}>
											<Save class="mr-2 h-3 w-3" />
											{isSubmitting(key) ? 'Saving…' : 'Save to database'}
										</Button>
										<button
											type="submit"
											form="reset-prompt-form-{key.replace(/[^a-z0-9_-]/gi, '-')}"
											disabled={isSubmitting(key)}
											class="inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium border border-input bg-background hover:bg-accent h-9 px-3 disabled:opacity-50"
										>
											<RotateCcw class="h-3 w-3" />
											Reset to default
										</button>
									</div>
								</form>
								<form
									id="reset-prompt-form-{key.replace(/[^a-z0-9_-]/gi, '-')}"
									method="POST"
									action="?/resetPrompt"
									use:enhance={() => {
										submittingKey = key;
										return async ({ result }) => {
											submittingKey = null;
											if (result.type === 'success' && result.data?.success) {
												expandedKey = null;
												await invalidateAll();
											}
										};
									}}
									class="hidden"
									aria-hidden="true"
								>
									<input type="hidden" name="key" value={key} />
									<button type="submit" tabindex="-1">Reset</button>
								</form>
								<p class="text-xs text-muted-foreground">
									Preview: {content.length > 120 ? content.slice(0, 120) + '…' : content || '(empty)'}
								</p>
							</div>
						{/if}
					</div>
				{/each}
			{/if}
		</CardContent>
	</Card>
</DashboardPageContent>
