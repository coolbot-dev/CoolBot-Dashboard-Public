import { json, error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { getApiBearerTokenOrDevFallback } from '$lib/server/runtimeEnv';

const API_BASE_URL = env.API_BASE_URL || 'http://localhost:8080';
const API_BASE_URL_V2 = env.API_BASE_URL_V2 || `${API_BASE_URL}/api/v2`;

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

async function fetchRosterList(url: string) {
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${jwtToken}`
      }
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.error('[Analytics] Failed to fetch rosters:', response.status, errorText);
      return [];
    }

    const data = await response.json().catch(() => null);
    return data?.data?.items || data?.items || [];
  } catch (err) {
    console.error('[Analytics] Error fetching rosters:', err);
    return [];
  }
}

async function fetchRosterDetail(rosterId: string, userId: string) {
  if (!rosterId) return null;

  // Generate JWT token for API authentication
  const { generateApiJWT } = await import('$lib/server/jwt');
  const jwtToken = generateApiJWT(userId);
  
  const detailUrl = `${API_BASE_URL_V2}/rosters/archive/${rosterId}`;
  try {
    const response = await fetch(detailUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${jwtToken}`
      }
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.error('[Analytics] Failed to fetch roster detail:', rosterId, response.status, errorText);
      return null;
    }

    const data = await response.json().catch(() => null);
    return data?.data || data || null;
  } catch (err) {
    console.error('[Analytics] Error fetching roster detail:', rosterId, err);
    return null;
  }
}

