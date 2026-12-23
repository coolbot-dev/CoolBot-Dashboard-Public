<script lang="ts">
  import { DEFAULT_BRAND_NAME } from '$lib/config/brandConstants';
  import Command from '$lib/Command.svelte';
  import { Card, CardContent, CardHeader } from '$lib/components/ui/card';
  import { Button } from '$lib/components/ui/button';
  import { Skeleton } from '$lib/components/ui/skeleton';
  import { Separator } from '$lib/components/ui/separator';
  import { Globe } from 'lucide-svelte';
  import { cn } from '$lib/utils.js';

  let { data } = $props();
  const brandName = $derived(data.site?.brandName ?? DEFAULT_BRAND_NAME);

  let globalCommands = data.json.apiRes;
  let selectedGuild = $state<string | null>(null);
  let guildCommands = $state<any>(null);
  let guilds = $state<any[]>([]);
  let guildsLoading = $state(false);
  let commandsLoading = $state(false);

  $effect(() => {
    if (data.isLoggedIn) {
      loadMutualGuilds();
    }
  });

  async function loadMutualGuilds() {
    guildsLoading = true;
    try {
      const response = await fetch('/api/mutual-guilds');
      if (response.ok) {
        const result = await response.json();
        const guildsData = result.guilds;
        guilds = Array.isArray(guildsData)
          ? guildsData
          : Array.isArray(guildsData?.guilds)
            ? guildsData.guilds
            : [];
      }
    } catch (error) {
      console.error('[Commands] Error loading mutual guilds:', error);
    } finally {
      guildsLoading = false;
    }
  }

  async function selectGuild(guildId: string) {
    if (selectedGuild === guildId) {
      selectedGuild = null;
      guildCommands = null;
      return;
    }
    selectedGuild = guildId;
    commandsLoading = true;
    guildCommands = null;
    try {
      const response = await fetch('/api/guild-commands', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId }),
      });
      if (response.ok) {
        const result = await response.json();
        guildCommands = result.commands;
      }
    } catch (error) {
      console.error('[Commands] Error loading guild commands:', error);
    } finally {
      commandsLoading = false;
    }
  }

  function showGlobal() {
    selectedGuild = null;
    guildCommands = null;
  }

  let displayCommands = $derived.by(() => {
    const commands = selectedGuild && guildCommands ? guildCommands : globalCommands;
    return [...commands].sort((a, b) => {
      const aName = a.catname.toLowerCase();
      const bName = b.catname.toLowerCase();
      if (aName === 'owner') return 1;
      if (bName === 'owner') return -1;
      if (aName === 'guild') return 1;
      if (bName === 'guild') return -1;
      return 0;
    });
  });

  let displayTitle = $derived(
    selectedGuild
      ? guilds.find((g) => g.object_id === selectedGuild)?.object_name ?? 'Guild Commands'
      : 'Global Commands'
  );
</script>

<svelte:head>
  <title>Commands - {brandName}</title>
</svelte:head>

<div class="container mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8 md:flex-row md:gap-10">
  {#if data.isLoggedIn}
    <aside class="w-full shrink-0 md:w-72 lg:w-80">
      <Card class="sticky top-24 border-border">
        <CardHeader class="pb-3">
          <Button
            variant="ghost"
            class={cn(
              'h-auto justify-start gap-3 px-3 py-2.5 text-left',
              !selectedGuild && 'bg-accent text-accent-foreground'
            )}
            onclick={showGlobal}
          >
            <Globe class="size-5 shrink-0 text-muted-foreground" />
            <span class="font-medium">Global Commands</span>
          </Button>
        </CardHeader>
        <Separator />
        <CardContent class="pt-4">
          <h3 class="mb-3 px-3 text-sm font-semibold text-foreground">Your servers</h3>
          {#if guildsLoading}
            <div class="space-y-2">
              {#each Array(3) as _}
                <Skeleton class="h-14 w-full rounded-lg" />
              {/each}
            </div>
          {:else if guilds.length > 0}
            <div class="space-y-1.5">
              {#each guilds as guild}
                <Button
                  variant="ghost"
                  class={cn(
                    'h-auto w-full justify-start gap-3 px-3 py-2.5 text-left',
                    selectedGuild === guild.object_id && 'bg-accent text-accent-foreground'
                  )}
                  onclick={() => selectGuild(guild.object_id)}
                >
                  {#if guild.icon_url}
                    <img
                      src={guild.icon_url}
                      alt=""
                      class="size-10 shrink-0 rounded-full object-cover"
                    />
                  {:else}
                    <div
                      class="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/20 text-sm font-semibold text-foreground"
                    >
                      {guild.object_name.charAt(0).toUpperCase()}
                    </div>
                  {/if}
                  <span class="min-w-0 truncate text-sm font-medium">{guild.object_name}</span>
                </Button>
              {/each}
            </div>
          {:else}
            <p class="px-3 text-sm text-muted-foreground">No mutual servers found.</p>
          {/if}
        </CardContent>
      </Card>
    </aside>
  {/if}

  <div class="min-w-0 flex-1">
    <header class="mb-8">
      <h1 class="text-3xl font-bold tracking-tight text-foreground">{displayTitle}</h1>
      <p class="mt-2 text-muted-foreground">
        {selectedGuild ? 'Server-specific commands' : `Explore all available commands for ${brandName}`}
      </p>
    </header>

    {#if commandsLoading}
      <div class="space-y-8">
        {#each Array(3) as _}
          <div class="space-y-4">
            <Skeleton class="h-7 w-32" />
            <div class="space-y-3">
              {#each Array(4) as __}
                <Skeleton class="h-24 w-full rounded-lg" />
              {/each}
            </div>
          </div>
        {/each}
      </div>
    {:else}
      <div class="space-y-10">
        {#each displayCommands as category}
          <section class="space-y-4">
            <h2 class="text-xl font-semibold text-foreground">{category.catname}</h2>
            <div class="space-y-3">
              {#each category.commands as command}
                <Command {command} />
              {/each}
            </div>
          </section>
        {/each}
      </div>
    {/if}
  </div>
</div>
