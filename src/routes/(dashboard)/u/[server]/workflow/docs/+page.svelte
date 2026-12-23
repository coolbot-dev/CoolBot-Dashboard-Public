<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { Page, PageToolbar, PageBody, PageState, Panel } from '$lib/components/page';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Tabs, TabsContent, TabsList, TabsTrigger } from '$lib/components/ui/tabs';
	import {
		ArrowRight,
		Blocks,
		BookOpen,
		Calendar,
		CheckCircle2,
		Database,
		FileText,
		Globe,
		Info,
		MessageSquare,
		Package,
		Shield,
		Users,
		Webhook,
		Zap
	} from 'lucide-svelte';
	import { fetchContextVariables, type VariableCategory } from '$lib/workflow/contextVariableService';
	import { fetchBlockDefinitions } from '$lib/workflow/blocks/blockService';
	import type { BlockDefinition } from '$lib/types/blockDefinition';

	const serverId = $derived($page.params.server);

	let contextVariables = $state<VariableCategory[]>([]);
	let blockDefinitions = $state<BlockDefinition[]>([]);
	let loading = $state(true);

	type FriendlyCard = {
		title: string;
		icon: any;
		description: string;
		whenToUse: string;
		keepInMind: string;
	};

	const workflowStarts: FriendlyCard[] = [
		{
			title: 'Slash Command',
			icon: Zap,
			description: 'Runs when someone uses a slash command like `/ping` or `/ticket-intake`.',
			whenToUse: 'Best for staff tools, self-serve utilities, and actions someone chooses on demand.',
			keepInMind: 'These should usually end with a reply so the person who triggered the workflow gets feedback.'
		},
		{
			title: 'Scheduled',
			icon: Calendar,
			description: 'Runs automatically on a schedule without anyone clicking anything.',
			whenToUse: 'Best for reminders, recurring recaps, timed announcements, and routine posts.',
			keepInMind: 'Use channel messages or DMs here, not interaction replies.'
		},
		{
			title: 'Message Trigger',
			icon: MessageSquare,
			description: 'Runs when a message matches the phrases or rules you choose.',
			whenToUse: 'Best for auto-help, FAQ nudges, lightweight moderation helpers, and keyword routing.',
			keepInMind: 'Start with a small set of trigger phrases so the workflow does not fire too often.'
		},
		{
			title: 'Member Join',
			icon: Users,
			description: 'Runs as soon as a new member joins the server.',
			whenToUse: 'Best for onboarding, welcomes, approval flows, and staff alerts.',
			keepInMind: 'This is one of the easiest places to automate because the user and guild context are already available.'
		},
		{
			title: 'Buttons, Selects, and Modals',
			icon: Webhook,
			description: 'These are follow-up workflows that run after someone clicks a button, uses a menu, or submits a form.',
			whenToUse: 'Best for multi-step interactions, guided forms, and action buttons inside messages.',
			keepInMind: 'You usually create the parent message first. CoolBot links the child workflows when you save.'
		}
	];

	const beginnerSteps = [
		'Pick one trigger first. Decide what should start the workflow before you build the rest.',
		'Create one happy path that works end to end before adding extra branches.',
		'Use the editor sidebar and variable picker instead of memorizing every field name.',
		'Test with a dry run or a safe channel before you enable the workflow for real users.',
		'Only add conditions, loops, API calls, or AI features after the basic version feels reliable.'
	];

	const commonGotchas = [
		'If a person triggered the workflow, make sure they get a reply somewhere in the flow.',
		'Imported examples are templates. You will usually need to replace channel IDs, role IDs, global variable names, schedules, or API keys.',
		'Buttons, select menus, and modals often create linked child workflows. Save first, then edit those follow-up workflows.',
		'Use global variables for shared server settings you want to reuse in multiple workflows.',
		'Keep the first version simple enough that you can explain it out loud in one sentence.'
	];

	const templateExamples = [
		{
			label: 'Member name',
			value: '{{ user.name }}',
			explanation: 'Use the current member or user inside a message.'
		},
		{
			label: 'Server name',
			value: '{{ guild.name }}',
			explanation: 'Pull the current guild name into a reply or post.'
		},
		{
			label: 'Saved server setting',
			value: '{{ global.onboarding_channel_id }}',
			explanation: 'Reference a global variable that stores a reusable ID or setting.'
		},
		{
			label: 'Previous block result',
			value: '{{ create_ticket.ticketNumber }}',
			explanation: 'Reuse something created earlier in the same workflow.'
		}
	];

	const recommendedExamples = [
		{
			name: 'Simple Ping',
			why: 'The quickest way to learn the basic pattern: start block -> action -> reply.'
		},
		{
			name: 'Onboarding Welcome',
			why: 'A great first automation if you want to welcome members automatically.'
		},
		{
			name: 'Scheduled Reminder',
			why: 'A clear example of automatic posts that run without user input.'
		},
		{
			name: 'Ticket Intake',
			why: 'A practical staff workflow that shows command options and a useful follow-up action.'
		}
	];

	onMount(async () => {
		try {
			const [vars, blocks] = await Promise.all([fetchContextVariables(), fetchBlockDefinitions()]);
			contextVariables = vars.categories;
			blockDefinitions = blocks;
		} catch (error) {
			console.error('Failed to load workflow documentation data:', error);
		} finally {
			loading = false;
		}
	});

	const blocksByCategory = $derived.by(() => {
		const grouped = new Map<string, BlockDefinition[]>();

		for (const block of blockDefinitions) {
			if (!grouped.has(block.category)) {
				grouped.set(block.category, []);
			}
			grouped.get(block.category)?.push(block);
		}

		return Array.from(grouped.entries())
			.sort(([left], [right]) => left.localeCompare(right))
			.map(([category, blocks]) => ({
				category,
				blocks: blocks.slice().sort((left, right) => left.label.localeCompare(right.label))
			}));
	});

	const categoryIcons: Record<string, any> = {
		Entry: Zap,
		Discord: MessageSquare,
		Variables: Package,
		'Control Flow': ArrowRight,
		'API & Data': Database,
		User: Users,
		Guild: Users,
		Channel: MessageSquare,
		'User Analytics': FileText,
		'Guild Analytics': FileText,
		Roster: Calendar,
		'Global Variables': Globe
	};

	function getCategoryIcon(categoryName: string) {
		return categoryIcons[categoryName] || Blocks;
	}

	function getCategorySummary(categoryName: string): string {
		switch (categoryName) {
			case 'Entry':
				return 'These blocks decide what event starts the workflow.';
			case 'Discord':
				return 'These are the action blocks most people use first: replies, channel messages, DMs, buttons, polls, and forms.';
			case 'Variables':
				return 'Use these when you want to store data now and reuse it later in the flow.';
			case 'Control Flow':
				return 'These blocks help when the workflow needs branches, loops, or error handling instead of one straight line.';
			case 'API & Data':
				return 'Use these when the workflow needs outside data or raw JSON that should be turned into cleaner fields.';
			case 'Global Variables':
				return 'These are handy for shared settings like channel IDs, role IDs, or repeated snippets of text.';
			default:
				return 'Use these when the workflow needs information from this part of your server context.';
		}
	}
