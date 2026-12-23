<script lang="ts">
  import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '$lib/components/ui/card';
  import { Badge } from '$lib/components/ui/badge';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import { TrendingUp, Users, Target } from 'lucide-svelte';
  import { get } from 'svelte/store';
  import { rosterStore } from '$lib/stores/rosterStore';

  interface Props {
    serverId?: string;
    tags?: string[];
    startTime?: string; // datetime-local format
    title?: string;
  }

  interface CachedRosters {
    timestamp: number;
    data: any[];
  }

  const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
  const rosterCache = new Map<string, CachedRosters>();
  const rosterFetchPromises = new Map<string, Promise<any[]>>();

  let { serverId, tags = [], startTime, title }: Props = $props();

  let loading = $state(true);
  let analytics = $state<any>(null);
  let error = $state('');
  let archivedRosters = $state<any[] | null>(null);

  function fuzzyMatch(text: string, pattern: string) {
    const haystack = text.toLowerCase();
    const needle = pattern.toLowerCase();

    if (!needle) return true;
    if (haystack.includes(needle)) return true;

    const words = needle.split(/\s+/).filter(Boolean);
    if (words.length > 1 && words.every(word => haystack.includes(word))) {
      return true;
    }

    let needleIndex = 0;
    for (let i = 0; i < haystack.length; i++) {
      if (haystack[i] === needle[needleIndex]) {
        needleIndex++;
        if (needleIndex === needle.length) {
          return true;
        }
      }
    }

    return false;
  }

  function deriveTimeOfDay(startTimeValue?: string) {
    if (!startTimeValue) return '';

    const date = new Date(startTimeValue);
    if (Number.isNaN(date.getTime())) return '';

    const hour = date.getUTCHours();
    if (hour >= 6 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 18) return 'afternoon';
    return 'evening';
  }

  async function fetchArchivedRosters(server: string): Promise<any[]> {
    if (!server) return [];

    const cached = rosterCache.get(server);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return cached.data;
    }

    let inFlight = rosterFetchPromises.get(server);
    if (!inFlight) {
      inFlight = (async () => {
        await rosterStore.revalidateRosters(server, true, true);
        const current = get(rosterStore);
        const items = (current?.archivedRosters || []).filter((roster: any) => !roster?.template);
        rosterCache.set(server, { timestamp: Date.now(), data: items });
        return items;
      })().catch(error => {
        console.error('[Predictions] Error fetching archived rosters:', error);
        throw error;
      });

      rosterFetchPromises.set(server, inFlight);
    }

    try {
      const rosters = await inFlight;
      return rosters;
    } finally {
      rosterFetchPromises.delete(server);
    }
  }

  function computeAnalytics(rosters: any[], filters: { tags: string[]; title?: string; timeOfDay?: string }) {
    if (!Array.isArray(rosters) || rosters.length === 0) {
      return {
        found: false,
        message: 'No similar rosters found'
      };
    }

    const tagList = (filters.tags || []).map(tag => tag.trim().toLowerCase()).filter(Boolean);
    const titleQuery = filters.title?.trim();
    const timeOfDay = filters.timeOfDay;

    let similarRosters = rosters;
    let hasFilters = tagList.length > 0 || titleQuery || timeOfDay;

    // If there are filters, apply them
    if (tagList.length > 0) {
      similarRosters = similarRosters.filter((roster: any) => {
        if (!roster?.tags || roster.tags.length === 0) return false;
        return roster.tags.some((tag: string) => tagList.includes(tag.toLowerCase()));
      });
    }

    if (titleQuery) {
      similarRosters = similarRosters.filter((roster: any) => {
        const rosterTitle = (roster?.name ?? roster?.title ?? '').toString();
        return rosterTitle ? fuzzyMatch(rosterTitle, titleQuery) : false;
      });
    }

    if (timeOfDay && similarRosters.length > 0) {
      similarRosters = similarRosters.filter((roster: any) => {
        if (!roster?.startTime) return false;
        const date = new Date(roster.startTime * 1000);
        const hour = date.getUTCHours();

        if (timeOfDay === 'morning' && hour >= 6 && hour < 12) return true;
        if (timeOfDay === 'afternoon' && hour >= 12 && hour < 18) return true;
        if (timeOfDay === 'evening' && (hour >= 18 || hour < 6)) return true;
        return false;
      });
    }

    const totalRosters = similarRosters.length;
    
    // If no rosters at all (after any filtering), return not found
    if (totalRosters === 0) {
      return {
        found: false,
        message: hasFilters ? 'No similar rosters found' : 'No archived rosters found'
      };
    }

    let totalSignups = 0;
    let rostersWithSignups = 0;
    let totalAttendance = 0;
    let rostersWithAttendance = 0;

    const roleStats: Record<string, {
      occurrences: number;
      totalMembers: number;
      totalCapacity: number;
    }> = {};

    for (const roster of similarRosters) {
      if (roster?.signedUpCount !== null && roster?.signedUpCount !== undefined) {
        totalSignups += roster.signedUpCount;
        rostersWithSignups++;
      }

      if (roster?.archived && roster?.attendedCount !== null && roster?.attendedCount !== undefined && roster?.signedUpCount) {
        const rate = (roster.attendedCount / roster.signedUpCount) * 100;
        totalAttendance += rate;
        rostersWithAttendance++;
      }

      const roles = roster?.roles;
      if (roles && typeof roles === 'object') {
        for (const role of Object.values(roles)) {
          const roleData = role as any;
          if (!roleData || roleData.id === 'none' || !roleData.roleName) continue;

          const roleName = roleData.roleName;
          const memberCount = Array.isArray(roleData.memberIDs) ? roleData.memberIDs.length : 0;
          const maxMembersRaw = roleData.maxMembers;
          const maxMembers = typeof maxMembersRaw === 'number'
            ? maxMembersRaw
            : (maxMembersRaw ? Number(maxMembersRaw) : 0);

          if (!roleStats[roleName]) {
            roleStats[roleName] = {
              occurrences: 0,
              totalMembers: 0,
              totalCapacity: 0
            };
          }

          roleStats[roleName].occurrences += 1;
          roleStats[roleName].totalMembers += memberCount;
          if (!Number.isNaN(maxMembers)) {
            roleStats[roleName].totalCapacity += maxMembers;
          }
        }
      }
    }

    const avgSignups = rostersWithSignups > 0 ? Math.round(totalSignups / rostersWithSignups) : 0;
    const avgAttendanceRate = rostersWithAttendance > 0 ? Math.round(totalAttendance / rostersWithAttendance) : null;

    const roleSuggestions = Object.entries(roleStats)
      .map(([name, stats]) => {
        const averageSignups = stats.occurrences > 0 ? stats.totalMembers / stats.occurrences : 0;
        const averageCapacityRaw = stats.occurrences > 0 ? stats.totalCapacity / stats.occurrences : 0;
        const averageCapacity = averageCapacityRaw > 0 ? averageCapacityRaw : null;

        return {
          name,
          occurrenceCount: stats.occurrences,
          expectedSignups: Math.round(averageSignups),
          averageSignups: Number(averageSignups.toFixed(2)),
          averageCapacity: averageCapacity !== null ? Number(averageCapacity.toFixed(2)) : null
        };
      })
      .sort((a, b) => {
        if (b.averageSignups !== a.averageSignups) {
          return b.averageSignups - a.averageSignups;
        }
        return b.occurrenceCount - a.occurrenceCount;
      })
      .slice(0, 5);

    return {
      found: true,
      totalSimilarRosters: totalRosters,
      avgSignups,
      avgAttendanceRate,
      roleSuggestions
    };
  }

  // Fetch archived rosters when server changes
  $effect(() => {
    const currentServerId = serverId;
    if (!currentServerId) {
      analytics = null;
      archivedRosters = null;
      loading = false;
      error = '';
      return;
    }

    loading = true;
    error = '';
    archivedRosters = null;
    analytics = null;

    let cancelled = false;

    fetchArchivedRosters(currentServerId)
      .then(rosters => {
        if (cancelled) return;
        archivedRosters = rosters || [];
      })
      .catch(err => {
        if (cancelled) return;
        console.error('[Predictions] Error fetching archived rosters:', err);
        error = 'Failed to load analytics';
        loading = false;
        archivedRosters = [];
      });

    return () => {
      cancelled = true;
    };
  });

  // Recompute analytics when data or filters change
  $effect(() => {
    const rosters = archivedRosters;
    const filterTags = tags;
    const filterTitle = title;
    const timeOfDay = deriveTimeOfDay(startTime);

    if (rosters === null) return; // Still loading

    const result = computeAnalytics(rosters, {
      tags: filterTags,
      title: filterTitle,
      timeOfDay
    });

    analytics = result;
    loading = false;
    error = '';
  });
