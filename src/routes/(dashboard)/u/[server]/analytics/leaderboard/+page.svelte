<script lang="ts">
  import { onMount } from 'svelte';
  import { Page, PageToolbar, PageBody, PageState } from '$lib/components/page';
  import { Badge } from '$lib/components/ui/badge';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Trophy, MessageSquare, Heart, Headphones } from 'lucide-svelte';
  import { RostersIcon } from '$lib/components/icons';
  import * as Table from '$lib/components/ui/table';
  import ResponsiveBrowseSection from '$lib/components/dashboard/ResponsiveBrowseSection.svelte';
  import type { PageData } from './$types';
  import { fetchAndCache } from '$lib/cache/leaderboardCache';

  let { data }: { data: PageData } = $props();
  
  let loading = $state(true);
  let leaderboardData = $state<any>(null);
  let error = $state<string | null>(null);

  const serverId = $derived((data.server as any)?.object_id || data.serverId);

  async function loadLeaderboard() {
    if (!serverId) return;
    
    loading = true;
    error = null;
    try {
      leaderboardData = await fetchAndCache(serverId);
    } catch (e) {
      console.error('Error loading leaderboard:', e);
      error = e instanceof Error ? e.message : 'Failed to load leaderboard';
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    loadLeaderboard();
  });

  function getMemberName(member: any): string {
    return member?.object_name || member?.user_name || 'Unknown';
  }

  function getMemberAvatar(member: any): string | null {
    return member?.avatar_url || null;
  }

  function getMemberInitials(member: any): string {
    const name = getMemberName(member);
    const words = name.split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[words.length - 1][0]).toUpperCase();
    }
    return name[0]?.toUpperCase() || '?';
  }

  function formatNumber(num: number): string {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    }
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  }

  function getRankBadgeVariant(position: number): 'default' | 'secondary' | 'outline' {
    if (position === 1) return 'default';
    if (position <= 3) return 'secondary';
    return 'outline';
  }
</script>

