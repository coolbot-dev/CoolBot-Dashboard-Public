<script lang="ts">
  import { onMount } from 'svelte';
  import { ChevronDown } from 'lucide-svelte';
  import { Button } from '$lib/components/ui/button';
  import { Card, CardContent } from '$lib/components/ui/card';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import type { SiteConfig } from '$lib/config/siteConfig';
  import { DEFAULT_DISCORD_BOT_ID } from '$lib/config/brandConstants';

  let { data }: { data: { site?: SiteConfig } } = $props();
  const site = $derived(data.site);
  const brandName = $derived(site?.brandName ?? 'Cool Bot');
  const siteUrl = $derived(site?.siteUrl ?? 'https://coolbot.dev');
  const ogImageUrl = $derived(site?.ogImageUrl ?? `${siteUrl}/coolbot.png`);
  const description = $derived(`${brandName} gives Discord servers event rosters, activity analytics, visual workflows, and member lifecycle management.`);
  const inviteUrl = $derived(
    import.meta.env.VITE_PUBLIC_BOT_INVITE_URL ||
    `https://discord.com/oauth2/authorize?client_id=${site?.discordBotId ?? DEFAULT_DISCORD_BOT_ID}&permissions=395811352144&scope=bot`
  );

  const tools = [
    {
      id: 'rosters', name: 'Rosters',
      description: 'Create Discord voice channels on demand for each event group, move participants into place, and see who actually showed up.',
      items: [
        'Automatically create voice channels and move participants when an event starts',
        'Add or remove voice groups mid-event and move participants as groups change',
        'Review attendance, no-shows, feedback, and archived voice timelines',
        'Compare attendance across events and see which roles fill up',
        'Run recurring events and coordinate operations across Discord servers'
      ]
    },
    {
      id: 'analytics', name: 'Analytics',
      description: 'See when your Discord community is active, where members spend time, and how participation and retention change.',
      items: [
        'Find peak hours and compare activity across channels and roles',
        'Review a member’s message activity, voice sessions, and engagement history',
        'Rank members with configurable engagement scores',
        'Track retention, spot unusual activity changes, and identify at-risk members',
        'Generate weekly or monthly reports and ask questions about your server data'
      ]
    },
    {
      id: 'workflows', name: 'Workflows',
      description: 'Build Discord automations in a visual editor. Connect events to actions in Discord, CoolBot, or an external API.',
      items: [
        'Create custom slash commands and interactive Discord messages with menus, forms, and polls',
        'Welcome new members, assign roles, and open support tickets',
        'Send scheduled reminders or announcements when a roster starts',
        'Branch on member or server data and reuse results across steps',
        'Pull in external API data or turn server analytics into a scheduled recap'
      ]
    },
    {
      id: 'lifecycle', name: 'Lifecycle',
      description: 'Manage members from application and probation through inactivity and return. Set the rules for moving between stages and which Discord roles follow.',
      items: [
        'Open application tickets when members join and route them for staff review',
        'Set entry requirements for each stage, such as time in the server or staff approval',
        'Promote members automatically and update their Discord roles as they change stages',
        'Mark inactive members and restore their status when they return',
        'Review member history, record staff notes, and make exceptions when needed'
      ]
    }
  ];
  let selectedTool = $state('rosters');
  const activeTool = $derived(tools.find((tool) => tool.id === selectedTool) ?? tools[0]);

  interface FeatureMetadata { name?: string; description?: string; status?: string; }
  interface BotFeature { type: string; name: string; description: string; }
  let features = $state<BotFeature[]>([]);
  let isLoading = $state(true);

  onMount(() => {
    const controller = new AbortController();
    async function loadFeatures() {
      try {
        const response = await fetch('/api/feature-metadata', { signal: controller.signal });
        if (!response.ok) return;
        const result: { metadata?: Record<string, FeatureMetadata> } = await response.json();
        features = Object.entries(result.metadata ?? {})
          .filter(([, feature]) => feature && feature.status !== 'DISABLED')
          .map(([type, feature]) => ({ type, name: feature.name || type, description: feature.description || '' }));
      } catch {
        // Keep the static overview available if the feature service cannot be reached.
      } finally {
        if (!controller.signal.aborted) isLoading = false;
      }
    }
    void loadFeatures();
    return () => controller.abort();
  });
</script>

<svelte:head>
  <title>{brandName} — Discord server management</title>
  <meta name="description" content={description} />
  <link rel="canonical" href={`${siteUrl}/`} />
  <meta property="og:title" content={`${brandName} — Discord server management`} />
  <meta property="og:description" content={description} />
  <meta property="og:image" content={ogImageUrl} />
  <meta property="og:url" content={`${siteUrl}/`} />
  <meta property="og:type" content="website" />
</svelte:head>