</script>

<Card class="mb-6">
  <CardHeader>
    <div class="flex items-center gap-2">
      <TrendingUp class="h-4 w-4 text-primary" />
      <CardTitle class="text-base">Predictions</CardTitle>
    </div>
  </CardHeader>
  <CardContent class="pb-4">
    {#if loading}
      <div class="flex flex-col items-center justify-center gap-2 py-8">
        <LoadingSpinner size="small" />
        <p class="text-sm text-muted-foreground">Analyzing similar rosters...</p>
      </div>
    {:else if error}
      <div class="flex flex-col items-center justify-center gap-2 py-8">
        <p class="text-sm text-destructive">Could not load predictions</p>
      </div>
    {:else if analytics && analytics.found}
      <div class="space-y-4">
        <CardDescription class="text-xs">
          Based on {analytics.totalSimilarRosters} similar roster{analytics.totalSimilarRosters > 1 ? 's' : ''}
        </CardDescription>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="rounded-lg border bg-muted/50 p-3 text-center">
            <div class="mb-1.5 flex items-center justify-center gap-1.5 text-muted-foreground">
              <Users class="h-3.5 w-3.5" />
              <div class="text-[10px] font-medium uppercase">Avg. Signups</div>
            </div>
            <div class="text-xl font-bold text-primary">{analytics.avgSignups}</div>
          </div>

          {#if analytics.avgAttendanceRate !== null}
            <div class="rounded-lg border bg-muted/50 p-3 text-center">
              <div class="mb-1.5 flex items-center justify-center gap-1.5 text-muted-foreground">
                <Target class="h-3.5 w-3.5" />
                <div class="text-[10px] font-medium uppercase">Avg. Attendance</div>
              </div>
              <div class="text-xl font-bold text-primary">{analytics.avgAttendanceRate}%</div>
            </div>
          {/if}
        </div>

        {#if analytics.roleSuggestions && analytics.roleSuggestions.length > 0}
          <div class="space-y-2">
            <h4 class="text-xs font-semibold text-foreground">Suggested Roles</h4>
            <div class="space-y-1.5">
              {#each analytics.roleSuggestions as role}
                <div class="rounded-lg border bg-muted/30 p-2">
                  <div class="mb-1 flex items-center justify-between">
                    <span class="text-xs font-semibold text-foreground">{role.name}</span>
                    <Badge variant="secondary" class="text-primary text-[10px]">
                      ~{role.expectedSignups} signup{role.expectedSignups === 1 ? '' : 's'}
                    </Badge>
                  </div>
                  <div class="text-[10px] text-muted-foreground">
                    Seen in {role.occurrenceCount} roster{role.occurrenceCount === 1 ? '' : 's'}
                    {#if role.averageCapacity}
                      · avg slots {Math.round(role.averageCapacity)}
                    {/if}
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    {:else}
      <div class="flex flex-col items-center justify-center gap-2 py-8">
        <p class="text-sm text-muted-foreground">No similar rosters found for predictions</p>
        <p class="text-xs text-muted-foreground">Add tags or create more rosters to see predictions</p>
      </div>
    {/if}
  </CardContent>
</Card>
