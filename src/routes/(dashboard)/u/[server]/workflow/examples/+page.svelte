<script lang="ts">
	import { page } from '$app/stores';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Page, PageBody, Panel } from '$lib/components/page';
	import { ArrowRight, Calendar, Database, Download, MessageSquare, Users, Zap } from 'lucide-svelte';

	const exampleModules = import.meta.glob('$lib/workflow/examples/*.json', { eager: true });

	type ExampleMeta = {
		file: string;
		complexity: 'Simple' | 'Intermediate' | 'Advanced';
		icon: string;
		bestFor: string;
		learns: string;
		changeFirst: string[];
		recommended?: boolean;
	};

	const exampleConfig: ExampleMeta[] = [
		{
			file: 'simple-ping.json',
			complexity: 'Simple',
			icon: 'PI',
			bestFor: 'Your first slash command.',
			learns: 'How a command start block connects to a reply.',
			changeFirst: ['Rename the command if `/ping` is already taken in your server.'],
			recommended: true
		},
		{
			file: 'welcome-embed.json',
			complexity: 'Simple',
			icon: 'WE',
			bestFor: 'Learning rich replies and simple personalization.',
			learns: 'How embeds and variables work together.',
			changeFirst: ['Adjust the wording and embed style so it matches your community tone.'],
			recommended: true
		},
		{
			file: 'onboarding-welcome.json',
			complexity: 'Simple',
			icon: 'ON',
			bestFor: 'Member onboarding and welcome automation.',
			learns: 'How a member join workflow can DM a user and notify a channel.',
			changeFirst: ['Replace `{{global.onboarding_channel_id}}` with the channel you actually use.'],
			recommended: true
		},
		{
			file: 'conditional-role.json',
			complexity: 'Intermediate',
			icon: 'CR',
			bestFor: 'Role toggles and simple branching logic.',
			learns: 'How an if block sends people down different paths.',
			changeFirst: ['Confirm that self-serve role changes make sense for your server rules.']
		},
		{
			file: 'variable-example.json',
			complexity: 'Intermediate',
			icon: 'VA',
			bestFor: 'Understanding saved values inside one workflow.',
			learns: 'How set/get variable blocks let you reuse data later in the flow.',
			changeFirst: ['Rename the sample variables so they match the real job your workflow will do.']
		},
		{
			file: 'api-weather.json',
			complexity: 'Intermediate',
			icon: 'AP',
			bestFor: 'Connecting a workflow to an outside service.',
			learns: 'How API requests and JSON parsing feed data into a reply.',
			changeFirst: ['Add your own API key and confirm the request URL matches your provider.']
		},
		{
			file: 'for-loop-example.json',
			complexity: 'Intermediate',
			icon: 'FL',
			bestFor: 'Learning repeated actions over a list.',
			learns: 'How a for-loop processes multiple items in order.',
			changeFirst: ['Replace the sample list with the real values you want to process.']
		},
		{
			file: 'while-loop-example.json',
			complexity: 'Intermediate',
			icon: 'WL',
			bestFor: 'Learning loop-based logic step by step.',
			learns: 'How a variable can control when a loop stops.',
			changeFirst: ['Treat this as a learning example before using loops in live moderation flows.']
		},
		{
			file: 'scheduled-reminder.json',
			complexity: 'Intermediate',
			icon: 'SR',
			bestFor: 'Daily or weekly recurring reminders.',
			learns: 'How scheduled workflows post automatically to a channel.',
			changeFirst: ['Replace `YOUR_CHANNEL_ID` and choose the correct time zone for your server.'],
			recommended: true
		},
		{
			file: 'ticket-intake.json',
			complexity: 'Intermediate',
			icon: 'TK',
			bestFor: 'Staff workflows that open tickets from slash commands.',
			learns: 'How command options and ticket actions work together.',
			changeFirst: ['Set your ticket category global variable before using this in production.'],
			recommended: true
		},
		{
			file: 'member-approval-ticket.json',
			complexity: 'Intermediate',
			icon: 'AT',
			bestFor: 'Join-based approval and review flows.',
			learns: 'How member join workflows can open a ticket and alert a review channel.',
			changeFirst: ['Replace the approval channel and ticket category globals with your real values.']
		},
		{
			file: 'analytics-recap.json',
			complexity: 'Intermediate',
			icon: 'AN',
			bestFor: 'Recurring recap posts for staff or leadership.',
			learns: 'How scheduled workflows can publish data summaries automatically.',
			changeFirst: ['Point the workflow at a recap channel and verify the analytics fields you want to show.']
		},
		{
			file: 'kb-ai-router.json',
			complexity: 'Advanced',
			icon: 'AI',
			bestFor: 'Auto-help flows triggered by message content.',
			learns: 'How message-triggered workflows can nudge people toward the right resource.',
			changeFirst: ['Tune the trigger phrases so the workflow does not fire too often.']
		},
		{
			file: 'complex-example.json',
			complexity: 'Advanced',
			icon: 'CX',
			bestFor: 'Seeing several workflow features in one place.',
			learns: 'How conditions, variables, API calls, and embeds combine in a larger flow.',
			changeFirst: ['Treat this as a reference example and trim it down before adapting it to a real workflow.']
		}
	];

	const workflowTypeLabels: Record<string, string> = {
		SLASH_COMMAND: 'Slash command',
		SCHEDULED: 'Scheduled',
		MESSAGE_CONTENT: 'Message trigger',
		GUILD_MEMBER_JOIN: 'Member join'
	};

	const workflowTypeIcons: Record<string, any> = {
		SLASH_COMMAND: Zap,
		SCHEDULED: Calendar,
		MESSAGE_CONTENT: MessageSquare,
		GUILD_MEMBER_JOIN: Users
	};

	const examples = $state(
		exampleConfig
			.map((config) => {
				const moduleEntry = Object.entries(exampleModules).find(([path]) => path.includes(config.file));
				if (!moduleEntry) {
					console.warn(`Example file not found: ${config.file}`);
					return null;
				}

				const module = moduleEntry[1] as { default: any };
				const data = module.default;

				return {
					...config,
					name: data.name || config.file.replace('.json', ''),
					description: data.description || '',
					data,
					workflowType: data.type || 'SLASH_COMMAND',
					workflowTypeLabel: workflowTypeLabels[data.type] || data.type || 'Workflow'
				};
			})
			.filter((example): example is NonNullable<typeof example> => example !== null)
	);

	const recommendedExamples = $derived.by(() => examples.filter((example) => example.recommended));
	const serverId = $derived($page.params.server);

	function downloadExample(example: (typeof examples)[number]) {
		const json = JSON.stringify(example.data, null, 2);
		const blob = new Blob([json], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `${example.data.name.toLowerCase().replace(/\s+/g, '-')}.json`;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
	}

	function getComplexityVariant(complexity: string): 'success' | 'info' | 'warning' | 'muted' {
		switch (complexity) {
			case 'Simple':
				return 'success';
			case 'Intermediate':
				return 'info';
			case 'Advanced':
				return 'warning';
			default:
				return 'muted';
		}
	}
</script>

<svelte:head>
	<title>Workflow Examples - {serverId}</title>
</svelte:head>

<Page>
	<PageBody width="wide">
		<Panel title="Example library" bodyClass="grid gap-4 p-4 lg:grid-cols-[1.3fr_0.7fr]">
			<div class="grid gap-3 md:grid-cols-2">
				{#each recommendedExamples as example}
					<div class="rounded-lg border bg-muted/30 p-4">
						<div class="mb-2 flex items-center gap-2">
							<div class="flex h-8 w-8 items-center justify-center rounded-full border bg-background text-xs font-semibold">
								{example.icon}
							</div>
							<div class="font-medium">{example.name}</div>
						</div>
						<p class="text-sm text-muted-foreground">{example.bestFor}</p>
					</div>
				{/each}
			</div>

			<div class="rounded-lg border p-4">
				<h3 class="mb-3 font-serif text-base font-semibold">Import checklist</h3>
				<ol class="space-y-2 text-sm text-muted-foreground">
					<li>Download the example JSON you want.</li>
					<li>Import it from the workflows page for server <span class="font-mono text-[0.8125rem]">{serverId}</span>.</li>
					<li>Replace placeholders such as channel IDs, role IDs, global variables, schedules, and API keys.</li>
					<li>Open the editor and read through the flow once before making bigger changes.</li>
					<li>Run a dry run or safe test before using it live in Discord.</li>
				</ol>
			</div>
		</Panel>

		<div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
			{#each examples as example}
				{@const TypeIcon = workflowTypeIcons[example.workflowType] || Database}
				<Panel class="flex h-full flex-col" bodyClass="flex flex-1 flex-col gap-4 p-4">
					<div class="flex items-center gap-3">
						<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-sm font-semibold">
							{example.icon}
						</div>
						<div class="min-w-0">
							<h3 class="truncate text-base font-medium">{example.name}</h3>
							<div class="mt-2 flex flex-wrap gap-2">
								<Badge variant={getComplexityVariant(example.complexity)}>
									{example.complexity}
								</Badge>
								<Badge variant="outline" class="gap-1">
									<TypeIcon class="h-3 w-3" />
									{example.workflowTypeLabel}
								</Badge>
							</div>
						</div>
					</div>
					<p class="text-sm text-muted-foreground">{example.description}</p>

					<div class="space-y-3 text-sm">
						<div>
							<div class="font-medium">Best for</div>
							<p class="text-muted-foreground">{example.bestFor}</p>
						</div>
						<div>
							<div class="font-medium">You'll learn</div>
							<p class="text-muted-foreground">{example.learns}</p>
						</div>
						<div>
							<div class="font-medium">Change this first</div>
							<ul class="mt-2 space-y-2 text-muted-foreground">
								{#each example.changeFirst as item}
									<li class="flex gap-2">
										<ArrowRight class="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />
										<span>{item}</span>
									</li>
								{/each}
							</ul>
						</div>
					</div>

					<div class="mt-auto">
						<Button class="w-full" onclick={() => downloadExample(example)}>
							<Download class="mr-2 h-4 w-4" />
							Download Example
						</Button>
					</div>
				</Panel>
			{/each}
		</div>
	</PageBody>
</Page>