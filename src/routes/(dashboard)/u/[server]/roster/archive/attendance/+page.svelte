<script lang="ts">
  import { Page, PageBody, PageToolbar } from '$lib/components/page';
  import { Button } from '$lib/components/ui/button';
  import { Badge } from '$lib/components/ui/badge';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import * as Tooltip from '$lib/components/ui/tooltip';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const compare = $derived((data as any).compare ?? { rosters: [], members: [], cells: {} });

  const rosters = $derived(Array.isArray(compare.rosters) ? compare.rosters : []);
  const members = $derived(Array.isArray(compare.members) ? compare.members : []);
  const cells = $derived(compare.cells && typeof compare.cells === 'object' ? compare.cells : {});

  let memberProfiles = $state<Record<string, { object_name?: string; user_name?: string; avatar_url?: string }>>({});
  let selectedRosterIds = $state<Set<string>>(new Set());
  let profilesLoadedKey = $state('');

  function formatDate(timestamp: number | null | undefined): string {
    if (timestamp == null) return '';
    const n = Number(timestamp);
    if (!Number.isFinite(n) || n <= 0) return '';
    const ms = n < 1_000_000_000_000 ? n * 1000 : n;
    return new Date(ms).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function rosterHasGriefed(roster: any): boolean {
    const notes = roster?.notes;
    if (!Array.isArray(notes)) return false;
    return notes.some((n: any) => String(n?.label ?? '').toLowerCase() === 'griefed');
  }

  function griefNote(roster: any): any | null {
    const notes = roster?.notes;
    if (!Array.isArray(notes)) return null;
    return notes.find((n: any) => String(n?.label ?? '').toLowerCase() === 'griefed') ?? null;
  }

  function cellStatus(userId: string, rosterId: string): string {
    return cells?.[userId]?.[rosterId]?.status ?? 'none';
  }

  function countsAsAttended(status: string): boolean {
    return status === 'attended' || status === 'crasher' || status === 'wrong-role';
  }

  const filteredMembers = $derived.by(() => {
    if (selectedRosterIds.size === 0) return members;
    return members.filter((member: any) => {
      for (const rosterId of selectedRosterIds) {
        if (!countsAsAttended(cellStatus(member.userId, rosterId))) {
          return false;
        }
      }
      return true;
    });
  });

  function cellLabel(status: string): string {
    switch (status) {
      case 'attended':
        return '✓';
      case 'no-show':
        return '✗';
      case 'crasher':
        return 'C';
      case 'wrong-role':
        return '↔';
      default:
        return '—';
    }
  }

  function cellClass(status: string): string {
    switch (status) {
      case 'attended':
        return 'text-success font-medium';
      case 'no-show':
        return 'text-danger font-medium';
      case 'crasher':
        return 'text-info font-medium';
      case 'wrong-role':
        return 'text-warning font-medium';
      default:
        return 'text-muted-foreground';
    }
  }

  function memberDisplayName(member: any): string {
    const profile = memberProfiles[member.userId];
    return (
      profile?.object_name ||
      profile?.user_name ||
      member.displayName ||
      member.userName ||
      member.userId ||
      'Unknown'
    );
  }

  function memberAvatarUrl(member: any): string | null {
    const profile = memberProfiles[member.userId];
    return profile?.avatar_url || member.avatarUrl || null;
  }

  function memberInitials(member: any): string {
    const name = memberDisplayName(member);
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }

  function toggleRosterFilter(rosterId: string) {
    const next = new Set(selectedRosterIds);
    if (next.has(rosterId)) next.delete(rosterId);
    else next.add(rosterId);
    selectedRosterIds = next;
  }

  function selectAllRosterFilters() {
    selectedRosterIds = new Set(rosters.map((r: any) => r.id));
  }

  function deselectAllRosterFilters() {
    selectedRosterIds = new Set();
  }

  function isRosterFilterActive(rosterId: string): boolean {
    return selectedRosterIds.has(rosterId);
  }

  $effect(() => {
    const userIds = members.map((m: any) => m.userId).filter(Boolean);
    const key = userIds.slice().sort().join(',');
    if (!key || key === profilesLoadedKey) return;

    const missing = userIds.filter(
      (id: string) =>
        !memberProfiles[id] &&
        !members.find((m: any) => m.userId === id && m.avatarUrl)
    );
    if (missing.length === 0) {
      profilesLoadedKey = key;
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/bulk-members', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ serverId, memberIds: missing })
        });
        if (!response.ok || cancelled) return;
        const result = await response.json();
        if (result?.data && !cancelled) {
          memberProfiles = { ...memberProfiles, ...result.data };
          profilesLoadedKey = key;
        }
      } catch (e) {
        console.error('Failed to load member profiles for compare:', e);
      }
    })();

    return () => {
      cancelled = true;
    };
  });
</script>