export const GET: RequestHandler = async ({ url, locals }) => {
  try {
    const serverId = url.searchParams.get('serverId');
    const tags = url.searchParams.get('tags');
    const timeOfDay = url.searchParams.get('timeOfDay'); // morning, afternoon, evening
    const titleQuery = url.searchParams.get('title');
    
    if (!serverId) {
      console.error('[Analytics] Missing serverId');
      throw error(400, 'serverId is required');
    }

    const session = await locals.getSession();
    if (!session?.user?.id) {
      console.error('[Analytics] No authenticated user found in session');
      throw error(401, 'Not authenticated');
    }
    const userId = session.user.id;

    const archivedUrl = `${API_BASE_URL_V2}/rosters/byguild/archive/${serverId}?page=1&pageSize=200`;

    const archivedRostersRaw = await fetchRosterList(archivedUrl);
    const archivedRosters = archivedRostersRaw.filter((roster: any) => {
      if (roster?.template) {
        return false;
      }
      return true;
    });

    let archivedRosterDetails: Array<{ rosterId: string; detail: any }> = [];
    if (archivedRosters.length > 0) {
      const detailPromises = archivedRosters.map(async (roster: any) => {
        const rosterId = roster?.snowflakeID || roster?.id;
        if (!rosterId) return null;
        const detail = await fetchRosterDetail(String(rosterId), userId);
        return detail ? { rosterId: String(rosterId), detail } : null;
      });

      const detailResults = await Promise.allSettled(detailPromises);
      archivedRosterDetails = detailResults
        .filter((result): result is PromiseFulfilledResult<{ rosterId: string; detail: any } | null> => result.status === 'fulfilled')
        .map(result => result.value)
        .filter((value): value is { rosterId: string; detail: any } => Boolean(value));
    }

    const detailMap = new Map<string, any>();
    for (const entry of archivedRosterDetails) {
      detailMap.set(entry.rosterId, entry.detail);
    }

    const enrichedArchivedRosters = archivedRosters.map((roster: any) => {
      const rosterId = roster?.snowflakeID || roster?.id;
      if (!rosterId) return roster;
      const detail = detailMap.get(String(rosterId));
      if (!detail) return roster;
      return {
        ...roster,
        ...detail
      };
    });
    
    const allRosters = [...enrichedArchivedRosters];

    // Filter based on criteria
    let similarRosters = allRosters;

    // Filter by tags if provided
    if (tags) {
      const tagList = tags.split(',').map(t => t.trim().toLowerCase());
      similarRosters = similarRosters.filter((r: any) => {
        if (!r.tags || r.tags.length === 0) return false;
        return r.tags.some((tag: string) => tagList.includes(tag.toLowerCase()));
      });
    }

    // Fuzzy match by title/name if provided
    if (titleQuery) {
      similarRosters = similarRosters.filter((r: any) => {
        const rosterTitle = (r.name ?? r.title ?? '').toString();
        return rosterTitle ? fuzzyMatch(rosterTitle, titleQuery) : false;
      });
    }

    // Filter by time of day if provided
    if (timeOfDay && similarRosters.length > 0) {
      similarRosters = similarRosters.filter((r: any) => {
        if (!r.startTime) return false;
        const date = new Date(r.startTime * 1000);
        const hour = date.getUTCHours();
        
        if (timeOfDay === 'morning' && hour >= 6 && hour < 12) return true;
        if (timeOfDay === 'afternoon' && hour >= 12 && hour < 18) return true;
        if (timeOfDay === 'evening' && hour >= 18 || hour < 6) return true;
        return false;
      });
    }

    // Calculate metrics
    const totalRosters = similarRosters.length;

    if (totalRosters === 0) {
      return json({
        found: false,
        message: 'No similar rosters found'
      });
    }

    // Average signups
    let totalSignups = 0;
    let rostersWithSignups = 0;
    
    // Attendance rate (only for archived rosters with timeline data)
    let totalAttendance = 0;
    let rostersWithAttendance = 0;

    // Role statistics map
    const roleStats: Record<string, {
      occurrences: number;
      totalMembers: number;
      totalCapacity: number;
    }> = {};

    for (const roster of similarRosters) {
      // Count signups
      if (roster.signedUpCount !== null && roster.signedUpCount !== undefined) {
        totalSignups += roster.signedUpCount;
        rostersWithSignups++;
      }

      // Count attendance (archived only)
      if (roster.archived && roster.attendedCount !== null && roster.attendedCount !== undefined && roster.signedUpCount) {
        const rate = (roster.attendedCount / roster.signedUpCount) * 100;
        totalAttendance += rate;
        rostersWithAttendance++;
      }

      // Collect role statistics (from full roster data)
      if (roster.roles) {
        for (const role of Object.values(roster.roles)) {
          const roleData = role as any;
          if (roleData.id !== 'none' && roleData.roleName) {
            const roleName = roleData.roleName;
            const memberCount = Array.isArray(roleData.memberIDs) ? roleData.memberIDs.length : 0;
            const maxMembers = typeof roleData.maxMembers === 'number'
              ? roleData.maxMembers
              : (roleData.maxMembers ? Number(roleData.maxMembers) : 0);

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
    }

    const avgSignups = rostersWithSignups > 0 ? Math.round(totalSignups / rostersWithSignups) : 0;
    const avgAttendanceRate = rostersWithAttendance > 0 ? Math.round(totalAttendance / rostersWithAttendance) : null;

    // Build role suggestions with expected signups
    const roleSuggestions = Object.entries(roleStats)
      .map(([name, stats]) => {
        const averageSignups = stats.occurrences > 0 ? stats.totalMembers / stats.occurrences : 0;
        const averageCapacityRaw = stats.occurrences > 0 ? stats.totalCapacity / stats.occurrences : 0;
        const averageCapacity = averageCapacityRaw > 0 ? averageCapacityRaw : null;

        return {
          name,
          occurrenceCount: stats.occurrences,
          expectedSignups: Math.round(averageSignups),
          averageSignups,
          averageCapacity
        };
      })
      .sort((a, b) => {
        if (b.averageSignups !== a.averageSignups) {
          return b.averageSignups - a.averageSignups;
        }
        return b.occurrenceCount - a.occurrenceCount;
      })
      .slice(0, 5)
      .map(role => ({
        ...role,
        averageSignups: Number(role.averageSignups.toFixed(2)),
        averageCapacity: role.averageCapacity !== null ? Number(role.averageCapacity.toFixed(2)) : null
      }));

    return json({
      found: true,
      totalSimilarRosters: totalRosters,
      avgSignups,
      avgAttendanceRate,
      roleSuggestions,
      topRoles: roleSuggestions.map(({ name, occurrenceCount }) => ({ name, count: occurrenceCount }))
    });

  } catch (err: any) {
    console.error('[Analytics] Error fetching roster analytics:', err);
    console.error('[Analytics] Error stack:', err.stack);
    // Return graceful error instead of throwing
    return json({
      found: false,
      message: 'Error loading analytics',
      error: err.message
    });
  }
};