<div class="home bg-background text-foreground">
  <div class="container mx-auto px-4">
    <section class="hero grid items-center gap-10 border-b border-border py-12 md:grid-cols-[1fr_auto] md:gap-16 md:py-20" aria-labelledby="hero-title">
      <div class="min-w-0">
        <h1 id="hero-title" class="text-5xl font-bold tracking-tight text-primary sm:text-6xl lg:text-7xl">{brandName}</h1>
        <p class="mt-6 max-w-2xl text-xl font-medium leading-relaxed sm:text-2xl">Event rosters, activity analytics, workflows, and member lifecycle management for Discord.</p>
        <div class="mt-8 flex flex-wrap gap-3">
          <Button size="lg" href={inviteUrl}>Add to Discord</Button>
          <Button size="lg" variant="outline" href="/u/select-server">Open dashboard</Button>
        </div>
        <div class="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <a class="resource-link text-muted-foreground hover:text-foreground" href="/commands">Browse commands</a>
          <a class="resource-link text-muted-foreground hover:text-foreground" href="/kb">Read the docs</a>
        </div>
      </div>
      <img src="/coolbot.png" alt={`${brandName} bot mascot`} width="256" height="256" class="mascot size-40 rounded-lg border border-border object-cover md:size-56 lg:size-64" />
    </section>

    <section class="py-10 md:py-14" aria-label="Server tools">
      <Card class="overflow-hidden shadow-none">
        <div class="flex flex-wrap gap-2 border-b border-border bg-muted/30 p-3" role="group" aria-label="Explore server tools">
          {#each tools as tool}
            <Button
              variant={selectedTool === tool.id ? 'default' : 'ghost'}
              aria-pressed={selectedTool === tool.id}
              aria-controls="tool-overview"
              onclick={() => selectedTool = tool.id}
            >
              {tool.name}
            </Button>
          {/each}
        </div>
        <CardContent id="tool-overview" class="grid gap-6 p-6 md:grid-cols-[1fr_1.3fr] md:gap-12 md:p-8">
          <div aria-live="polite" aria-atomic="true">
            <h2 class="text-xl font-semibold leading-snug">{activeTool.name}</h2>
            <p class="mt-3 max-w-xl text-sm leading-7 text-muted-foreground">{activeTool.description}</p>
          </div>
          <ul class="divide-y divide-border rounded-md border border-border bg-background px-4" aria-label={`${activeTool.name} features`}>
            {#each activeTool.items as item}
              <li class="flex items-center gap-3 py-3 text-sm"><span class="size-1 shrink-0 rounded-full bg-primary" aria-hidden="true"></span>{item}</li>
            {/each}
          </ul>
        </CardContent>
      </Card>

      <details class="catalog mt-6 rounded-lg border border-border">
        <summary class="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-5 py-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
          All available features <ChevronDown class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </summary>
        <div class="border-t border-border p-5" aria-live="polite" aria-busy={isLoading}>
          {#if isLoading}
            <p class="mb-4 text-sm text-muted-foreground">Loading features…</p>
            <div class="grid gap-3 sm:grid-cols-2">{#each Array(4) as _}<Skeleton class="h-10 w-full" />{/each}</div>
          {:else if features.length}
            <dl class="grid gap-x-10 gap-y-6 sm:grid-cols-2">
              {#each features as feature (feature.type)}
                <div><dt class="text-sm font-semibold">{feature.name}</dt>{#if feature.description}<dd class="mt-2 text-sm leading-6 text-muted-foreground">{feature.description}</dd>{/if}</div>
              {/each}
            </dl>
          {:else}
            <p class="text-sm leading-6 text-muted-foreground">The feature list is unavailable right now. <a class="resource-link text-primary" href="/commands">Browse commands</a> or <a class="resource-link text-primary" href="/kb">read the documentation</a>.</p>
          {/if}
        </div>
      </details>
    </section>

    <section class="grid gap-8 border-t border-border py-10 md:grid-cols-[1fr_1.2fr] md:gap-12 md:py-14" aria-labelledby="setup-title">
      <div>
        <h2 id="setup-title" class="text-2xl font-bold tracking-tight">Set up your server</h2>
        <p class="mt-3 max-w-md text-sm leading-7 text-muted-foreground">Add {brandName} to Discord, then sign in to configure your server.</p>
        <Button class="mt-6" href={inviteUrl}>Add to Discord</Button>
      </div>
      <ol class="divide-y divide-border">
        <li class="flex gap-4 pb-5"><span class="step-number">1</span><div><h3 class="text-sm font-semibold">Invite {brandName}</h3><p class="mt-2 text-sm leading-6 text-muted-foreground">Select your server and review the bot’s permissions.</p></div></li>
        <li class="flex gap-4 py-5"><span class="step-number">2</span><div><h3 class="text-sm font-semibold">Sign in with Discord</h3><p class="mt-2 text-sm leading-6 text-muted-foreground">Open the dashboard and choose the server you manage.</p></div></li>
        <li class="flex gap-4 pt-5"><span class="step-number">3</span><div><h3 class="text-sm font-semibold">Configure your features</h3><p class="mt-2 text-sm leading-6 text-muted-foreground">Manage permissions, create rosters, and set up workflows.</p></div></li>
      </ol>
    </section>

    <footer class="flex flex-wrap items-center justify-between gap-5 border-t border-border py-6 text-xs text-muted-foreground">
      <span>{brandName}</span>
      <nav class="flex flex-wrap gap-5" aria-label="Resources">
        <a class="resource-link hover:text-foreground" href="/commands">Commands</a>
        <a class="resource-link hover:text-foreground" href="/kb">Knowledge base</a>
        <a class="resource-link hover:text-foreground" href="/u/select-server">Dashboard</a>
      </nav>
    </footer>
  </div>
</div>

<style>
  :global(html:has(.home)) { overflow-y: scroll; }
  .resource-link { text-underline-offset: 4px; }
  .resource-link:hover { text-decoration: underline; }
  .resource-link:focus-visible { outline: 2px solid hsl(var(--ring)); outline-offset: 4px; border-radius: var(--radius-sm); }
  .step-number { display: grid; place-items: center; flex: 0 0 1.75rem; height: 1.75rem; border: 1px solid hsl(var(--border)); border-radius: var(--radius-md); color: hsl(var(--primary)); background: hsl(var(--muted)); font-size: .75rem; }
  .catalog summary { list-style: none; }
  .catalog summary::-webkit-details-marker { display: none; }
  .catalog[open] summary :global(svg) { transform: rotate(180deg); }
  @media (max-width: 767px) { .mascot { grid-row: 1; } }
</style>