<svelte:head>
  <title>Attendance compare</title>
</svelte:head>

<Page>
  <PageToolbar>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span class="text-foreground font-medium text-sm">Legend</span>
      <span>✓ attended</span>
      <span>✗ no-show</span>
      <span>C crasher</span>
      <span>↔ wrong channel</span>
      <span class="hidden sm:inline text-border">|</span>
      <span>Click roster columns to filter members who attended those rosters.</span>
    </div>
    {#if selectedRosterIds.size > 0}
      <span class="text-xs text-muted-foreground tabular-nums">
        Showing {filteredMembers.length} of {members.length} members with attendance on
        {selectedRosterIds.size} selected roster{selectedRosterIds.size === 1 ? '' : 's'}.
      </span>
    {/if}
    {#snippet actions()}
      <Button variant="ghost" size="sm" class="h-7 px-2 text-xs" onclick={selectAllRosterFilters}>
        Select all
      </Button>
      <Button variant="ghost" size="sm" class="h-7 px-2 text-xs" onclick={deselectAllRosterFilters}>
        Deselect all
      </Button>
    {/snippet}
  </PageToolbar>

  <PageBody width="full" flush>
    <!-- Native table: Table root wraps in an overflow container which would break the sticky header/column. -->
    <table class="w-full caption-bottom text-sm">
      <TableHeader class="sticky top-0 z-20 bg-background shadow-[0_1px_0_hsl(var(--border))]">
        <TableRow>
          <TableHead class="sticky left-0 z-10 bg-background min-w-[180px]">Member</TableHead>
          {#each rosters as roster (roster.id)}
            {@const griefed = rosterHasGriefed(roster)}
            {@const gn = griefNote(roster)}
            {@const filterActive = isRosterFilterActive(roster.id)}
            <TableHead
              class="{griefed ? 'bg-destructive/10' : ''} min-w-[120px] {filterActive
                ? 'ring-2 ring-inset ring-primary/50 bg-primary/5'
                : ''}"
            >
              <button
                type="button"
                class="w-full text-left rounded-sm px-1 py-0.5 -mx-1 hover:bg-muted/60 transition-colors"
                onclick={() => toggleRosterFilter(roster.id)}
              >
                <Tooltip.Root>
                  <Tooltip.Trigger class="text-left w-full">
                    <div class="font-medium line-clamp-2">{roster.name}</div>
                    <div class="text-xs text-muted-foreground font-normal tabular-nums">
                      {formatDate(roster.startTime)}
                    </div>
                    {#if griefed}
                      <Badge variant="danger" class="mt-1 text-[10px]">Griefed</Badge>
                    {/if}
                  </Tooltip.Trigger>
                  {#if gn}
                    <Tooltip.Content class="max-w-xs">
                      <p class="font-medium">{gn.label}</p>
                      {#if gn.body}
                        <p class="text-xs mt-1">{gn.body}</p>
                      {/if}
                      {#if gn.eventAt}
                        <p class="text-xs mt-1 text-muted-foreground">
                          {new Date(Number(gn.eventAt)).toLocaleString()}
                        </p>
                      {/if}
                    </Tooltip.Content>
                  {:else}
                    <Tooltip.Content>Click to filter by this roster</Tooltip.Content>
                  {/if}
                </Tooltip.Root>
              </button>
            </TableHead>
          {/each}
        </TableRow>
      </TableHeader>
      <TableBody>
        {#if filteredMembers.length === 0}
          <TableRow>
            <TableCell colspan={rosters.length + 1} class="py-8 text-center text-muted-foreground">
              {#if members.length === 0}
                No members found across selected rosters.
              {:else}
                No members match the selected roster filters.
              {/if}
            </TableCell>
          </TableRow>
        {:else}
          {#each filteredMembers as member (member.userId)}
            <TableRow>
              <TableCell class="sticky left-0 z-10 bg-background">
                <div class="flex items-center gap-2 min-w-0">
                  <Avatar class="h-7 w-7 shrink-0">
                    {#if memberAvatarUrl(member)}
                      <AvatarImage src={memberAvatarUrl(member)!} alt={memberDisplayName(member)} />
                    {/if}
                    <AvatarFallback class="text-[10px]">{memberInitials(member)}</AvatarFallback>
                  </Avatar>
                  <span class="font-medium text-sm truncate">{memberDisplayName(member)}</span>
                </div>
              </TableCell>
              {#each rosters as roster (roster.id)}
                {@const status = cellStatus(member.userId, roster.id)}
                <TableCell class={rosterHasGriefed(roster) ? 'bg-destructive/5' : ''}>
                  <span class={cellClass(status)} title={status}>{cellLabel(status)}</span>
                </TableCell>
              {/each}
            </TableRow>
          {/each}
        {/if}
      </TableBody>
    </table>
  </PageBody>
</Page>
