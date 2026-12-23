<script lang="ts">
  import { theme } from '$lib/stores/theme';
  import { Button } from '$lib/components/ui/button';
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
  } from '$lib/components/ui/dropdown-menu';
  import { Palette, Moon, Sun, Circle, Sparkles, Trophy } from 'lucide-svelte';

  let currentTheme = $state<'dark' | 'light' | 'grey' | 'classic' | 'league' | 'custom'>('dark');

  // Subscribe to theme changes
  $effect(() => {
    // Initialize theme if not already set
    theme.init();
    const unsubscribe = theme.subscribe((value) => {
      currentTheme = value;
    });
    return unsubscribe;
  });

  function getThemeIcon(themeName: string) {
    switch (themeName) {
      case 'dark':
        return Moon;
      case 'light':
        return Sun;
      case 'grey':
        return Circle;
      case 'classic':
        return Sparkles;
      case 'league':
        return Trophy;
      default:
        return Palette;
    }
  }

  function getThemeLabel(themeName: string) {
    switch (themeName) {
      case 'dark':
        return 'Dark';
      case 'light':
        return 'Light';
      case 'grey':
        return 'Grey';
      case 'classic':
        return 'Classic';
      case 'league':
        return 'League';
      case 'custom':
        return 'Custom';
      default:
        return 'Theme';
    }
  }

  function selectTheme(themeName: 'dark' | 'light' | 'grey' | 'classic' | 'league' | 'custom') {
    theme.set(themeName);
  }
</script>

<DropdownMenu>
  <DropdownMenuTrigger
    class="h-10 w-10 rounded-md hover:bg-accent hover:text-accent-foreground transition-colors inline-flex items-center justify-center"
    title="Change theme"
  >
    {#if currentTheme === 'dark'}
      <Moon class="h-5 w-5" />
    {:else if currentTheme === 'light'}
      <Sun class="h-5 w-5" />
    {:else if currentTheme === 'grey'}
      <Circle class="h-5 w-5" />
    {:else if currentTheme === 'classic'}
      <Sparkles class="h-5 w-5" />
    {:else if currentTheme === 'league'}
      <Trophy class="h-5 w-5" />
    {:else if currentTheme === 'custom'}
      <Palette class="h-5 w-5" />
    {:else}
      <Palette class="h-5 w-5" />
    {/if}
    <span class="sr-only">Change theme</span>
  </DropdownMenuTrigger>
  <DropdownMenuContent align="end" class="w-48">
    <DropdownMenuLabel>Theme</DropdownMenuLabel>
    <DropdownMenuSeparator />
    <DropdownMenuItem onclick={() => selectTheme('dark')} class="flex items-center gap-2">
      <Moon class="h-4 w-4" />
      <span>Dark</span>
      {#if currentTheme === 'dark'}
        <span class="ml-auto text-xs">✓</span>
      {/if}
    </DropdownMenuItem>
    <DropdownMenuItem onclick={() => selectTheme('light')} class="flex items-center gap-2">
      <Sun class="h-4 w-4" />
      <span>Light</span>
      {#if currentTheme === 'light'}
        <span class="ml-auto text-xs">✓</span>
      {/if}
    </DropdownMenuItem>
    <DropdownMenuItem onclick={() => selectTheme('grey')} class="flex items-center gap-2">
      <Circle class="h-4 w-4" />
      <span>Grey</span>
      {#if currentTheme === 'grey'}
        <span class="ml-auto text-xs">✓</span>
      {/if}
    </DropdownMenuItem>
    <DropdownMenuItem onclick={() => selectTheme('classic')} class="flex items-center gap-2">
      <Sparkles class="h-4 w-4" />
      <span>Classic</span>
      {#if currentTheme === 'classic'}
        <span class="ml-auto text-xs">✓</span>
      {/if}
    </DropdownMenuItem>
    <DropdownMenuItem onclick={() => selectTheme('league')} class="flex items-center gap-2">
      <Trophy class="h-4 w-4" />
      <span>League</span>
      {#if currentTheme === 'league'}
        <span class="ml-auto text-xs">✓</span>
      {/if}
    </DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>

