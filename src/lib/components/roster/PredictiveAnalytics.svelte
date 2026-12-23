<script lang="ts">
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import { get } from 'svelte/store';
  import { rosterStore } from '$lib/stores/rosterStore';

  interface Props {
    serverId: string;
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
        console.error('Error fetching archived rosters:', error);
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
    if (totalRosters === 0) {
      return {
        found: false,
        message: 'No similar rosters found'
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
      error = 'Missing server ID';
      return;
    }

    loading = true;
    error = '';
    archivedRosters = null;

    let cancelled = false;

    fetchArchivedRosters(currentServerId)
      .then(rosters => {
        if (cancelled) return;
        archivedRosters = rosters;
      })
      .catch(err => {
        if (cancelled) return;
        console.error('Error loading archived rosters for analytics:', err);
        error = 'Failed to load analytics';
        loading = false;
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

    if (!rosters) return;

    const result = computeAnalytics(rosters, {
      tags: filterTags,
      title: filterTitle,
      timeOfDay
    });

    analytics = result;
    loading = false;
    error = result?.found === false && !result?.message ? 'No similar rosters found' : '';
  });
</script>

{#if loading}
  <div class="analytics-container loading">
    <LoadingSpinner size="small" />
    <p>Analyzing similar rosters...</p>
  </div>
{:else if error}
  <div class="analytics-container error">
    <p>Could not load predictions</p>
  </div>
{:else if analytics && analytics.found}
  <div class="analytics-container">
    <h3>Predictions</h3>
    <p class="subtitle">Based on {analytics.totalSimilarRosters} similar roster{analytics.totalSimilarRosters > 1 ? 's' : ''}</p>

    <div class="metrics">
      <div class="metric">
        <div class="metric-label">Avg. Signups</div>
        <div class="metric-value">{analytics.avgSignups}</div>
      </div>

      {#if analytics.avgAttendanceRate !== null}
        <div class="metric">
          <div class="metric-label">Avg. Attendance</div>
          <div class="metric-value">{analytics.avgAttendanceRate}%</div>
        </div>
      {/if}
    </div>

    {#if analytics.roleSuggestions && analytics.roleSuggestions.length > 0}
      <div class="top-roles">
        <h4>Suggested Roles</h4>
        <div class="roles-list">
          {#each analytics.roleSuggestions as role}
            <div class="role-item">
              <div class="role-header">
                <span class="role-name">{role.name}</span>
                <span class="role-expected">
                  ~{role.expectedSignups} signup{role.expectedSignups === 1 ? '' : 's'}
                </span>
              </div>
              <div class="role-meta">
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
  <div class="analytics-container empty">
    <p>No similar rosters found for predictions</p>
    <p class="hint">Add tags or create more rosters to see predictions</p>
  </div>
{/if}

<style>
  .analytics-container {
    background: #2a2a2a;
    border-radius: 8px;
    padding: 1.5rem;
    border: 1px solid #454545;
  }

  .analytics-container.loading,
  .analytics-container.error,
  .analytics-container.empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    padding: 2rem;
    color: #999;
  }

  .analytics-container h3 {
    color: #ffcc4d;
    font-size: 1.1rem;
    margin: 0 0 0.25rem 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .subtitle {
    color: #999;
    font-size: 0.85rem;
    margin: 0 0 1.5rem 0;
  }

  .metrics {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 1rem;
    margin-bottom: 1.5rem;
  }

  .metric {
    background: #353535;
    padding: 1rem;
    border-radius: 6px;
    text-align: center;
  }

  .metric-label {
    color: #999;
    font-size: 0.75rem;
    margin-bottom: 0.5rem;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .metric-value {
    color: #4caf50;
    font-size: 1.5rem;
    font-weight: 700;
  }

  .top-roles {
    background: #1a1a1a;
    padding: 1rem;
    border-radius: 6px;
  }

  .top-roles h4 {
    color: #ffcc4d;
    font-size: 0.9rem;
    margin: 0 0 0.75rem 0;
  }

  .roles-list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .role-item {
    background: #2a2a2a;
    border-radius: 4px;
    padding: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .role-header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }

  .role-name {
    color: #f0f0f0;
    font-size: 0.9rem;
    font-weight: 600;
  }

  .role-expected {
    color: #4caf50;
    font-size: 0.8rem;
    font-weight: 600;
  }

  .role-meta {
    color: #999;
    font-size: 0.75rem;
  }

  .hint {
    color: #666;
    font-size: 0.8rem;
    margin-top: 0;
  }
</style>