</script>

<svelte:head>
	<title>Workflow Docs - {serverId}</title>
</svelte:head>

<Tabs value="overview" class="h-full min-h-0">
<Page>
	<PageToolbar>
		<TabsList class="h-8">
			<TabsTrigger value="overview">Overview</TabsTrigger>
			<TabsTrigger value="starts">Start Types</TabsTrigger>
			<TabsTrigger value="blocks">Blocks</TabsTrigger>
			<TabsTrigger value="variables">Variables</TabsTrigger>
			<TabsTrigger value="examples">Examples</TabsTrigger>
		</TabsList>
	</PageToolbar>

	<PageBody width="wide">
	{#if loading}
		<PageState variant="loading" skeleton="cards" />
	{:else}
<TabsContent value="overview" class="mt-0 space-y-6">
				<Panel title="How dashboard and CoolBot work together" bodyClass="space-y-4 p-4">
<p class="text-sm text-muted-foreground">The workflow system spans both projects, but each side has a clear job.</p>
<div class="grid gap-4 md:grid-cols-3">
						<div class="rounded-lg border bg-muted/30 p-4">
							<div class="mb-2 flex items-center gap-2 font-medium">
								<Blocks class="h-4 w-4" />
								Build in Dashboard
							</div>
							<p class="text-sm text-muted-foreground">
								Choose a trigger, drag blocks onto the canvas, connect the flow, and fill in your messages or settings.
							</p>
						</div>
						<div class="rounded-lg border bg-muted/30 p-4">
							<div class="mb-2 flex items-center gap-2 font-medium">
								<Shield class="h-4 w-4" />
								Validate and Save
							</div>
							<p class="text-sm text-muted-foreground">
								CoolBot validates the workflow, keeps version history, and links child workflows for components when needed.
							</p>
						</div>
						<div class="rounded-lg border bg-muted/30 p-4">
							<div class="mb-2 flex items-center gap-2 font-medium">
								<Webhook class="h-4 w-4" />
								Run in Discord
							</div>
							<p class="text-sm text-muted-foreground">
								When the trigger happens, CoolBot runs the workflow, respects permissions, and records logs for review.
							</p>
						</div>
					</div>
</Panel>

				<div class="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
					<Panel title="Beginner path" bodyClass="space-y-4 p-4">
<p class="text-sm text-muted-foreground">If you are new to workflows, this order keeps the learning curve gentle.</p>
<div>
							<ol class="space-y-3 text-sm text-muted-foreground">
								{#each beginnerSteps as step, index}
									<li class="flex gap-3">
										<span class="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border text-xs text-foreground">
											{index + 1}
										</span>
										<span>{step}</span>
									</li>
								{/each}
							</ol>
						</div>
</Panel>

					<Panel title="Good first wins" bodyClass="space-y-4 p-4">
<div class="space-y-3 text-sm text-muted-foreground">
							<div class="rounded-lg border bg-muted/30 p-3">
								A simple slash command that replies with plain text or an embed.
							</div>
							<div class="rounded-lg border bg-muted/30 p-3">
								A scheduled reminder that posts to one channel at a predictable time.
							</div>
							<div class="rounded-lg border bg-muted/30 p-3">
								A member join workflow that sends a welcome DM and alerts staff.
							</div>
							<div class="rounded-lg border bg-muted/30 p-3">
								A ticket or approval workflow for moderators or support staff.
							</div>
						</div>
</Panel>
				</div>

				<Panel title="Common mistakes to avoid" bodyClass="space-y-4 p-4">
<div>
						<ul class="space-y-3 text-sm text-muted-foreground">
							{#each commonGotchas as item}
								<li class="flex gap-3">
									<span class="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-primary"></span>
									<span>{item}</span>
								</li>
							{/each}
						</ul>
					</div>
</Panel>
			</TabsContent>

			<TabsContent value="starts" class="mt-0 space-y-6">
				<Panel title="Pick the right trigger first" bodyClass="space-y-4 p-4">
<p class="text-sm text-muted-foreground">Most workflows become easier once you choose the event that should start them.</p>
<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
							{#each workflowStarts as workflowStart}
								<div class="rounded-xl border p-4">
									<div class="mb-3 flex items-center gap-2">
										<workflowStart.icon class="h-4 w-4 text-primary" />
										<h3 class="font-semibold">{workflowStart.title}</h3>
									</div>
								<p class="mb-3 text-sm text-muted-foreground">{workflowStart.description}</p>
								<div class="space-y-2 text-sm">
									<p><span class="font-medium text-foreground">Best for:</span> {workflowStart.whenToUse}</p>
									<p class="text-muted-foreground">
										<span class="font-medium text-foreground">Keep in mind:</span> {workflowStart.keepInMind}
									</p>
								</div>
							</div>
						{/each}
					</div>
</Panel>
			</TabsContent>

			<TabsContent value="blocks" class="mt-0 space-y-6">
				<Panel title="Block categories at a glance" bodyClass="space-y-4 p-4">
<p class="text-sm text-muted-foreground">You do not need to memorize every block. Start with the category that matches the job you want done.</p>
<div class="grid gap-4 lg:grid-cols-2">
						{#each blocksByCategory as group}
							{@const CategoryIcon = getCategoryIcon(group.category)}
							<div class="rounded-xl border p-4">
								<div class="mb-3 flex items-center justify-between gap-3">
									<div class="flex items-center gap-2">
										<CategoryIcon class="h-4 w-4 text-primary" />
										<h3 class="font-semibold">{group.category}</h3>
									</div>
									<Badge variant="secondary">{group.blocks.length} blocks</Badge>
								</div>
								<p class="mb-4 text-sm text-muted-foreground">{getCategorySummary(group.category)}</p>
								<div class="flex flex-wrap gap-2">
									{#each group.blocks.slice(0, 8) as block}
										<Badge variant="outline">{block.label}</Badge>
									{/each}
									{#if group.blocks.length > 8}
										<Badge variant="outline">+{group.blocks.length - 8} more</Badge>
									{/if}
								</div>
							</div>
						{/each}
					</div>
</Panel>
			</TabsContent>

			<TabsContent value="variables" class="mt-0 space-y-6">
				<Panel title="Using dynamic values" bodyClass="space-y-4 p-4">
<p class="text-sm text-muted-foreground">Variables keep your workflows flexible, so one flow can work for real users and real server data.</p>
<div class="space-y-6">
						<div class="rounded-xl border bg-muted/30 p-4">
							<p class="text-sm text-muted-foreground">
								Most text fields support Liquid-style templates. That means a value like
								<code class="mx-1 rounded bg-background px-1.5 py-0.5 text-xs">{'{{ user.name }}'}</code>
								turns into the real member name when the workflow runs.
							</p>
						</div>

						<div class="grid gap-4 md:grid-cols-2">
							{#each templateExamples as example}
								<div class="rounded-xl border p-4">
									<div class="mb-2 font-medium">{example.label}</div>
									<code class="block rounded bg-muted px-3 py-2 text-xs">{example.value}</code>
									<p class="mt-2 text-sm text-muted-foreground">{example.explanation}</p>
								</div>
							{/each}
						</div>
					</div>
</Panel>

				<Panel title="Available variable groups" bodyClass="space-y-4 p-4">
<p class="text-sm text-muted-foreground">Use the variable picker in the editor whenever you can. It is the easiest way to stay accurate.</p>
<div class="grid gap-4 lg:grid-cols-2">
						{#each contextVariables as category}
							<div class="rounded-xl border p-4">
								<div class="mb-2 flex items-center justify-between gap-3">
									<h3 class="font-semibold">{category.name}</h3>
									<Badge variant="secondary">{category.variables.length} values</Badge>
								</div>
								{#if category.description}
									<p class="mb-3 text-sm text-muted-foreground">{category.description}</p>
								{/if}
								<div class="space-y-2">
									{#each category.variables.slice(0, 6) as variable}
										<div class="rounded-lg bg-muted/30 p-3">
											<code class="text-xs">{variable.value}</code>
											{#if variable.description}
												<p class="mt-1 text-sm text-muted-foreground">{variable.description}</p>
											{/if}
										</div>
									{/each}
									{#if category.variables.length > 6}
										<p class="text-sm text-muted-foreground">
											And {category.variables.length - 6} more in this group inside the picker.
										</p>
									{/if}
								</div>
							</div>
						{/each}
					</div>
</Panel>
			</TabsContent>

			<TabsContent value="examples" class="mt-0 space-y-6">
				<Panel title="Best examples to start with" bodyClass="space-y-4 p-4">
<p class="text-sm text-muted-foreground">The example library is the fastest way to learn because you can import a working template and edit it.</p>
<div class="grid gap-4 md:grid-cols-2">
						{#each recommendedExamples as example}
							<div class="rounded-xl border p-4">
								<h3 class="font-semibold">{example.name}</h3>
								<p class="mt-2 text-sm text-muted-foreground">{example.why}</p>
							</div>
						{/each}
					</div>
</Panel>

				<Panel title="After you import an example" bodyClass="space-y-4 p-4">
<div class="space-y-3 text-sm text-muted-foreground">
						<p>Replace placeholder IDs, global variable names, schedules, and any API credentials with your own server values.</p>
						<p>Open the editor and read the flow from left to right before making bigger changes.</p>
						<p>Run a dry run or a safe test before using the workflow live in Discord.</p>
						<div class="pt-2">
							<a href={`/u/${serverId}/workflow/examples`}>
								<Button>Open Example Library</Button>
							</a>
						</div>
					</div>
</Panel>
			</TabsContent>
	{/if}
	</PageBody>
</Page>
</Tabs>
