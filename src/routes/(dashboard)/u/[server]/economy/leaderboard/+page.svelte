<script lang="ts">
  import { page } from '$app/stores';
  import { goto, invalidateAll } from '$app/navigation';
  import { onMount } from 'svelte';
  import { Page, PageToolbar, PageBody, PageState } from '$lib/components/page';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Trophy } from 'lucide-svelte';
  import * as Table from '$lib/components/ui/table';
  import type { PageData } from './$types';

  const TYPE_OPTIONS = [
    { value: 'balance', label: 'Balance' },
    { value: 'networth', label: 'Net Worth' },
    { value: 'earned', label: 'Earned' },
    { value: 'spent', label: 'Spent' }
  ] as const;
  const TYPE_LABELS: Record<string, string> = {
    balance: 'Balance',
    networth: 'Net worth',
    earned: 'Earned',
    spent: 'Spent'
  };
  
  let { data }: { data: PageData } = $props();
  
  let leaderboard = $state(data.leaderboard);
  let type = $state(data.type);
  let memberMap = $state<Record<string, any>>({});
  let loading = $state(false);
  let fetching = $state(false);
  let fetchedKeys = $state<Set<string>>(new Set());
  const typeLabel = $derived(TYPE_LABELS[type] ?? 'Value');
  
  // Format currency - convert from cents to dollars
  function formatCurrency(amount: number): string {
    const dollars = amount / 100.0;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(dollars);
  }
  
  // Get member name
  function getMemberName(userId: string): string {
    const member = memberMap[userId];
    return member?.object_name || member?.user_name || `User ${userId.substring(0, 8)}...`;
  }
  
  // Get member avatar
  function getMemberAvatar(userId: string): string | null {
    const member = memberMap[userId];
    return member?.avatar_url || null;
  }
  
  // Get member initials
  function getMemberInitials(userId: string): string {
    const name = getMemberName(userId);
    if (name.startsWith('User ')) {
      return userId.substring(0, 2).toUpperCase();
    }
    const words = name.split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[words.length - 1][0]).toUpperCase();
    }
    return name[0]?.toUpperCase() || '?';
  }
  
  // Fetch member info for all user IDs
  async function fetchMemberInfo() {
    if (!leaderboard?.leaderboard || leaderboard.leaderboard.length === 0) return;
    if (fetching) return; // Prevent concurrent fetches
    
    const userIds = leaderboard.leaderboard.map((entry: any) => entry.userId);
    const leaderboardKey = JSON.stringify(userIds.sort());
    
    // Skip if we already fetched for this exact leaderboard
    if (fetchedKeys.has(leaderboardKey)) return;
    
    // Check if we already have all the member info
    const missingIds = userIds.filter((id: string) => !memberMap[id]);
    if (missingIds.length === 0) {
      fetchedKeys.add(leaderboardKey);
      return;
    }
    
    fetching = true;
    try {
      const response = await fetch('/api/bulk-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serverId: data.serverId,
          memberIds: missingIds
        })
      });
      
      if (response.ok) {
        const result = await response.json();
        if (result?.data) {
          // Update memberMap without creating a new object reference that triggers effects
          Object.assign(memberMap, result.data);
          fetchedKeys.add(leaderboardKey);
        }
      }
    } catch (e) {
      console.error('Failed to fetch member info:', e);
    } finally {
      fetching = false;
    }
  }
  
  async function changeType(newType: string) {
    type = newType;
    loading = true;
    fetchedKeys.clear(); // Clear cache when changing type
    await goto(`/u/${data.serverId}/economy/leaderboard?type=${newType}`, { replaceState: true });
    await invalidateAll();
    loading = false;
  }
  
  // Only update when data actually changes (by comparing the leaderboard content)
  let lastLeaderboardKey = $state<string | null>(null);
  
  $effect(() => {
    if (!data.leaderboard?.leaderboard) return;
    
    const currentKey = JSON.stringify(data.leaderboard.leaderboard.map((e: any) => `${e.userId}:${e.value}`).sort());
    
    // Only update if the content actually changed
    if (currentKey !== lastLeaderboardKey) {
      leaderboard = data.leaderboard;
      type = data.type;
      lastLeaderboardKey = currentKey;
      fetchMemberInfo();
    }
  });
</script>

<svelte:head>
  <title>Economy leaderboard</title>
</svelte:head>

<Page>
  <PageToolbar>
    {#each TYPE_OPTIONS as opt (opt.value)}
      <Button
        size="sm"
        variant={type === opt.value ? 'default' : 'outline'}
        onclick={() => changeType(opt.value)}
        disabled={loading}
      >
        {opt.label}
      </Button>
    {/each}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if loading}
      <PageState variant="loading" skeleton="table" />
    {:else if leaderboard?.leaderboard?.length}
      <div class="[&>div]:overflow-visible">
      <Table.Root>
        <Table.Header class="sticky top-0 z-10 bg-background">
          <Table.Row>
            <Table.Head class="w-24 pl-4">Rank</Table.Head>
            <Table.Head>Member</Table.Head>
            <Table.Head class="w-40 pr-4 text-right">{typeLabel}</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each leaderboard.leaderboard as entry (entry.userId)}
            <Table.Row>
              <Table.Cell class="pl-4 font-medium">
                {#if entry.rank <= 3}
                  <Badge variant={entry.rank === 1 ? 'default' : 'secondary'} class="min-w-[2.75rem] justify-center tabular-nums">
                    <Trophy class="mr-0.5 inline h-3 w-3" />{entry.rank}
                  </Badge>
                {:else}
                  <span class="tabular-nums">{entry.rank}</span>
                {/if}
              </Table.Cell>
              <Table.Cell>
                <div class="flex min-w-0 items-center gap-2">
                  <Avatar class="h-8 w-8 shrink-0">
                    {#if getMemberAvatar(entry.userId)}
                      <AvatarImage src={getMemberAvatar(entry.userId)} alt={getMemberName(entry.userId)} />
                    {/if}
                    <AvatarFallback class="text-xs">{getMemberInitials(entry.userId)}</AvatarFallback>
                  </Avatar>
                  <span class="truncate font-medium">{getMemberName(entry.userId)}</span>
                </div>
              </Table.Cell>
              <Table.Cell class="pr-4 text-right font-medium tabular-nums">{formatCurrency(entry.value)}</Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </Table.Root>
      </div>
    {:else}
      <PageState variant="empty" title="No leaderboard data available" />
    {/if}
  </PageBody>
</Page>