<Page>
  <PageToolbar>
    {#if leaderboardData?.entries?.length}
      <span class="font-medium">{leaderboardData.guildName}</span>
      <span class="text-sm tabular-nums text-muted-foreground">
        {leaderboardData.totalUsers} {leaderboardData.totalUsers === 1 ? 'user' : 'users'} on the board • Last {leaderboardData.retentionWindowDays ?? 30} days
      </span>
    {/if}
  </PageToolbar>

  <PageBody width="full" flush>
    {#if loading}
      <PageState variant="loading" skeleton="table" />
    {:else if error}
      <PageState variant="error" title="Failed to load leaderboard" message={error} onRetry={loadLeaderboard} />
    {:else if leaderboardData && leaderboardData.entries && leaderboardData.entries.length > 0}
      <ResponsiveBrowseSection>
        {#snippet cards()}
          <div class="divide-y divide-border">
            {#each leaderboardData.entries as entry (entry.position)}
              {@const member = entry.member}
              {@const position = entry.position}
              {@const isTopUser = leaderboardData.topUsersForRole && position <= leaderboardData.topUsersForRole}
              <div class="px-4 py-3 {isTopUser ? 'bg-primary/5' : ''}">
                <div class="flex min-w-0 items-center gap-3">
                  <Badge variant={getRankBadgeVariant(position)} class="min-w-[3rem] shrink-0 justify-center text-lg font-bold tabular-nums">
                    #{position}
                  </Badge>
                  <Avatar class="h-12 w-12 shrink-0">
                    {#if getMemberAvatar(member)}
                      <AvatarImage src={getMemberAvatar(member)} alt={getMemberName(member)} />
                    {/if}
                    <AvatarFallback>{getMemberInitials(member)}</AvatarFallback>
                  </Avatar>
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-lg font-semibold">{getMemberName(member)}</div>
                    <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm tabular-nums text-muted-foreground">
                      <div class="flex items-center gap-1">
                        <Trophy class="h-4 w-4 shrink-0" />
                        <span class="font-medium">{entry.score.toFixed(2)}</span>
                        <span class="text-xs">score</span>
                      </div>
                      <div class="flex items-center gap-1">
                        <MessageSquare class="h-4 w-4 shrink-0" />
                        <span>{formatNumber(entry.totalMessages)}</span>
                        <span class="text-xs">msgs</span>
                      </div>
                      <div class="flex items-center gap-1">
                        <Heart class="h-4 w-4 shrink-0" />
                        <span>{formatNumber(entry.totalReactions)}</span>
                        <span class="text-xs">rxns</span>
                      </div>
                      <div class="flex items-center gap-1">
                        <Headphones class="h-4 w-4 shrink-0" />
                        <span>{entry.totalVoiceHours.toFixed(1)}</span>
                        <span class="text-xs">hrs</span>
                      </div>
                      {#if entry.rosterBonusPoints !== undefined && entry.rosterBonusPoints > 0}
                        <div class="flex items-center gap-1">
                          <RostersIcon class="h-4 w-4 shrink-0 text-warning" />
                          <span class="font-medium text-warning">+{entry.rosterBonusPoints.toFixed(1)}</span>
                          <span class="text-xs text-muted-foreground">bonus</span>
                        </div>
                      {/if}
                    </div>
                  </div>
                </div>
              </div>
            {/each}
          </div>
        {/snippet}
        {#snippet table()}
          <div class="[&>div]:overflow-visible">
          <Table.Root>
            <Table.Header class="sticky top-0 z-10 bg-background">
              <Table.Row>
                <Table.Head class="w-16 pl-4">#</Table.Head>
                <Table.Head>Member</Table.Head>
                <Table.Head class="text-right">Score</Table.Head>
                <Table.Head class="hidden text-right lg:table-cell">Messages</Table.Head>
                <Table.Head class="hidden text-right lg:table-cell">Reactions</Table.Head>
                <Table.Head class="text-right">Voice (h)</Table.Head>
                <Table.Head class="hidden pr-4 text-right xl:table-cell">Bonus</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each leaderboardData.entries as entry (entry.position)}
                {@const member = entry.member}
                {@const position = entry.position}
                {@const isTopUser = leaderboardData.topUsersForRole && position <= leaderboardData.topUsersForRole}
                <Table.Row class={isTopUser ? 'bg-primary/5' : undefined}>
                  <Table.Cell class="pl-4 font-semibold">
                    <Badge variant={getRankBadgeVariant(position)} class="min-w-[2.5rem] justify-center tabular-nums">
                      {position}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <div class="flex min-w-0 items-center gap-2">
                      <Avatar class="h-8 w-8 shrink-0">
                        {#if getMemberAvatar(member)}
                          <AvatarImage src={getMemberAvatar(member)} alt={getMemberName(member)} />
                        {/if}
                        <AvatarFallback class="text-xs">{getMemberInitials(member)}</AvatarFallback>
                      </Avatar>
                      <span class="truncate font-medium">{getMemberName(member)}</span>
                    </div>
                  </Table.Cell>
                  <Table.Cell class="text-right font-medium tabular-nums">{entry.score.toFixed(2)}</Table.Cell>
                  <Table.Cell class="hidden text-right tabular-nums lg:table-cell">{formatNumber(entry.totalMessages)}</Table.Cell>
                  <Table.Cell class="hidden text-right tabular-nums lg:table-cell">{formatNumber(entry.totalReactions)}</Table.Cell>
                  <Table.Cell class="text-right tabular-nums">{entry.totalVoiceHours.toFixed(1)}</Table.Cell>
                  <Table.Cell class="hidden pr-4 text-right tabular-nums xl:table-cell">
                    {#if entry.rosterBonusPoints !== undefined && entry.rosterBonusPoints > 0}
                      <span class="font-medium text-warning">+{entry.rosterBonusPoints.toFixed(1)}</span>
                    {:else}
                      <span class="text-muted-foreground">—</span>
                    {/if}
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
          </div>
        {/snippet}
      </ResponsiveBrowseSection>
    {:else}
      <PageState variant="empty" title="No leaderboard data available" />
    {/if}
  </PageBody>
</Page>
