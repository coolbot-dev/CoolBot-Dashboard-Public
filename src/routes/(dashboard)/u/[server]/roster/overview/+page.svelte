<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import LoadingSpinner from '$lib/components/ui/LoadingSpinner.svelte';
  import { Page, PageBody, PageState, PageToolbar, Panel } from '$lib/components/page';
  import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';
  import { Badge } from '$lib/components/ui/badge';
  import { Button } from '$lib/components/ui/button';
  import { Avatar, AvatarFallback, AvatarImage } from '$lib/components/ui/avatar';
  import { Tabs, TabsContent, TabsList, TabsTrigger } from '$lib/components/ui/tabs';
  import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '$lib/components/ui/table';
  import { Input } from '$lib/components/ui/input';
  import { rosterStore } from '$lib/stores/rosterStore';
  import { 
    TrendingUp, TrendingDown, Minus, AlertTriangle, Star, 
    Users, BarChart3, Clock, Target, Activity, UserCheck, UserX,
    Calendar, ArrowRight, Zap, TrendingUp as TrendUpIcon, FileText,
    Tag, Image, Repeat, Layers, Hash, MapPin, UserCircle, 
    CheckCircle2, XCircle, PieChart, Search
  } from 'lucide-svelte';
  import type { PageData } from './$types';
  import RosterPageHelpButton from '$lib/components/roster/RosterPageHelpButton.svelte';
  import { ROSTER_TOUR_OVERVIEW_TAB } from '$lib/roster/rosterTourEngine';
  import * as rosterOverviewCache from '$lib/cache/rosterOverviewCache';
  import ResponsiveBrowseSection from '$lib/components/dashboard/ResponsiveBrowseSection.svelte';

  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();

  let isLoading = $state(true);
  let isRefreshing = $state(false);
  let rosters = $state<any[]>([]);
  let error = $state<string | null>(null);
  let userProfiles = $state<Record<string, { object_name?: string; user_name?: string; avatar_url?: string; object_id?: string }>>({});
  let loadingProfiles = $state(false);
  let activeTab = $state('overview');
  let ChartComponent = $state<any>(null);
  let BarChartComponent = $state<any>(null);
  let DoughnutChartComponent = $state<any>(null);

  // Analytics state
  let attendanceRate = $state<number | null>(null);
  let attendanceTrend = $state<'increasing' | 'decreasing' | 'stable' | null>(null);
  let noShowWatchlist = $state<Array<{ userId: string; username: string; avatar: string; noShowRate: number; totalRosters: number; noShows: number }>>([]);
  let rosterFrequency = $state<{ rostersPerWeek: number; rostersPerMonth: number } | null>(null);
  let totalSignedUp = $state<number>(0);
  let totalAttended = $state<number>(0);
  let avgRosterSize = $state<number | null>(null);
  let roleParticipation = $state<Array<{ roleName: string; totalSignups: number; avgSignups: number; occurrences: number }>>([]);
  let peakActivityTimes = $state<Array<{ hour: number; count: number }>>([]);
  let decliningAttendance = $state<Array<{ userId: string; username: string; avatar: string; recentRate: number; overallRate: number; trend: number }>>([]);
  let recentRosters = $state<Array<any>>([]);
  let upcomingRosters = $state<Array<any>>([]);
  
  // Additional analytics
  let organizerStats = $state<Array<{ ownerID: string; ownerName: string; count: number; avgAttendance: number }>>([]);
  let tagFrequency = $state<Array<{ tag: string; count: number }>>([]);
  let vcGroupStats = $state<Array<{ name: string; occurrences: number; totalRoles: number; avgRolesPerRoster: number }>>([]);
  let readyTimeOffsetStats = $state<Array<{ offset: number; count: number }>>([]);
  let recurrenceStats = $state<Array<{ dayOfWeek: string; count: number }>>([]);
  let mediaUsageCount = $state(0);
  let capacityUtilization = $state<Array<{ roleName: string; avgFillRate: number; totalCapacity: number; totalUsed: number }>>([]);
  let tentativeRatio = $state<number | null>(null);
  let leaderAssignments = $state(0);
  let avgRolesPerRoster = $state<number | null>(null);
  let avgVCGroupsPerRoster = $state<number | null>(null);
  let rosterDurationStats = $state<{ avgDaysBetween: number | null; minDaysBetween: number | null; maxDaysBetween: number | null }>({ avgDaysBetween: null, minDaysBetween: null, maxDaysBetween: null });
  let lateStartStats = $state<{ avgLateMinutes: number | null; avgEarlyMinutes: number | null; lateCount: number; onTimeCount: number; earlyCount: number; totalWithData: number }>({ avgLateMinutes: null, avgEarlyMinutes: null, lateCount: 0, onTimeCount: 0, earlyCount: 0, totalWithData: 0 });
  
  // Role search functionality
  let roleSearchTerm = $state('');
  let roleToRostersMap = $state<Map<string, Array<{ roster: any; vcGroupName?: string }>>>(new Map());
  
  // Filtered rosters for searched role
  let searchedRoleRosters = $derived.by(() => {
    if (!roleSearchTerm.trim()) return [];
    const searchLower = roleSearchTerm.trim().toLowerCase();
    // Find exact match or closest match
    const matchingRole = Array.from(roleToRostersMap.keys()).find(roleName => 
      roleName.toLowerCase() === searchLower || roleName.toLowerCase().includes(searchLower)
    );
    if (!matchingRole) return [];
    return roleToRostersMap.get(matchingRole) || [];
  });
  
  // Chart data
  let attendanceTrendData = $state<Record<string, number>>({});
  let roleParticipationChartData = $state<Record<string, number>>({});
  let peakActivityChartData = $state<Record<string, number>>({});
  let attendanceOverTimeData = $state<Record<string, number>>({});
  let attendanceRawNumbersData = $state<Record<string, number>>({});
  
  // Sorted labels for chart
  let sortedAttendanceLabels = $derived.by(() => {
    return Object.keys(attendanceOverTimeData).sort((a, b) => {
      // Sort chronologically if possible
      const dateA = new Date(a.replace(/\s*#\d+$/, ''));
      const dateB = new Date(b.replace(/\s*#\d+$/, ''));
      if (!isNaN(dateA.getTime()) && !isNaN(dateB.getTime())) {
        return dateA.getTime() - dateB.getTime();
      }
      return 0;
    });
  });
  let tagFrequencyChartData = $state<Record<string, number>>({});
  let organizerChartData = $state<Record<string, number>>({});
  let readyTimeOffsetChartData = $state<Record<string, number>>({});
  let capacityUtilizationChartData = $state<Record<string, number>>({});
  let correlationData = $state<{
    bySize: Array<{ sizeRange: string; avgAttendance: number; count: number }>;
    byHour: Array<{ hour: number; avgAttendance: number; count: number }>;
    byDayOfWeek: Array<{ day: string; avgAttendance: number; count: number }>;
    byOrganizer: Array<{ organizer: string; avgAttendance: number; count: number }>;
    byTag: Array<{ tag: string; avgAttendance: number; count: number }>;
    withMedia: { avgAttendance: number; count: number };
    withoutMedia: { avgAttendance: number; count: number };
    recurring: { avgAttendance: number; count: number };
    oneTime: { avgAttendance: number; count: number };
    byLateStart: Array<{ status: string; avgAttendance: number; count: number }>;
  }>({
    bySize: [],
    byHour: [],
    byDayOfWeek: [],
    byOrganizer: [],
    byTag: [],
    withMedia: { avgAttendance: 0, count: 0 },
    withoutMedia: { avgAttendance: 0, count: 0 },
    recurring: { avgAttendance: 0, count: 0 },
    oneTime: { avgAttendance: 0, count: 0 },
    byLateStart: []
  });

  const serverId = $derived((data.server as any)?.object_id || data.serverId);
  const basePath = $derived(`/u/${serverId}/roster`);

  function getRosterId(roster: any): string | null {
    const id = roster?.snowflakeID ?? roster?.object_id ?? roster?.id;
    if (id === undefined || id === null) return null;
    const normalized = String(id).trim();
    return normalized.length > 0 ? normalized : null;
  }

  function normalizeRosterIdentity(roster: any): any {
    if (!roster || typeof roster !== 'object') return roster;
    const normalizedId = getRosterId(roster);
    if (!normalizedId) return roster;

    return {
      ...roster,
      snowflakeID: normalizedId,
      id: roster.id ?? normalizedId,
      object_id: roster.object_id ?? normalizedId
    };
  }

  function applyRosters(nextRosters: any[]) {
    const normalizedRosters = nextRosters.map(normalizeRosterIdentity);
    const sorted = [...normalizedRosters].sort((a, b) => {
      const aTime = a.startTime || Number.MAX_SAFE_INTEGER;
      const bTime = b.startTime || Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });

    rosters = sorted;

    const now = Math.floor(Date.now() / 1000);
    recentRosters = sorted.filter(r => r.startTime && r.startTime < now).slice(-5).reverse();
    upcomingRosters = sorted.filter(r => r.startTime && r.startTime >= now).slice(0, 5);
  }

  async function loadChartComponentsForTab(tab: string) {
    if (tab === 'attendance' && !ChartComponent) {
      const module = await import('$lib/components/charts/Chart.svelte');
      ChartComponent = module.default;
      return;
    }

    if ((tab === 'roles' || tab === 'activity') && (!BarChartComponent || !DoughnutChartComponent)) {
      const [barChartModule, doughnutChartModule] = await Promise.all([
        BarChartComponent ? Promise.resolve(null) : import('$lib/components/charts/BarChart.svelte'),
        DoughnutChartComponent ? Promise.resolve(null) : import('$lib/components/charts/DoughnutChart.svelte')
      ]);

      if (barChartModule?.default) {
        BarChartComponent = barChartModule.default;
      }

      if (doughnutChartModule?.default) {
        DoughnutChartComponent = doughnutChartModule.default;
      }
    }
  }

  function getArchivedFromStore(): any[] {
    const archived = $rosterStore.archivedRosters || [];
    if (!serverId) return archived;

    // Keep compatibility across payload variants while preferring all store data,
    // since rosterStore is already server-scoped for loaded data.
    return archived.filter((r: any) => {
      const rosterServerId =
        r?.guildID ??
        r?.guildId ??
        r?.guild_id ??
        r?.serverId ??
        r?.server_id;

      return !rosterServerId || String(rosterServerId) === String(serverId);
    });
  }

  function hydrateFromAvailableCache(): boolean {
    const memoryCached = serverId ? rosterOverviewCache.get(serverId) : null;
    const storeCached = getArchivedFromStore();
    const baseline = memoryCached?.rosters?.length ? memoryCached.rosters : storeCached;

    if (!baseline?.length) return false;

    applyRosters(baseline);
    if (memoryCached?.userProfiles) {
      userProfiles = memoryCached.userProfiles;
    }
    calculateAnalytics();
    return true;
  }

  async function refreshOverviewInBackground() {
    if (!serverId) return;

    try {
      const hasCreateOrManage = Boolean(data.canCreateRoster || data.canManageRoster);
      await rosterStore.loadRosters(serverId, hasCreateOrManage);
      await rosterStore.revalidateRosters(serverId, hasCreateOrManage, false);

      const archivedRosters = getArchivedFromStore();

      if (archivedRosters.length === 0) {
        applyRosters([]);
        rosterOverviewCache.set(serverId, { rosters: [], userProfiles: {} });
        return;
      }

      const detailedRosters = await Promise.all(
        archivedRosters.map(async (roster: any) => {
          const rosterId = getRosterId(roster);
          if (!rosterId) return roster;
          const detailed = await rosterStore.getArchivedRoster(rosterId, serverId);
          return normalizeRosterIdentity(detailed || roster);
        })
      );

      applyRosters(detailedRosters);
      await loadUserProfiles();
      calculateAnalytics();
      rosterOverviewCache.set(serverId, { rosters: detailedRosters, userProfiles });
      error = null;
    } catch (e) {
      console.error('Error refreshing roster overview data:', e);
      if (rosters.length === 0) {
        error = e instanceof Error ? e.message : 'Failed to load roster data';
      }
    }
  }

  // Load archived rosters data; use cached/store data immediately, then refresh in background.
  async function loadRosterData() {
    if (!serverId) return;

    error = null;
    const hydrated = hydrateFromAvailableCache();
    isLoading = !hydrated;
    isRefreshing = hydrated;

    try {
      await refreshOverviewInBackground();
    } finally {
      isLoading = false;
      isRefreshing = false;
    }
  }

  // Load user profiles from roster payloads (no HTTP dependency)
  async function loadUserProfiles() {
    if (rosters.length === 0) return;
    
    const userIds = new Set<string>();
    rosters.forEach(roster => {
      if (roster.vcGroups) {
        Object.values(roster.vcGroups).forEach((vcGroup: any) => {
          Object.values(vcGroup.roles || {}).forEach((role: any) => {
            if (role.memberIDs && Array.isArray(role.memberIDs)) {
              role.memberIDs.forEach((id: string) => userIds.add(id));
            }
            if (role.subRoles) {
              Object.values(role.subRoles).forEach((subRole: any) => {
                if (subRole.memberIDs && Array.isArray(subRole.memberIDs)) {
                  subRole.memberIDs.forEach((id: string) => userIds.add(id));
                }
              });
            }
          });
        });
      }
      if (roster.voiceTimelines) {
        Object.values(roster.voiceTimelines).forEach((timeline: any) => {
          if (timeline?.events) {
            Object.keys(timeline.events).forEach(userId => userIds.add(userId));
          }
        });
      }
    });

    if (userIds.size === 0) return;

    loadingProfiles = true;
    try {
      const nextProfiles: Record<string, { object_name?: string; user_name?: string; avatar_url?: string; object_id?: string }> = {};
      for (const roster of rosters) {
        const memberMap = roster?.memberMap;
        if (!memberMap || typeof memberMap !== 'object') continue;
        for (const [id, member] of Object.entries(memberMap as Record<string, any>)) {
          if (!userIds.has(id)) continue;
          if (!member || typeof member !== 'object') continue;
          nextProfiles[id] = {
            object_id: id,
            object_name: member.object_name || member.user_name || member.name,
            user_name: member.user_name || member.object_name || member.name,
            avatar_url: member.avatar_url
          };
        }
      }
      userProfiles = { ...userProfiles, ...nextProfiles };
    } finally {
      loadingProfiles = false;
    }
  }

  // Calculate all analytics
  function calculateAnalytics() {
    if (rosters.length === 0) {
      console.warn('[Roster Overview] No rosters to calculate analytics for');
      return;
    }

    // Calculate overall attendance rate
    // Only count confirmed members (not tentative) - tentative members who don't attend are ignored
    let totalConfirmedSignedUp = 0;
    let totalAttendedLocal = 0;
    let rostersWithData = 0;

    rosters.forEach(roster => {
      // Count only confirmed members (memberIDs), not tentative
      let confirmedCount = 0;
      let attendedCount = 0;
      
      if (roster.vcGroups) {
        Object.values(roster.vcGroups).forEach((vcGroup: any) => {
          Object.values(vcGroup.roles || {}).forEach((role: any) => {
            // Count confirmed members
            confirmedCount += role.memberIDs?.length || 0;
            
            // Count sub-role confirmed members
            if (role.subRoles) {
              Object.values(role.subRoles).forEach((subRole: any) => {
                confirmedCount += subRole.memberIDs?.length || 0;
              });
            }
          });
        });
      }
      
      // Count attended members from voiceTimelines
      const attendedSet = new Set<string>();
      if (roster.voiceTimelines) {
        Object.values(roster.voiceTimelines).forEach((timeline: any) => {
          if (timeline?.events) {
            Object.keys(timeline.events).forEach(userId => {
              attendedSet.add(userId);
            });
          }
        });
      }
      attendedCount = attendedSet.size;
      
      if (confirmedCount > 0) {
        totalConfirmedSignedUp += confirmedCount;
        totalAttendedLocal += attendedCount;
        rostersWithData++;
      }
    });

    // Store raw numbers for display
    totalSignedUp = totalConfirmedSignedUp;
    totalAttended = totalAttendedLocal;

    attendanceRate = rostersWithData > 0 ? Math.round((totalAttendedLocal / totalConfirmedSignedUp) * 100) : null;

    // Calculate attendance trend
    const rostersForTrend = rosters.filter(r => r.startTime).sort((a, b) => (a.startTime || 0) - (b.startTime || 0));
    if (rostersForTrend.length >= 4) {
      const midpoint = Math.floor(rostersForTrend.length / 2);
      const firstHalf = rostersForTrend.slice(0, midpoint);
      const secondHalf = rostersForTrend.slice(midpoint);

      let firstHalfSignedUp = 0;
      let firstHalfAttended = 0;
      let secondHalfSignedUp = 0;
      let secondHalfAttended = 0;

      firstHalf.forEach(roster => {
        // Count only confirmed members
        let confirmedCount = 0;
        let attendedCount = 0;
        
        if (roster.vcGroups) {
          Object.values(roster.vcGroups).forEach((vcGroup: any) => {
            Object.values(vcGroup.roles || {}).forEach((role: any) => {
              confirmedCount += role.memberIDs?.length || 0;
              if (role.subRoles) {
                Object.values(role.subRoles).forEach((subRole: any) => {
                  confirmedCount += subRole.memberIDs?.length || 0;
                });
              }
            });
          });
        }
        
        const attendedSet = new Set<string>();
        if (roster.voiceTimelines) {
          Object.values(roster.voiceTimelines).forEach((timeline: any) => {
            if (timeline?.events) {
              Object.keys(timeline.events).forEach(userId => {
                attendedSet.add(userId);
              });
            }
          });
        }
        attendedCount = attendedSet.size;
        
        if (confirmedCount > 0) {
          firstHalfSignedUp += confirmedCount;
          firstHalfAttended += attendedCount;
        }
      });

      secondHalf.forEach(roster => {
        // Count only confirmed members
        let confirmedCount = 0;
        let attendedCount = 0;
        
        if (roster.vcGroups) {
          Object.values(roster.vcGroups).forEach((vcGroup: any) => {
            Object.values(vcGroup.roles || {}).forEach((role: any) => {
              confirmedCount += role.memberIDs?.length || 0;
              if (role.subRoles) {
                Object.values(role.subRoles).forEach((subRole: any) => {
                  confirmedCount += subRole.memberIDs?.length || 0;
                });
              }
            });
          });
        }
        
        const attendedSet = new Set<string>();
        if (roster.voiceTimelines) {
          Object.values(roster.voiceTimelines).forEach((timeline: any) => {
            if (timeline?.events) {
              Object.keys(timeline.events).forEach(userId => {
                attendedSet.add(userId);
              });
            }
          });
        }
        attendedCount = attendedSet.size;
        
        if (confirmedCount > 0) {
          secondHalfSignedUp += confirmedCount;
          secondHalfAttended += attendedCount;
        }
      });

      const firstHalfRate = firstHalfSignedUp > 0 ? (firstHalfAttended / firstHalfSignedUp) * 100 : 0;
      const secondHalfRate = secondHalfSignedUp > 0 ? (secondHalfAttended / secondHalfSignedUp) * 100 : 0;

      const diff = secondHalfRate - firstHalfRate;
      if (Math.abs(diff) < 2) {
        attendanceTrend = 'stable';
      } else if (diff > 0) {
        attendanceTrend = 'increasing';
      } else {
        attendanceTrend = 'decreasing';
      }
    }

    // Calculate user attendance statistics
    const userStats = new Map<string, {
      userId: string;
      username: string;
      avatar: string;
      signedUp: number;
      attended: number;
      noShows: number;
      recentSignedUp: number;
      recentAttended: number;
    }>();

    const rostersSortedByDate = rosters.filter(r => r.startTime).sort((a, b) => (a.startTime || 0) - (b.startTime || 0));
    const recentCutoff = Math.floor(rostersSortedByDate.length * 0.7);
    const recentRostersForStats = rostersSortedByDate.slice(recentCutoff);

    const rosterAttendedMembers = new Map<string, Set<string>>();
    rosters.forEach(roster => {
      const attendedSet = new Set<string>();
      if (roster.voiceTimelines) {
        Object.values(roster.voiceTimelines).forEach((timeline: any) => {
          if (timeline?.events) {
            Object.keys(timeline.events).forEach(userId => {
              attendedSet.add(userId);
            });
          }
        });
      }
      const rosterId = getRosterId(roster);
      if (rosterId) {
        rosterAttendedMembers.set(rosterId, attendedSet);
      }
    });

    rosters.forEach(roster => {
      // Skip if roster doesn't have vcGroups
      if (!roster.vcGroups) return;

      const isRecent = recentRostersForStats.includes(roster);
      const rosterId = getRosterId(roster);
      if (!rosterId) return;
      const attendedMembers = rosterAttendedMembers.get(rosterId) || new Set<string>();

      // Only track confirmed members (memberIDs) - ignore tentative members who didn't attend
      // Tentative members who DO attend will be counted in attendedMembers from voiceTimelines
      if (roster.vcGroups) {
        Object.values(roster.vcGroups).forEach((vcGroup: any) => {
          Object.values(vcGroup.roles || {}).forEach((role: any) => {
            // Only process confirmed members (memberIDs)
            if (role.memberIDs && Array.isArray(role.memberIDs)) {
              role.memberIDs.forEach((memberId: string) => {
                if (!userStats.has(memberId)) {
                  const profile = userProfiles[memberId];
                  let username = `User ${memberId.slice(0, 8)}`;
                  let avatar = '';
                  
                  if (profile) {
                    username = profile.object_name || profile.user_name || username;
                    avatar = profile.avatar_url || '';
                  } else {
                    if (roster.voiceTimelines) {
                      for (const timeline of Object.values(roster.voiceTimelines)) {
                        const timelineEvents = (timeline as any)?.events?.[memberId];
                        if (Array.isArray(timelineEvents) && timelineEvents.length > 0) {
                          const latestEvent = timelineEvents[timelineEvents.length - 1];
                          if (latestEvent?.username) {
                            username = latestEvent.username;
                            avatar = latestEvent.avatar || '';
                            break;
                          }
                        }
                      }
                    }
                  }

                  userStats.set(memberId, {
                    userId: memberId,
                    username,
                    avatar,
                    signedUp: 0,
                    attended: 0,
                    noShows: 0,
                    recentSignedUp: 0,
                    recentAttended: 0,
                  });
                }

                const stats = userStats.get(memberId)!;
                stats.signedUp++;
                if (isRecent) stats.recentSignedUp++;

                if (attendedMembers.has(memberId)) {
                  stats.attended++;
                  if (isRecent) stats.recentAttended++;
                } else {
                  stats.noShows++;
                }
              });
            }
            
            // Process sub-role confirmed members
            if (role.subRoles) {
              Object.values(role.subRoles).forEach((subRole: any) => {
                if (subRole.memberIDs && Array.isArray(subRole.memberIDs)) {
                  subRole.memberIDs.forEach((memberId: string) => {
                    if (!userStats.has(memberId)) {
                      const profile = userProfiles[memberId];
                      let username = `User ${memberId.slice(0, 8)}`;
                      let avatar = '';
                      
                      if (profile) {
                        username = profile.object_name || profile.user_name || username;
                        avatar = profile.avatar_url || '';
                      }

                      userStats.set(memberId, {
                        userId: memberId,
                        username,
                        avatar,
                        signedUp: 0,
                        attended: 0,
                        noShows: 0,
                        recentSignedUp: 0,
                        recentAttended: 0,
                      });
                    }

                    const stats = userStats.get(memberId)!;
                    stats.signedUp++;
                    if (isRecent) stats.recentSignedUp++;

                    if (attendedMembers.has(memberId)) {
                      stats.attended++;
                      if (isRecent) stats.recentAttended++;
                    } else {
                      stats.noShows++;
                    }
                  });
                }
              });
            }
          });
        });
      }
    });

    // Build no show watchlist
    noShowWatchlist = Array.from(userStats.values())
      .filter(user => user.signedUp >= 3 && (user.noShows / user.signedUp) > 0.3)
      .map(user => ({
        userId: user.userId,
        username: user.username,
        avatar: user.avatar,
        noShowRate: Math.round((user.noShows / user.signedUp) * 100),
        totalRosters: user.signedUp,
        noShows: user.noShows,
      }))
        .sort((a, b) => {
          if (b.noShows !== a.noShows) {
            return b.noShows - a.noShows;
          }
          return b.totalRosters - a.totalRosters;
        });

    // Calculate declining attendance
    decliningAttendance = Array.from(userStats.values())
      .filter(user => {
        if (user.recentSignedUp < 2 || user.signedUp < 5) return false;
        const overallRate = (user.attended / user.signedUp) * 100;
        const recentRate = (user.recentAttended / user.recentSignedUp) * 100;
        return recentRate < overallRate - 15;
      })
      .map(user => {
        const overallRate = (user.attended / user.signedUp) * 100;
        const recentRate = (user.recentAttended / user.recentSignedUp) * 100;
        return {
          userId: user.userId,
          username: user.username,
          avatar: user.avatar,
          recentRate: Math.round(recentRate),
          overallRate: Math.round(overallRate),
          trend: Math.round(recentRate - overallRate),
        };
      })
      .sort((a, b) => a.trend - b.trend);

    // Calculate roster frequency
    const rostersWithDates = rosters.filter(r => r.startTime).sort((a, b) => (a.startTime || 0) - (b.startTime || 0));
    if (rostersWithDates.length > 1) {
      const firstRosterTime = rostersWithDates[0].startTime;
      const lastRosterTime = rostersWithDates[rostersWithDates.length - 1].startTime;
      const timeSpanDays = (lastRosterTime - firstRosterTime) / (60 * 60 * 24);
      
      if (timeSpanDays > 0) {
        rosterFrequency = {
          rostersPerWeek: Math.round((rostersWithDates.length / timeSpanDays) * 7 * 10) / 10,
          rostersPerMonth: Math.round((rostersWithDates.length / timeSpanDays) * 30 * 10) / 10,
        };
      }
    }

    // Calculate average roster size (from vcGroups, not list API fields)
    let totalSize = 0;
    let sizeCount = 0;
    rosters.forEach(roster => {
      const { signedUp } = getRosterSignedUpAndAttended(roster);
      if (signedUp > 0) {
        totalSize += signedUp;
        sizeCount++;
      }
    });
    avgRosterSize = sizeCount > 0 ? Math.round(totalSize / sizeCount) : null;

    // Calculate role participation
    const roleStats = new Map<string, { totalSignups: number; occurrences: number }>();
    rosters.forEach(roster => {
      // Use vcGroups (primary) or fall back to roles (deprecated)
      if (roster.vcGroups) {
        Object.values(roster.vcGroups).forEach((vcGroup: any) => {
          Object.values(vcGroup.roles || {}).forEach((role: any) => {
            if (!role.roleName) return;
            const memberCount = role.memberIDs?.length || 0;
            // Count sub-role members too
            const subRoleCount = role.subRoles ? Object.values(role.subRoles).reduce((sum: number, subRole: any) => {
              return sum + (subRole.memberIDs?.length || 0);
            }, 0) : 0;
            const totalCount = memberCount + subRoleCount;
            
            if (!roleStats.has(role.roleName)) {
              roleStats.set(role.roleName, { totalSignups: 0, occurrences: 0 });
            }
            const stats = roleStats.get(role.roleName)!;
            stats.totalSignups += totalCount;
            stats.occurrences++;
          });
        });
      }
    });

    // Build role to rosters mapping
    roleToRostersMap = new Map();
    rosters.forEach(roster => {
      if (roster.vcGroups) {
        Object.entries(roster.vcGroups).forEach(([vcGroupName, vcGroup]: [string, any]) => {
          if (vcGroup.roles) {
            Object.values(vcGroup.roles).forEach((role: any) => {
              const roleName = role.roleName;
              if (!roleToRostersMap.has(roleName)) {
                roleToRostersMap.set(roleName, []);
              }
              const rosterList = roleToRostersMap.get(roleName)!;
              // Check if this roster is already in the list for this role
              if (!rosterList.find(r => getRosterId(r.roster) === getRosterId(roster))) {
                rosterList.push({ roster, vcGroupName });
              }
            });
            // Also check subRoles
            Object.values(vcGroup.roles).forEach((role: any) => {
              if (role.subRoles) {
                Object.values(role.subRoles).forEach((subRole: any) => {
                  const roleName = subRole.roleName;
                  if (!roleToRostersMap.has(roleName)) {
                    roleToRostersMap.set(roleName, []);
                  }
                  const rosterList = roleToRostersMap.get(roleName)!;
                  if (!rosterList.find(r => getRosterId(r.roster) === getRosterId(roster))) {
                    rosterList.push({ roster, vcGroupName });
                  }
                });
              }
            });
          }
        });
      }
    });

    roleParticipation = Array.from(roleStats.entries())
      .map(([roleName, stats]) => ({
        roleName,
        totalSignups: stats.totalSignups,
        avgSignups: Math.round((stats.totalSignups / stats.occurrences) * 10) / 10,
        occurrences: stats.occurrences,
      }))
      .sort((a, b) => b.totalSignups - a.totalSignups)
      .slice(0, 10);

    // Calculate peak activity times
    const hourCounts = new Map<number, number>();
    rosters.forEach(roster => {
      if (!roster.startTime) return;
      const date = new Date(roster.startTime * 1000);
      const hour = date.getHours();
      hourCounts.set(hour, (hourCounts.get(hour) || 0) + 1);
    });

    peakActivityTimes = Array.from(hourCounts.entries())
      .map(([hour, count]) => ({ hour, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Prepare chart data - only count confirmed members
    const attendanceByDate: Array<{ date: number; rate: number; attended: number; label: string }> = [];
    rostersForTrend.forEach(roster => {
      if (!roster.startTime) return;
      
      // Count only confirmed members
      let confirmedCount = 0;
      let attendedCount = 0;
      
      if (roster.vcGroups) {
        Object.values(roster.vcGroups).forEach((vcGroup: any) => {
          Object.values(vcGroup.roles || {}).forEach((role: any) => {
            confirmedCount += role.memberIDs?.length || 0;
            if (role.subRoles) {
              Object.values(role.subRoles).forEach((subRole: any) => {
                confirmedCount += subRole.memberIDs?.length || 0;
              });
            }
          });
        });
      }
      
      const attendedSet = new Set<string>();
      if (roster.voiceTimelines) {
        Object.values(roster.voiceTimelines).forEach((timeline: any) => {
          if (timeline?.events) {
            Object.keys(timeline.events).forEach(userId => {
              attendedSet.add(userId);
            });
          }
        });
      }
      attendedCount = attendedSet.size;
      
      if (confirmedCount > 0) {
        const date = new Date(roster.startTime * 1000);
        const attendanceRate = Math.round((attendedCount / confirmedCount) * 100);
        const dateLabel = date.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
        });
        attendanceByDate.push({
          date: roster.startTime,
          rate: attendanceRate,
          attended: attendedCount,
          label: dateLabel
        });
      }
    });
    
    attendanceOverTimeData = {};
    attendanceRawNumbersData = {};
    attendanceByDate
      .sort((a, b) => a.date - b.date)
      .forEach((item, index) => {
        let label = item.label;
        let counter = 1;
        while (attendanceOverTimeData[label] !== undefined) {
          label = `${item.label} #${counter}`;
          counter++;
        }
        attendanceOverTimeData[label] = item.rate;
        attendanceRawNumbersData[label] = item.attended;
      });

    roleParticipationChartData = {};
    roleParticipation.slice(0, 10).forEach(role => {
      roleParticipationChartData[role.roleName] = role.totalSignups;
    });

    peakActivityChartData = {};
    Array.from(hourCounts.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([hour, count]) => {
        peakActivityChartData[formatHour(hour)] = count;
      });

    // Calculate late start statistics
    // Find the oldest event in voiceTimelines (actual start time) and compare to scheduled startTime
    let totalLateMinutes = 0;
    let totalEarlyMinutes = 0;
    let lateCount = 0;
    let onTimeCount = 0;
    let earlyCount = 0;
    let totalWithData = 0;
    let rostersWithTimelines = 0;
    let rostersWithoutTimelines = 0;

    rosters.forEach(roster => {
      if (!roster.startTime) return;
      
      // Find the oldest event timestamp in voiceTimelines
      // Structure: voiceTimelines is Map<String, VCTimelineChannel>
      // VCTimelineChannel.events is Map<String, List<VCTimelineEvent>>
      // VCTimelineEvent.timestamp is String (ZonedDateTime.toString())
      let oldestEventTime: number | null = null;
      let eventCount = 0;
      
      if (roster.voiceTimelines && Object.keys(roster.voiceTimelines).length > 0) {
        rostersWithTimelines++;
        Object.values(roster.voiceTimelines).forEach((timeline: any) => {
          if (timeline?.events) {
            // events is Map<String, List<VCTimelineEvent>> where key is userId
            Object.values(timeline.events).forEach((userEvents: any) => {
              if (Array.isArray(userEvents)) {
                userEvents.forEach((event: any) => {
                  eventCount++;
                  // VCTimelineEvent has timestamp as String (ZonedDateTime.toString())
                  // Check multiple possible field names
                  const timestampStr = event.timestamp || event.time || event.date;
                  
                  if (timestampStr) {
                    try {
                      // Parse ZonedDateTime string (ISO-8601 format with timezone)
                      // Format: "2025-12-14T09:06:10.164802200-05:00[America/New_York]"
                      // JavaScript Date can't parse the [timezone] part, so remove it
                      let cleanTimestamp = timestampStr;
                      // Remove timezone ID in brackets: [America/New_York]
                      cleanTimestamp = cleanTimestamp.replace(/\[[^\]]+\]$/, '');
                      
                      const parsed = new Date(cleanTimestamp);
                      if (!isNaN(parsed.getTime()) && parsed.getTime() > 0) {
                        const eventTime = Math.floor(parsed.getTime() / 1000); // Convert to Unix seconds
                        
                        if (oldestEventTime === null || eventTime < oldestEventTime) {
                          oldestEventTime = eventTime;
                        }
                      }
                    } catch (e) {
                      // Failed to parse timestamp, skip this event
                      // Silently skip - we already have enough logging
                    }
                  }
                });
              }
            });
          }
        });
      } else {
        rostersWithoutTimelines++;
      }
      
      if (oldestEventTime !== null && oldestEventTime > 0) {
        totalWithData++;
        const scheduledStart = roster.startTime; // Already in seconds (Unix timestamp)
        const delayMinutes = Math.round((oldestEventTime - scheduledStart) / 60);
        
        // Count as on-time if within ±2 minutes
        if (Math.abs(delayMinutes) <= 2) {
          onTimeCount++;
        } else if (delayMinutes > 2) {
          lateCount++;
          totalLateMinutes += delayMinutes;
        } else {
          // delayMinutes < -2
          earlyCount++;
          totalEarlyMinutes += Math.abs(delayMinutes); // Store as positive value
        }
      }
    });
    
    lateStartStats = {
      avgLateMinutes: lateCount > 0 ? Math.round(totalLateMinutes / lateCount) : null,
      avgEarlyMinutes: earlyCount > 0 ? Math.round(totalEarlyMinutes / earlyCount) : null,
      lateCount,
      onTimeCount,
      earlyCount,
      totalWithData
    };

    // Calculate organizer statistics
    const organizerMap = new Map<string, { count: number; totalAttendance: number; totalSignedUp: number }>();
    rosters.forEach(roster => {
      const ownerId = roster.ownerID;
      if (!ownerId) return;
      
      if (!organizerMap.has(ownerId)) {
        organizerMap.set(ownerId, { count: 0, totalAttendance: 0, totalSignedUp: 0 });
      }
      const stats = organizerMap.get(ownerId)!;
      const { signedUp, attended } = getRosterSignedUpAndAttended(roster);
      stats.count++;
      stats.totalSignedUp += signedUp;
      stats.totalAttendance += attended;
    });

    organizerStats = Array.from(organizerMap.entries())
      .map(([ownerID, stats]) => {
        const profile = userProfiles[ownerID];
        const ownerName = profile?.object_name || profile?.user_name || `User ${ownerID.slice(0, 8)}`;
        const avgAttendance = stats.totalSignedUp > 0 
          ? Math.round((stats.totalAttendance / stats.totalSignedUp) * 100) 
          : 0;
        return { ownerID, ownerName, count: stats.count, avgAttendance };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 20);

    organizerChartData = {};
    organizerStats.slice(0, 10).forEach(org => {
      organizerChartData[org.ownerName] = org.count;
    });

    // Calculate tag frequency
    const tagMap = new Map<string, number>();
    rosters.forEach(roster => {
      if (roster.tags && Array.isArray(roster.tags)) {
        roster.tags.forEach((tag: string) => {
          tagMap.set(tag, (tagMap.get(tag) || 0) + 1);
        });
      }
    });

    tagFrequency = Array.from(tagMap.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);

    tagFrequencyChartData = {};
    tagFrequency.slice(0, 10).forEach(({ tag, count }) => {
      tagFrequencyChartData[tag] = count;
    });

    // Calculate VC Group statistics
    const vcGroupMap = new Map<string, { occurrences: number; totalRoles: number }>();
    rosters.forEach(roster => {
      if (roster.vcGroups) {
        Object.values(roster.vcGroups).forEach((vcGroup: any) => {
          const name = vcGroup.name || 'Unnamed';
          if (!vcGroupMap.has(name)) {
            vcGroupMap.set(name, { occurrences: 0, totalRoles: 0 });
          }
          const stats = vcGroupMap.get(name)!;
          stats.occurrences++;
          stats.totalRoles += Object.keys(vcGroup.roles || {}).length;
        });
      }
    });

    vcGroupStats = Array.from(vcGroupMap.entries())
      .map(([name, stats]) => ({
        name,
        occurrences: stats.occurrences,
        totalRoles: stats.totalRoles,
        avgRolesPerRoster: Math.round((stats.totalRoles / stats.occurrences) * 10) / 10
      }))
      .sort((a, b) => b.occurrences - a.occurrences);

    // Calculate ready time offset statistics
    const readyTimeMap = new Map<number, number>();
    rosters.forEach(roster => {
      const offset = roster.readyTimeOffset || 0;
      readyTimeMap.set(offset, (readyTimeMap.get(offset) || 0) + 1);
    });

    readyTimeOffsetStats = Array.from(readyTimeMap.entries())
      .map(([offset, count]) => ({ offset, count }))
      .sort((a, b) => b.count - a.count);

    readyTimeOffsetChartData = {};
    readyTimeOffsetStats.forEach(({ offset, count }) => {
      const label = offset === 0 ? 'No ready time' : `${offset} min`;
      readyTimeOffsetChartData[label] = count;
    });

    // Calculate recurrence statistics
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const recurrenceMap = new Map<number, number>();
    rosters.forEach(roster => {
      if (roster.recurrence && roster.recurrence.enabled && roster.recurrence.dayOfWeek !== undefined) {
        const day = roster.recurrence.dayOfWeek;
        recurrenceMap.set(day, (recurrenceMap.get(day) || 0) + 1);
      }
    });

    recurrenceStats = Array.from(recurrenceMap.entries())
      .map(([day, count]) => ({ dayOfWeek: dayNames[day] || `Day ${day}`, count }))
      .sort((a, b) => b.count - a.count);

    // Calculate media usage
    mediaUsageCount = rosters.filter(r => (r.mediaUrls && r.mediaUrls.length > 0) || (r.mediaUrl && r.mediaUrl.trim())).length;

    // Calculate capacity utilization
    const capacityMap = new Map<string, { totalCapacity: number; totalUsed: number; occurrences: number }>();
    rosters.forEach(roster => {
      if (roster.vcGroups) {
        Object.values(roster.vcGroups).forEach((vcGroup: any) => {
          Object.values(vcGroup.roles || {}).forEach((role: any) => {
            if (role.id === 'none' || !role.roleName) return;
            
            if (!capacityMap.has(role.roleName)) {
              capacityMap.set(role.roleName, { totalCapacity: 0, totalUsed: 0, occurrences: 0 });
            }
            const stats = capacityMap.get(role.roleName)!;
            
            let capacity = role.maxMembers || 0;
            let used = 0;
            
            if (role.subRoles && Object.keys(role.subRoles).length > 0) {
              // Aggregate sub-roles
              Object.values(role.subRoles).forEach((subRole: any) => {
                if (subRole.maxMembers > 0) {
                  capacity += subRole.maxMembers;
                  used += subRole.memberIDs?.length || 0;
                }
              });
            } else {
              if (capacity > 0) {
                used = role.memberIDs?.length || 0;
              }
            }
            
            stats.totalCapacity += capacity;
            stats.totalUsed += used;
            stats.occurrences++;
          });
        });
      }
    });

    capacityUtilization = Array.from(capacityMap.entries())
      .map(([roleName, stats]) => {
        const avgFillRate = stats.totalCapacity > 0 
          ? Math.round((stats.totalUsed / stats.totalCapacity) * 100) 
          : 0;
        return {
          roleName,
          avgFillRate,
          totalCapacity: stats.totalCapacity,
          totalUsed: stats.totalUsed
        };
      })
      .sort((a, b) => b.avgFillRate - a.avgFillRate)
      .slice(0, 20);

    capacityUtilizationChartData = {};
    capacityUtilization.slice(0, 10).forEach(role => {
      capacityUtilizationChartData[role.roleName] = role.avgFillRate;
    });


    // Calculate tentative ratio
    let totalConfirmed = 0;
    let totalTentative = 0;
    rosters.forEach(roster => {
      if (roster.vcGroups) {
        Object.values(roster.vcGroups).forEach((vcGroup: any) => {
          Object.values(vcGroup.roles || {}).forEach((role: any) => {
            totalConfirmed += role.memberIDs?.length || 0;
            totalTentative += role.tentativeMemberIDs?.length || 0;
            
            if (role.subRoles) {
              Object.values(role.subRoles).forEach((subRole: any) => {
                totalConfirmed += subRole.memberIDs?.length || 0;
                totalTentative += subRole.tentativeMemberIDs?.length || 0;
              });
            }
          });
        });
      }
    });
    
    const totalSignups = totalConfirmed + totalTentative;
    tentativeRatio = totalSignups > 0 ? Math.round((totalTentative / totalSignups) * 100) : null;

    // Count leader assignments
    leaderAssignments = 0;
    rosters.forEach(roster => {
      if (roster.vcGroups) {
        Object.values(roster.vcGroups).forEach((vcGroup: any) => {
          Object.values(vcGroup.roles || {}).forEach((role: any) => {
            if (role.leaderID) leaderAssignments++;
            if (role.subRoles) {
              Object.values(role.subRoles).forEach((subRole: any) => {
                if (subRole.leaderID) leaderAssignments++;
              });
            }
          });
        });
      }
    });

    // Calculate average roles per roster
    let totalRoles = 0;
    let rostersWithRoles = 0;
    rosters.forEach(roster => {
      if (roster.vcGroups) {
        let roleCount = 0;
        Object.values(roster.vcGroups).forEach((vcGroup: any) => {
          roleCount += Object.keys(vcGroup.roles || {}).length;
        });
        if (roleCount > 0) {
          totalRoles += roleCount;
          rostersWithRoles++;
        }
      }
    });
    avgRolesPerRoster = rostersWithRoles > 0 ? Math.round((totalRoles / rostersWithRoles) * 10) / 10 : null;

    // Calculate average VC groups per roster
    let totalVCGroups = 0;
    let rostersWithVCGroups = 0;
    rosters.forEach(roster => {
      if (roster.vcGroups && Object.keys(roster.vcGroups).length > 0) {
        totalVCGroups += Object.keys(roster.vcGroups).length;
        rostersWithVCGroups++;
      }
    });
    avgVCGroupsPerRoster = rostersWithVCGroups > 0 ? Math.round((totalVCGroups / rostersWithVCGroups) * 10) / 10 : null;

    // Calculate correlations with attendance rate
    const sizeGroups = new Map<string, { totalAttendance: number; count: number }>();
    const hourGroups = new Map<number, { totalAttendance: number; count: number }>();
    const dayGroups = new Map<string, { totalAttendance: number; count: number }>();
    const organizerGroups = new Map<string, { totalAttendance: number; count: number }>();
    const tagGroups = new Map<string, { totalAttendance: number; count: number }>();
    let withMediaTotal = 0;
    let withMediaCount = 0;
    let withoutMediaTotal = 0;
    let withoutMediaCount = 0;
    let recurringTotal = 0;
    let recurringCount = 0;
    let oneTimeTotal = 0;
    let oneTimeCount = 0;
    const lateStartGroups = new Map<string, { totalAttendance: number; count: number }>();

    rosters.forEach(roster => {
      const attendanceRate = getRosterAttendanceRate(roster);
      if (attendanceRate === null) return;

      // Correlate by roster size
      let confirmedCount = 0;
      if (roster.vcGroups) {
        Object.values(roster.vcGroups).forEach((vcGroup: any) => {
          Object.values(vcGroup.roles || {}).forEach((role: any) => {
            confirmedCount += role.memberIDs?.length || 0;
            if (role.subRoles) {
              Object.values(role.subRoles).forEach((subRole: any) => {
                confirmedCount += subRole.memberIDs?.length || 0;
              });
            }
          });
        });
      }
      
      if (confirmedCount > 0) {
        let sizeRange = '';
        if (confirmedCount <= 5) sizeRange = '1-5';
        else if (confirmedCount <= 10) sizeRange = '6-10';
        else if (confirmedCount <= 15) sizeRange = '11-15';
        else if (confirmedCount <= 20) sizeRange = '16-20';
        else sizeRange = '21+';
        
        if (!sizeGroups.has(sizeRange)) {
          sizeGroups.set(sizeRange, { totalAttendance: 0, count: 0 });
        }
        const group = sizeGroups.get(sizeRange)!;
        group.totalAttendance += attendanceRate;
        group.count++;
      }

      // Correlate by hour of day
      if (roster.startTime) {
        const date = new Date(roster.startTime * 1000);
        const hour = date.getHours();
        if (!hourGroups.has(hour)) {
          hourGroups.set(hour, { totalAttendance: 0, count: 0 });
        }
        const group = hourGroups.get(hour)!;
        group.totalAttendance += attendanceRate;
        group.count++;
      }

      // Correlate by day of week
      if (roster.startTime) {
        const date = new Date(roster.startTime * 1000);
        const day = date.toLocaleDateString('en-US', { weekday: 'long' });
        if (!dayGroups.has(day)) {
          dayGroups.set(day, { totalAttendance: 0, count: 0 });
        }
        const group = dayGroups.get(day)!;
        group.totalAttendance += attendanceRate;
        group.count++;
      }

      // Correlate by organizer
      if (roster.ownerID) {
        const orgName = userProfiles[roster.ownerID]?.object_name || userProfiles[roster.ownerID]?.user_name || `User ${roster.ownerID.slice(0, 8)}`;
        if (!organizerGroups.has(orgName)) {
          organizerGroups.set(orgName, { totalAttendance: 0, count: 0 });
        }
        const group = organizerGroups.get(orgName)!;
        group.totalAttendance += attendanceRate;
        group.count++;
      }

      // Correlate by tags
      if (roster.tags && Array.isArray(roster.tags)) {
        roster.tags.forEach((tag: string) => {
          if (!tagGroups.has(tag)) {
            tagGroups.set(tag, { totalAttendance: 0, count: 0 });
          }
          const group = tagGroups.get(tag)!;
          group.totalAttendance += attendanceRate;
          group.count++;
        });
      }

      // Correlate by media usage
      if (roster.mediaUrls?.length || roster.mediaUrl) {
        withMediaTotal += attendanceRate;
        withMediaCount++;
      } else {
        withoutMediaTotal += attendanceRate;
        withoutMediaCount++;
      }

      // Correlate by recurrence
      if (roster.recurrence?.enabled) {
        recurringTotal += attendanceRate;
        recurringCount++;
      } else {
        oneTimeTotal += attendanceRate;
        oneTimeCount++;
      }

      // Correlate by late start status
      const startDelay = getRosterStartTimeDelay(roster);
      if (startDelay && startDelay.status !== 'no-data') {
        const status = startDelay.status === 'late' ? 'Late Start' : startDelay.status === 'early' ? 'Early Start' : 'On Time';
        if (!lateStartGroups.has(status)) {
          lateStartGroups.set(status, { totalAttendance: 0, count: 0 });
        }
        const group = lateStartGroups.get(status)!;
        group.totalAttendance += attendanceRate;
        group.count++;
      }
    });

    correlationData = {
      bySize: Array.from(sizeGroups.entries())
        .map(([range, data]) => ({
          sizeRange: range,
          avgAttendance: Math.round((data.totalAttendance / data.count) * 10) / 10,
          count: data.count
        }))
        .sort((a, b) => {
          const order = ['1-5', '6-10', '11-15', '16-20', '21+'];
          return order.indexOf(a.sizeRange) - order.indexOf(b.sizeRange);
        }),
      byHour: Array.from(hourGroups.entries())
        .map(([hour, data]) => ({
          hour,
          avgAttendance: Math.round((data.totalAttendance / data.count) * 10) / 10,
          count: data.count
        }))
        .sort((a, b) => a.hour - b.hour),
      byDayOfWeek: Array.from(dayGroups.entries())
        .map(([day, data]) => ({
          day,
          avgAttendance: Math.round((data.totalAttendance / data.count) * 10) / 10,
          count: data.count
        }))
        .sort((a, b) => {
          const order = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
          return order.indexOf(a.day) - order.indexOf(b.day);
        }),
      byOrganizer: Array.from(organizerGroups.entries())
        .map(([organizer, data]) => ({
          organizer,
          avgAttendance: Math.round((data.totalAttendance / data.count) * 10) / 10,
          count: data.count
        }))
        .sort((a, b) => b.avgAttendance - a.avgAttendance)
        .slice(0, 10),
      byTag: Array.from(tagGroups.entries())
        .map(([tag, data]) => ({
          tag,
          avgAttendance: Math.round((data.totalAttendance / data.count) * 10) / 10,
          count: data.count
        }))
        .sort((a, b) => b.avgAttendance - a.avgAttendance)
        .slice(0, 10),
      withMedia: {
        avgAttendance: withMediaCount > 0 ? Math.round((withMediaTotal / withMediaCount) * 10) / 10 : 0,
        count: withMediaCount
      },
      withoutMedia: {
        avgAttendance: withoutMediaCount > 0 ? Math.round((withoutMediaTotal / withoutMediaCount) * 10) / 10 : 0,
        count: withoutMediaCount
      },
      recurring: {
        avgAttendance: recurringCount > 0 ? Math.round((recurringTotal / recurringCount) * 10) / 10 : 0,
        count: recurringCount
      },
      oneTime: {
        avgAttendance: oneTimeCount > 0 ? Math.round((oneTimeTotal / oneTimeCount) * 10) / 10 : 0,
        count: oneTimeCount
      },
      byLateStart: Array.from(lateStartGroups.entries())
        .map(([status, data]) => ({
          status,
          avgAttendance: Math.round((data.totalAttendance / data.count) * 10) / 10,
          count: data.count
        }))
        .sort((a, b) => {
          const order = ['On Time', 'Early Start', 'Late Start'];
          return order.indexOf(a.status) - order.indexOf(b.status);
        })
    };

    // Calculate roster duration statistics
    if (rostersWithDates.length > 1) {
      const durations: number[] = [];
      for (let i = 1; i < rostersWithDates.length; i++) {
        const daysBetween = (rostersWithDates[i].startTime - rostersWithDates[i - 1].startTime) / (60 * 60 * 24);
        durations.push(daysBetween);
      }
      
      if (durations.length > 0) {
        const sum = durations.reduce((a, b) => a + b, 0);
        rosterDurationStats = {
          avgDaysBetween: Math.round((sum / durations.length) * 10) / 10,
          minDaysBetween: Math.round(Math.min(...durations) * 10) / 10,
          maxDaysBetween: Math.round(Math.max(...durations) * 10) / 10
        };
      }
    }
  }

  onMount(() => {
    loadRosterData();
    const onTourTab = async (e: Event) => {
      const tab = (e as CustomEvent<{ tab: string }>).detail?.tab;
      if (typeof tab === 'string') {
        activeTab = tab;
        await tick();
      }
    };
    window.addEventListener(ROSTER_TOUR_OVERVIEW_TAB, onTourTab);
    return () => {
      window.removeEventListener(ROSTER_TOUR_OVERVIEW_TAB, onTourTab);
    };
  });

  $effect(() => {
    void loadChartComponentsForTab(activeTab);
  });

  function formatDate(timestamp: number) {
    return new Date(timestamp * 1000).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function formatDateTime(timestamp: number) {
    return new Date(timestamp * 1000).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  function formatHour(hour: number) {
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
    return `${displayHour}:00 ${period}`;
  }

  function getInitials(name: string) {
    const words = name.trim().split(/\s+/);
    if (words.length >= 2) {
      return (words[0][0] + words[words.length - 1][0]).toUpperCase();
    }
    return name[0]?.toUpperCase() || '?';
  }

  function getRosterStartTimeDelay(roster: any): { delayMinutes: number; status: 'late' | 'early' | 'on-time' | 'no-data' } | null {
    if (!roster.startTime) return null;
    
    // Find the oldest event timestamp in voiceTimelines
    let oldestEventTime: number | null = null;
    
    if (roster.voiceTimelines) {
      Object.values(roster.voiceTimelines).forEach((timeline: any) => {
        if (timeline?.events) {
          Object.values(timeline.events).forEach((userEvents: any) => {
            if (Array.isArray(userEvents)) {
              userEvents.forEach((event: any) => {
                const timestampStr = event.timestamp || event.time || event.date;
                
                if (timestampStr) {
                  try {
                    let cleanTimestamp = timestampStr;
                    cleanTimestamp = cleanTimestamp.replace(/\[[^\]]+\]$/, '');
                    
                    const parsed = new Date(cleanTimestamp);
                    if (!isNaN(parsed.getTime()) && parsed.getTime() > 0) {
                      const eventTime = Math.floor(parsed.getTime() / 1000);
                      
                      if (oldestEventTime === null || eventTime < oldestEventTime) {
                        oldestEventTime = eventTime;
                      }
                    }
                  } catch (e) {
                    // Skip invalid timestamps
                  }
                }
              });
            }
          });
        }
      });
    }
    
    if (oldestEventTime === null || oldestEventTime <= 0) {
      return { delayMinutes: 0, status: 'no-data' };
    }
    
    const scheduledStart = roster.startTime;
    const delayMinutes = Math.round((oldestEventTime - scheduledStart) / 60);
    
    // Count as on-time if within ±2 minutes
    if (Math.abs(delayMinutes) <= 2) {
      return { delayMinutes, status: 'on-time' };
    } else if (delayMinutes > 2) {
      return { delayMinutes, status: 'late' };
    } else {
      return { delayMinutes, status: 'early' };
    }
  }

  /** Per-roster signed up (confirmed) and attended counts from vcGroups + voiceTimelines. Use this for tables/stats instead of roster.signedUpCount/attendedCount. */
  function getRosterSignedUpAndAttended(roster: any): { signedUp: number; attended: number } {
    let signedUp = 0;
    let attended = 0;
    if (roster?.vcGroups) {
      Object.values(roster.vcGroups).forEach((vcGroup: any) => {
        Object.values(vcGroup.roles || {}).forEach((role: any) => {
          signedUp += role.memberIDs?.length || 0;
          if (role.subRoles) {
            Object.values(role.subRoles).forEach((subRole: any) => {
              signedUp += subRole.memberIDs?.length || 0;
            });
          }
        });
      });
    }
    const attendedSet = new Set<string>();
    if (roster?.voiceTimelines) {
      Object.values(roster.voiceTimelines).forEach((timeline: any) => {
        if (timeline?.events) {
          Object.keys(timeline.events).forEach((userId: string) => attendedSet.add(userId));
        }
      });
    }
    attended = attendedSet.size;
    return { signedUp, attended };
  }

  function getRosterAttendanceRate(roster: any): number | null {
    const { signedUp, attended } = getRosterSignedUpAndAttended(roster);
    if (signedUp > 0) return Math.round((attended / signedUp) * 100);
    return null;
  }
</script>

<svelte:head>
  <title>Roster Overview - {(data.server as any)?.object_name || 'Server'}</title>
</svelte:head>

<Page>
  {#if isLoading && rosters.length === 0}
    <PageToolbar>
      {#snippet actions()}
        <RosterPageHelpButton />
      {/snippet}
    </PageToolbar>
    <PageBody>
      <PageState variant="loading" skeleton="cards" />
    </PageBody>
  {:else if error && rosters.length === 0}
    <PageToolbar>
      {#snippet actions()}
        <RosterPageHelpButton />
      {/snippet}
    </PageToolbar>
    <PageBody>
      <PageState variant="error" title="Error" message={error} onRetry={loadRosterData} />
    </PageBody>
  {:else if rosters.length === 0}
    <PageToolbar>
      {#snippet actions()}
        <RosterPageHelpButton />
      {/snippet}
    </PageToolbar>
    <PageBody>
      <PageState
        variant="empty"
        title="No Archived Rosters"
        message="There are no archived rosters to analyze. Archive some rosters to see analytics."
      />
    </PageBody>
  {:else}
    <Tabs bind:value={activeTab} class="flex min-h-0 flex-1 flex-col">
      <PageToolbar>
        <TabsList data-roster-tour="overviewTourNav">
        <TabsTrigger value="overview">
          <FileText class="h-4 w-4 mr-2" />
          Overview
        </TabsTrigger>
        <TabsTrigger value="attendance">
          <Target class="h-4 w-4 mr-2" />
          Attendance
        </TabsTrigger>
        <TabsTrigger value="members">
          <Users class="h-4 w-4 mr-2" />
          Members
        </TabsTrigger>
        <TabsTrigger value="roles">
          <UserCheck class="h-4 w-4 mr-2" />
          Roles
        </TabsTrigger>
        <TabsTrigger value="activity">
          <Activity class="h-4 w-4 mr-2" />
          Activity
        </TabsTrigger>
              </TabsList>
        {#snippet actions()}
          {#if isRefreshing}
            <div class="flex items-center gap-2 text-sm text-muted-foreground">
              <LoadingSpinner size="small" />
              <span>Updating...</span>
            </div>
          {/if}
          <RosterPageHelpButton />
        {/snippet}
      </PageToolbar>
      <PageBody>
      <!-- Overview Tab (formerly Details) -->
      <TabsContent value="overview" class="mt-0">
        <div class="space-y-6" data-roster-tour="overviewTabOverview">
        <!-- Additional Metrics -->
        <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Panel bodyClass="p-0">
            <CardHeader class="pb-3">
              <CardDescription class="uppercase text-xs">Media Usage</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="text-3xl font-bold text-primary">{mediaUsageCount}</div>
              <div class="text-xs text-muted-foreground mt-1">
                {rosters.length > 0 ? Math.round((mediaUsageCount / rosters.length) * 100) : 0}% of rosters
              </div>
            </CardContent>
          </Panel>

          <Panel bodyClass="p-0">
            <CardHeader class="pb-3">
              <CardDescription class="uppercase text-xs">Tentative Ratio</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="text-3xl font-bold text-primary">
                {#if tentativeRatio !== null}
                  {tentativeRatio}%
                {:else}
                  <span class="text-muted-foreground">N/A</span>
                {/if}
              </div>
              <div class="text-xs text-muted-foreground mt-1">of all signups</div>
            </CardContent>
          </Panel>

          <Panel bodyClass="p-0">
            <CardHeader class="pb-3">
              <CardDescription class="uppercase text-xs">Leader Assignments</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="text-3xl font-bold text-primary">{leaderAssignments}</div>
            </CardContent>
          </Panel>

          <Panel bodyClass="p-0">
            <CardHeader class="pb-3">
              <CardDescription class="uppercase text-xs">Avg Roles/Roster</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="text-3xl font-bold text-primary">
                {#if avgRolesPerRoster !== null}
                  {avgRolesPerRoster}
                {:else}
                  <span class="text-muted-foreground">N/A</span>
                {/if}
              </div>
            </CardContent>
          </Panel>
        </div>

        <!-- Organizer Statistics Table -->
        {#if organizerStats.length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <div class="flex items-center gap-2">
                <UserCircle class="h-5 w-5 text-primary" />
                <CardTitle>Top Organizers</CardTitle>
              </div>
              <CardDescription>Most active roster organizers</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Organizer</TableHead>
                      <TableHead class="text-right">Rosters Created</TableHead>
                      <TableHead class="text-right">Avg Attendance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {#each organizerStats as org}
                      <TableRow>
                        <TableCell class="font-medium">{org.ownerName}</TableCell>
                        <TableCell class="text-right">{org.count}</TableCell>
                        <TableCell class="text-right">
                          <Badge variant={org.avgAttendance >= 80 ? "default" : org.avgAttendance >= 60 ? "muted" : "outline"}>
                            {org.avgAttendance}%
                          </Badge>
                        </TableCell>
                      </TableRow>
                    {/each}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Panel>
        {/if}

        <!-- VC Group Statistics Table -->
        {#if vcGroupStats.length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <div class="flex items-center gap-2">
                <Layers class="h-5 w-5 text-primary" />
                <CardTitle>VC Group Statistics</CardTitle>
              </div>
              <CardDescription>Most commonly used VC groups</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>VC Group Name</TableHead>
                      <TableHead class="text-right">Occurrences</TableHead>
                      <TableHead class="text-right">Total Roles</TableHead>
                      <TableHead class="text-right">Avg Roles/Roster</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {#each vcGroupStats as vcGroup}
                      <TableRow>
                        <TableCell class="font-medium">{vcGroup.name}</TableCell>
                        <TableCell class="text-right">{vcGroup.occurrences}</TableCell>
                        <TableCell class="text-right">{vcGroup.totalRoles}</TableCell>
                        <TableCell class="text-right">{vcGroup.avgRolesPerRoster}</TableCell>
                      </TableRow>
                    {/each}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Panel>
        {/if}

        <!-- Tag Frequency Table -->
        {#if tagFrequency.length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <div class="flex items-center gap-2">
                <Tag class="h-5 w-5 text-primary" />
                <CardTitle>Tag Frequency</CardTitle>
              </div>
              <CardDescription>Most commonly used tags across all rosters</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tag</TableHead>
                      <TableHead class="text-right">Usage Count</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {#each tagFrequency as tag}
                      <TableRow>
                        <TableCell>
                          <Badge variant="outline">{tag.tag}</Badge>
                        </TableCell>
                        <TableCell class="text-right">{tag.count}</TableCell>
                      </TableRow>
                    {/each}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Panel>
        {/if}

        <!-- Capacity Utilization Table -->
        {#if capacityUtilization.length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <div class="flex items-center gap-2">
                <PieChart class="h-5 w-5 text-primary" />
                <CardTitle>Capacity Utilization</CardTitle>
              </div>
              <CardDescription>Average fill rate by role</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Role Name</TableHead>
                      <TableHead class="text-right">Avg Fill Rate</TableHead>
                      <TableHead class="text-right">Total Used</TableHead>
                      <TableHead class="text-right">Total Capacity</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {#each capacityUtilization as role}
                      <TableRow>
                        <TableCell class="font-medium">{role.roleName}</TableCell>
                        <TableCell class="text-right">
                          <Badge variant={role.avgFillRate >= 90 ? "danger" : role.avgFillRate >= 70 ? "muted" : "default"}>
                            {role.avgFillRate}%
                          </Badge>
                        </TableCell>
                        <TableCell class="text-right">{role.totalUsed}</TableCell>
                        <TableCell class="text-right">{role.totalCapacity}</TableCell>
                      </TableRow>
                    {/each}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Panel>
        {/if}

        <!-- Complete Roster List Table -->
        <Panel bodyClass="p-0">
          <CardHeader>
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <FileText class="h-5 w-5 text-primary" />
                <CardTitle>All Rosters</CardTitle>
              </div>
              <Badge variant="muted">{rosters.length} total</Badge>
            </div>
            <CardDescription>Complete list of all archived rosters with details</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveBrowseSection>
              {#snippet cards()}
                <div class="space-y-3 max-h-[70vh] overflow-y-auto pr-0.5 md:max-h-none">
                  {#each rosters.slice().reverse() as roster}
                    {@const rate = getRosterAttendanceRate(roster)}
                    {@const startTimeDelay = getRosterStartTimeDelay(roster)}
                    {@const sa = getRosterSignedUpAndAttended(roster)}
                    <Card
                      class="cursor-pointer shadow-none transition-colors hover:bg-muted/40"
                      onclick={() => goto(`${basePath}/archive/${roster.snowflakeID}`)}
                    >
                      <CardContent class="p-4">
                        <div class="font-semibold text-base mb-2">{roster.name || 'Unnamed'}</div>
                        <dl class="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                          <div>
                            <dt class="text-muted-foreground text-xs">Date</dt>
                            <dd>
                              {#if roster.startTime}
                                {formatDate(roster.startTime)}
                              {:else}
                                <span class="text-muted-foreground">No date</span>
                              {/if}
                            </dd>
                          </div>
                          <div>
                            <dt class="text-muted-foreground text-xs">Rate</dt>
                            <dd>
                              {#if rate !== null}
                                <Badge variant={rate >= 80 ? 'default' : rate >= 60 ? 'muted' : 'danger'} class="text-xs">
                                  {rate}%
                                </Badge>
                              {:else}
                                <span class="text-muted-foreground">N/A</span>
                              {/if}
                            </dd>
                          </div>
                          <div>
                            <dt class="text-muted-foreground text-xs">Signed up</dt>
                            <dd class="tabular-nums font-medium">{sa.signedUp}</dd>
                          </div>
                          <div>
                            <dt class="text-muted-foreground text-xs">Attended</dt>
                            <dd class="tabular-nums font-medium">{sa.attended}</dd>
                          </div>
                          <div class="col-span-2">
                            <dt class="text-muted-foreground text-xs">Start vs scheduled</dt>
                            <dd>
                              {#if startTimeDelay && startTimeDelay.status !== 'no-data'}
                                {#if startTimeDelay.status === 'late'}
                                  <Badge variant="danger" class="text-xs">+{startTimeDelay.delayMinutes} min</Badge>
                                {:else if startTimeDelay.status === 'early'}
                                  <Badge variant="muted" class="text-xs">{startTimeDelay.delayMinutes} min</Badge>
                                {:else}
                                  <Badge variant="default" class="text-xs">On time</Badge>
                                {/if}
                              {:else}
                                <span class="text-muted-foreground text-xs">N/A</span>
                              {/if}
                            </dd>
                          </div>
                        </dl>
                        {#if roster.recurrence?.enabled || (roster.tags && roster.tags.length > 0)}
                          <div class="flex flex-wrap gap-1 mt-3 pt-3 border-t border-border/60">
                            {#if roster.recurrence?.enabled}
                              <Badge variant="outline" class="text-xs">
                                <Repeat class="h-3 w-3 mr-1" />
                                Recurring
                              </Badge>
                            {/if}
                            {#if roster.tags && roster.tags.length > 0}
                              {#each roster.tags.slice(0, 6) as tag}
                                <Badge variant="outline" class="text-xs">{tag}</Badge>
                              {/each}
                              {#if roster.tags.length > 6}
                                <Badge variant="outline" class="text-xs">+{roster.tags.length - 6}</Badge>
                              {/if}
                            {/if}
                          </div>
                        {/if}
                      </CardContent>
                    </Card>
                  {/each}
                </div>
              {/snippet}
              {#snippet table()}
                <div class="rounded-md border max-h-[600px] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead class="text-right">Signed Up</TableHead>
                        <TableHead class="text-right">Attended</TableHead>
                        <TableHead class="text-right">Rate</TableHead>
                        <TableHead class="text-right">Start Time</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Tags</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {#each rosters.slice().reverse() as roster}
                        {@const rate = getRosterAttendanceRate(roster)}
                        {@const startTimeDelay = getRosterStartTimeDelay(roster)}
                        <TableRow
                          class="cursor-pointer hover:bg-muted/50"
                          onclick={() => goto(`${basePath}/archive/${roster.snowflakeID}`)}
                        >
                          <TableCell class="font-medium">{roster.name || 'Unnamed'}</TableCell>
                          <TableCell>
                            {#if roster.startTime}
                              {formatDate(roster.startTime)}
                            {:else}
                              <span class="text-muted-foreground">No date</span>
                            {/if}
                          </TableCell>
                          {@const sa = getRosterSignedUpAndAttended(roster)}
                          <TableCell class="text-right">{sa.signedUp}</TableCell>
                          <TableCell class="text-right">{sa.attended}</TableCell>
                          <TableCell class="text-right">
                            {#if rate !== null}
                              <Badge variant={rate >= 80 ? 'default' : rate >= 60 ? 'muted' : 'danger'}>
                                {rate}%
                              </Badge>
                            {:else}
                              <span class="text-muted-foreground">N/A</span>
                            {/if}
                          </TableCell>
                          <TableCell class="text-right">
                            {#if startTimeDelay && startTimeDelay.status !== 'no-data'}
                              {#if startTimeDelay.status === 'late'}
                                <Badge variant="danger" class="text-xs">
                                  +{startTimeDelay.delayMinutes} min
                                </Badge>
                              {:else if startTimeDelay.status === 'early'}
                                <Badge variant="muted" class="text-xs">
                                  {startTimeDelay.delayMinutes} min
                                </Badge>
                              {:else}
                                <Badge variant="default" class="text-xs">
                                  On time
                                </Badge>
                              {/if}
                            {:else}
                              <span class="text-muted-foreground text-xs">N/A</span>
                            {/if}
                          </TableCell>
                          <TableCell>
                            <div class="flex gap-1">
                              {#if roster.recurrence?.enabled}
                                <Badge variant="outline" class="text-xs">
                                  <Repeat class="h-3 w-3 mr-1" />
                                  Recurring
                                </Badge>
                              {/if}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div class="flex flex-wrap gap-1">
                              {#if roster.tags && roster.tags.length > 0}
                                {#each roster.tags.slice(0, 3) as tag}
                                  <Badge variant="outline" class="text-xs">{tag}</Badge>
                                {/each}
                                {#if roster.tags.length > 3}
                                  <Badge variant="outline" class="text-xs">+{roster.tags.length - 3}</Badge>
                                {/if}
                              {:else}
                                <span class="text-muted-foreground text-xs">None</span>
                              {/if}
                            </div>
                          </TableCell>
                        </TableRow>
                      {/each}
                    </TableBody>
                  </Table>
                </div>
              {/snippet}
            </ResponsiveBrowseSection>
          </CardContent>
        </Panel>

        <!-- Recurrence Statistics -->
        {#if recurrenceStats.length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <div class="flex items-center gap-2">
                <Repeat class="h-5 w-5 text-primary" />
                <CardTitle>Recurrence Patterns</CardTitle>
              </div>
              <CardDescription>Most common days for recurring rosters</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="space-y-2">
                {#each recurrenceStats as rec}
                  <div class="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                    <span class="font-medium">{rec.dayOfWeek}</span>
                    <Badge variant="muted">{rec.count} roster{rec.count !== 1 ? 's' : ''}</Badge>
                  </div>
                {/each}
              </div>
            </CardContent>
          </Panel>
        {/if}

        </div>
      </TabsContent>

      <!-- Attendance Tab -->
      <TabsContent value="attendance" class="mt-0">
        <div class="space-y-6" data-roster-tour="overviewTabAttendance">
        <!-- Attendance Over Time Chart -->
        {#if Object.keys(attendanceOverTimeData).length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardTitle>Attendance Over Time</CardTitle>
              <CardDescription>Attendance rate and raw numbers per roster (chronological)</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="p-4 rounded-lg bg-muted/30">
                {#if Object.keys(attendanceOverTimeData).length > 0}
                  {#if ChartComponent}
                    <ChartComponent
                      type="line"
                      data={{
                        labels: sortedAttendanceLabels,
                        datasets: [
                          {
                            label: 'Attendance Rate %',
                            data: sortedAttendanceLabels.map(label => attendanceOverTimeData[label]),
                            borderColor: '#4CAF50',
                            backgroundColor: '#4CAF5020',
                            borderWidth: 2,
                            fill: true,
                            pointRadius: 0,
                            pointHoverRadius: 4,
                            yAxisID: 'y',
                            tension: 0.1
                          },
                          {
                            label: 'Attended (Count)',
                            data: sortedAttendanceLabels.map(label => attendanceRawNumbersData[label] || 0),
                            borderColor: '#2196F3',
                            backgroundColor: '#2196F320',
                            borderWidth: 2,
                            fill: false,
                            pointRadius: 3,
                            pointHoverRadius: 5,
                            yAxisID: 'y1',
                            tension: 0.1
                          }
                        ]
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        interaction: {
                          mode: 'index',
                          intersect: false
                        },
                        plugins: {
                          legend: {
                            display: true,
                            position: 'top'
                          },
                          tooltip: {
                            mode: 'index',
                            intersect: false
                          }
                        },
                        scales: {
                        y: {
                          type: 'linear',
                          display: true,
                          position: 'left',
                          beginAtZero: true,
                          suggestedMax: 110,
                          ticks: {
                            stepSize: 10,
                            color: 'rgba(255, 255, 255, 0.7)',
                            callback: function(value: any) {
                              return value + '%';
                            }
                          },
                          title: {
                            display: true,
                            text: 'Attendance Rate (%)',
                            color: 'rgba(255, 255, 255, 0.9)'
                          },
                          grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                          }
                        },
                          y1: {
                            type: 'linear',
                            display: true,
                            position: 'right',
                            beginAtZero: true,
                            title: {
                              display: true,
                              text: 'Attended Count',
                              color: 'rgba(255, 255, 255, 0.9)'
                            },
                            ticks: {
                              color: 'rgba(255, 255, 255, 0.7)'
                            },
                            grid: {
                              drawOnChartArea: false
                            }
                          },
                        x: {
                          ticks: {
                            color: 'rgba(255, 255, 255, 0.7)'
                          },
                          grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                          }
                        }
                        }
                      }}
                      height="300px"
                    />
                  {:else}
                    <div class="flex h-[300px] items-center justify-center text-sm text-muted-foreground">
                      Loading chart...
                    </div>
                  {/if}
                {/if}
              </div>
            </CardContent>
          </Panel>
        {/if}

        <!-- Attendance Stats Grid -->
        <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardDescription class="uppercase text-xs">Overall Rate</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="text-4xl font-bold text-primary">
                {#if attendanceRate !== null}
                  {attendanceRate}%
                {:else}
                  <span class="text-muted-foreground">N/A</span>
                {/if}
              </div>
              <div class="text-sm text-muted-foreground mt-2">
                {totalAttended} / {totalSignedUp}
              </div>
            </CardContent>
          </Panel>

          <Panel bodyClass="p-0">
            <CardHeader>
              <CardDescription class="uppercase text-xs">Trend</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="flex items-center gap-2">
                {#if attendanceTrend === 'increasing'}
                  <TrendingUp class="h-8 w-8 text-success" />
                  <span class="text-2xl font-bold text-success">Increasing</span>
                {:else if attendanceTrend === 'decreasing'}
                  <TrendingDown class="h-8 w-8 text-destructive" />
                  <span class="text-2xl font-bold text-destructive">Decreasing</span>
                {:else}
                  <Minus class="h-8 w-8 text-muted-foreground" />
                  <span class="text-2xl font-bold text-muted-foreground">Stable</span>
                {/if}
              </div>
            </CardContent>
          </Panel>

          <Panel bodyClass="p-0">
            <CardHeader>
              <CardDescription class="uppercase text-xs">Total Events</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="text-4xl font-bold text-primary">{rosters.length}</div>
            </CardContent>
          </Panel>

          <Panel bodyClass="p-0">
            <CardHeader>
              <CardDescription class="uppercase text-xs">Tentative Ratio</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="text-4xl font-bold text-primary">
                {#if tentativeRatio !== null}
                  {tentativeRatio}%
                {:else}
                  <span class="text-muted-foreground">N/A</span>
                {/if}
              </div>
            </CardContent>
          </Panel>
        </div>

        <!-- Attendance Distribution Table -->
        <Panel bodyClass="p-0">
          <CardHeader>
            <CardTitle>Roster Attendance Breakdown</CardTitle>
            <CardDescription>Detailed attendance statistics for each roster</CardDescription>
          </CardHeader>
          <CardContent>
            <div class="rounded-md border max-h-[500px] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Roster Name</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead class="text-right">Signed Up</TableHead>
                    <TableHead class="text-right">Attended</TableHead>
                    <TableHead class="text-right">Rate</TableHead>
                    <TableHead>Organizer</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {#each rosters.slice().reverse() as roster}
                    {@const rate = getRosterAttendanceRate(roster)}
                    {@const orgProfile = userProfiles[roster.ownerID]}
                    {@const orgName = orgProfile?.object_name || orgProfile?.user_name || `User ${roster.ownerID?.slice(0, 8) || 'Unknown'}`}
                    <TableRow 
                      class="cursor-pointer hover:bg-muted/50"
                      onclick={() => goto(`${basePath}/archive/${roster.snowflakeID}`)}
                    >
                      <TableCell class="font-medium">{roster.name || 'Unnamed'}</TableCell>
                      <TableCell>
                        {#if roster.startTime}
                          {formatDate(roster.startTime)}
                        {:else}
                          <span class="text-muted-foreground">No date</span>
                        {/if}
                      </TableCell>
                      {@const sa = getRosterSignedUpAndAttended(roster)}
                      <TableCell class="text-right">{sa.signedUp}</TableCell>
                      <TableCell class="text-right">{sa.attended}</TableCell>
                      <TableCell class="text-right">
                        {#if rate !== null}
                          <div class="flex flex-col items-end gap-1">
                            <Badge variant={rate >= 80 ? "default" : rate >= 60 ? "muted" : "danger"}>
                              {rate}%
                            </Badge>
                            <span class="text-xs text-muted-foreground">
                              {sa.attended} / {sa.signedUp}
                            </span>
                          </div>
                        {:else}
                          <span class="text-muted-foreground">N/A</span>
                        {/if}
                      </TableCell>
                      <TableCell class="text-sm text-muted-foreground">{orgName}</TableCell>
                    </TableRow>
                  {/each}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Panel>

        <!-- By Day of Week -->
        {#if correlationData.byDayOfWeek.length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardTitle>By Day of Week</CardTitle>
              <CardDescription>Average attendance rate by day of week</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Day</TableHead>
                      <TableHead class="text-right">Avg Attendance</TableHead>
                      <TableHead class="text-right">Rosters</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {#each correlationData.byDayOfWeek as item}
                      <TableRow>
                        <TableCell class="font-medium">{item.day}</TableCell>
                        <TableCell class="text-right">
                          <Badge variant={item.avgAttendance >= 80 ? "default" : item.avgAttendance >= 60 ? "muted" : "danger"}>
                            {item.avgAttendance}%
                          </Badge>
                        </TableCell>
                        <TableCell class="text-right">{item.count}</TableCell>
                      </TableRow>
                    {/each}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Panel>
        {/if}

        <!-- By Start Time Status -->
        {#if correlationData.byLateStart.length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardTitle>By Start Time Status</CardTitle>
              <CardDescription>Average attendance rate by start time status</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Status</TableHead>
                      <TableHead class="text-right">Avg Attendance</TableHead>
                      <TableHead class="text-right">Rosters</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {#each correlationData.byLateStart as item}
                      <TableRow>
                        <TableCell class="font-medium">{item.status}</TableCell>
                        <TableCell class="text-right">
                          <Badge variant={item.avgAttendance >= 80 ? "default" : item.avgAttendance >= 60 ? "muted" : "danger"}>
                            {item.avgAttendance}%
                          </Badge>
                        </TableCell>
                        <TableCell class="text-right">{item.count}</TableCell>
                      </TableRow>
                    {/each}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Panel>
        {/if}
        </div>
      </TabsContent>

      <!-- Members Tab -->
      <TabsContent value="members" class="mt-0">
        <div class="space-y-6" data-roster-tour="overviewTabMembers">
        <!-- No Show Watchlist -->
        <Panel bodyClass="p-0">
          <CardHeader>
            <div class="flex items-center gap-2">
              <AlertTriangle class="h-5 w-5 text-destructive" />
              <CardTitle>No Show Watchlist</CardTitle>
            </div>
            <CardDescription>Users with high no-show rates (≥3 rosters, >30% no-show)</CardDescription>
          </CardHeader>
          <CardContent>
            {#if noShowWatchlist.length === 0}
              <p class="text-center text-muted-foreground py-8 italic">No users match the criteria.</p>
            {:else}
              <div class="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead class="text-right">No-Show Rate</TableHead>
                      <TableHead class="text-right">No-Shows</TableHead>
                      <TableHead class="text-right">Total Rosters</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {#each noShowWatchlist as user}
                      <TableRow>
                        <TableCell>
                          <div class="flex items-center gap-3">
                            <Avatar class="h-8 w-8">
                              {#if user.avatar}
                                <AvatarImage src={user.avatar} alt={user.username} />
                              {/if}
                              <AvatarFallback class="bg-muted text-muted-foreground">
                                {getInitials(user.username)}
                              </AvatarFallback>
                            </Avatar>
                            <div class="font-medium text-foreground whitespace-nowrap">{user.username}</div>
                          </div>
                        </TableCell>
                        <TableCell class="text-right">
                          <Badge variant="danger">{user.noShowRate}%</Badge>
                        </TableCell>
                        <TableCell class="text-right">{user.noShows}</TableCell>
                        <TableCell class="text-right">{user.totalRosters}</TableCell>
                      </TableRow>
                    {/each}
                  </TableBody>
                </Table>
              </div>
            {/if}
          </CardContent>
        </Panel>

        <!-- Declining Attendance -->
        <Panel bodyClass="p-0">
          <CardHeader>
            <div class="flex items-center gap-2">
              <TrendingDown class="h-5 w-5 text-destructive" />
              <CardTitle>Declining Attendance</CardTitle>
            </div>
            <CardDescription>Users with decreasing attendance (recent rate &lt; overall rate - 15%). "Recent" refers to the most recent 30% of rosters.</CardDescription>
          </CardHeader>
          <CardContent>
            {#if decliningAttendance.length === 0}
              <p class="text-center text-muted-foreground py-8 italic">No users match the criteria.</p>
            {:else}
              <div class="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead class="text-right">Recent Rate</TableHead>
                      <TableHead class="text-right">Overall Rate</TableHead>
                      <TableHead class="text-right">Change</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {#each decliningAttendance as user}
                      <TableRow>
                        <TableCell>
                          <div class="flex items-center gap-3">
                            <Avatar class="h-8 w-8">
                              {#if user.avatar}
                                <AvatarImage src={user.avatar} alt={user.username} />
                              {/if}
                              <AvatarFallback class="bg-muted text-muted-foreground">
                                {getInitials(user.username)}
                              </AvatarFallback>
                            </Avatar>
                            <div class="font-medium text-foreground">{user.username}</div>
                          </div>
                        </TableCell>
                        <TableCell class="text-right">
                          <Badge variant="outline" class="border-warning text-warning">{user.recentRate}%</Badge>
                        </TableCell>
                        <TableCell class="text-right">
                          <Badge variant="muted">{user.overallRate}%</Badge>
                        </TableCell>
                        <TableCell class="text-right">
                          <Badge variant="danger">{user.trend > 0 ? '+' : ''}{user.trend}%</Badge>
                        </TableCell>
                      </TableRow>
                    {/each}
                  </TableBody>
                </Table>
              </div>
            {/if}
          </CardContent>
        </Panel>
        </div>
      </TabsContent>

      <!-- Roles Tab -->
      <TabsContent value="roles" class="mt-0">
        <div class="space-y-6" data-roster-tour="overviewTabRoles">
        <!-- Role Participation Chart -->
        {#if Object.keys(roleParticipationChartData).length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardTitle>Role Participation</CardTitle>
              <CardDescription>Total signups by role</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="p-4 rounded-lg bg-muted/30">
                {#if DoughnutChartComponent}
                  <DoughnutChartComponent 
                    data={roleParticipationChartData} 
                    title="Role Signups"
                    height="300px"
                  />
                {:else}
                  <div class="flex h-[300px] items-center justify-center text-sm text-muted-foreground">
                    Loading chart...
                  </div>
                {/if}
              </div>
            </CardContent>
          </Panel>
        {/if}

        <!-- Top Roles List -->
        <Panel bodyClass="p-0">
          <CardHeader>
            <CardTitle>Most Popular Roles</CardTitle>
            <CardDescription>Roles with the highest total signups</CardDescription>
          </CardHeader>
          <CardContent>
            {#if roleParticipation.length === 0}
              <p class="text-center text-muted-foreground py-8 italic">No role data available.</p>
            {:else}
              <div class="space-y-3">
                {#each roleParticipation as role}
                  <div class="flex items-center justify-between p-4 rounded-lg bg-muted/50">
                    <div class="flex-1">
                      <div class="font-semibold text-foreground">{role.roleName}</div>
                      <div class="text-sm text-muted-foreground mt-1">
                        Appeared in {role.occurrences} roster{role.occurrences !== 1 ? 's' : ''}
                      </div>
                    </div>
                    <div class="text-right">
                      <div class="text-2xl font-bold text-primary">{role.totalSignups}</div>
                      <div class="text-xs text-muted-foreground">
                        Avg: {role.avgSignups} per roster
                      </div>
                    </div>
                  </div>
                {/each}
              </div>
            {/if}
          </CardContent>
        </Panel>

        <!-- Role Search -->
        <Panel bodyClass="p-0">
          <CardHeader>
            <CardTitle>Search Role by Name</CardTitle>
            <CardDescription>Find all rosters containing a specific role</CardDescription>
          </CardHeader>
          <CardContent>
            <div class="space-y-4">
              <div class="relative">
                <Search class="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Enter role name..."
                  bind:value={roleSearchTerm}
                  class="pl-10"
                />
              </div>

              {#if roleSearchTerm.trim() && searchedRoleRosters.length === 0}
                <p class="text-center text-muted-foreground py-8 italic">
                  No rosters found with role "{roleSearchTerm}"
                </p>
              {:else if roleSearchTerm.trim() && searchedRoleRosters.length > 0}
                <div class="space-y-2">
                  <div class="text-sm text-muted-foreground mb-3">
                    Found {searchedRoleRosters.length} roster{searchedRoleRosters.length !== 1 ? 's' : ''} with role "{roleSearchTerm}"
                  </div>
                  <div class="rounded-md border max-h-[500px] overflow-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Roster Name</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead>VC Group</TableHead>
                          <TableHead class="text-right">Signed Up</TableHead>
                          <TableHead class="text-right">Attended</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {#each searchedRoleRosters as { roster, vcGroupName }}
                          {@const rate = getRosterAttendanceRate(roster)}
                          <TableRow 
                            class="cursor-pointer hover:bg-muted/50"
                            onclick={() => goto(`${basePath}/archive/${roster.snowflakeID}`)}
                          >
                            <TableCell class="font-medium">{roster.name || 'Unnamed'}</TableCell>
                            <TableCell>
                              {#if roster.startTime}
                                {formatDate(roster.startTime)}
                              {:else}
                                <span class="text-muted-foreground">No date</span>
                              {/if}
                            </TableCell>
                            <TableCell class="text-sm text-muted-foreground">
                              {vcGroupName || 'N/A'}
                            </TableCell>
                            {@const sa = getRosterSignedUpAndAttended(roster)}
                            <TableCell class="text-right">{sa.signedUp}</TableCell>
                            <TableCell class="text-right">
                              {#if rate !== null}
                                <div class="flex flex-col items-end gap-1">
                                  <Badge variant={rate >= 80 ? "default" : rate >= 60 ? "muted" : "danger"}>
                                    {rate}%
                                  </Badge>
                                  <span class="text-xs text-muted-foreground">
                                    {sa.attended} / {sa.signedUp}
                                  </span>
                                </div>
                              {:else}
                                <span class="text-muted-foreground">N/A</span>
                              {/if}
                            </TableCell>
                          </TableRow>
                        {/each}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              {/if}
            </div>
          </CardContent>
        </Panel>

        <!-- Capacity Utilization Chart -->
        {#if Object.keys(capacityUtilizationChartData).length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardTitle>Capacity Utilization</CardTitle>
              <CardDescription>Average fill rate by role</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="p-4 rounded-lg bg-muted/30">
                {#if BarChartComponent}
                  <BarChartComponent 
                    data={capacityUtilizationChartData} 
                    title="Fill Rate %"
                    color="#ef4444"
                    height="250px"
                  />
                {:else}
                  <div class="flex h-[250px] items-center justify-center text-sm text-muted-foreground">
                    Loading chart...
                  </div>
                {/if}
              </div>
            </CardContent>
          </Panel>
        {/if}

        <!-- Capacity Utilization Table -->
        {#if capacityUtilization.length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardTitle>Role Capacity Details</CardTitle>
              <CardDescription>Detailed capacity utilization statistics</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="rounded-md border max-h-[400px] overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Role Name</TableHead>
                      <TableHead class="text-right">Avg Fill Rate</TableHead>
                      <TableHead class="text-right">Total Used</TableHead>
                      <TableHead class="text-right">Total Capacity</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {#each capacityUtilization as role}
                      <TableRow>
                        <TableCell class="font-medium">{role.roleName}</TableCell>
                        <TableCell class="text-right">
                          <Badge variant={role.avgFillRate >= 90 ? "danger" : role.avgFillRate >= 70 ? "muted" : "default"}>
                            {role.avgFillRate}%
                          </Badge>
                        </TableCell>
                        <TableCell class="text-right">{role.totalUsed}</TableCell>
                        <TableCell class="text-right">{role.totalCapacity}</TableCell>
                      </TableRow>
                    {/each}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Panel>
        {/if}
        </div>
      </TabsContent>

      <!-- Activity Tab -->
      <TabsContent value="activity" class="mt-0">
        <div class="space-y-6" data-roster-tour="overviewTabActivity">
        <!-- Peak Activity Times -->
        <Panel bodyClass="p-0">
          <CardHeader>
            <CardTitle>Peak Activity Times</CardTitle>
            <CardDescription>Most common roster start times (Local Time)</CardDescription>
          </CardHeader>
          <CardContent>
            {#if peakActivityTimes.length === 0}
              <p class="text-center text-muted-foreground py-8 italic">No time data available.</p>
            {:else}
              <div class="p-4 rounded-lg bg-muted/30">
                {#if BarChartComponent}
                  <BarChartComponent 
                    data={peakActivityChartData} 
                    title="Rosters by Hour"
                    color="#ffcc4d"
                    height="250px"
                  />
                {:else}
                  <div class="flex h-[250px] items-center justify-center text-sm text-muted-foreground">
                    Loading chart...
                  </div>
                {/if}
              </div>
              <div class="mt-4 space-y-2">
                {#each peakActivityTimes as time}
                  <div class="flex items-center justify-between p-2 rounded bg-muted/50">
                    <span class="font-medium">{formatHour(time.hour)}</span>
                    <Badge variant="muted">{time.count} roster{time.count !== 1 ? 's' : ''}</Badge>
                  </div>
                {/each}
              </div>
            {/if}
          </CardContent>
        </Panel>

        <!-- Roster Frequency -->
        {#if rosterFrequency}
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardTitle>Roster Frequency</CardTitle>
              <CardDescription>Average number of rosters over time</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="grid grid-cols-2 gap-4">
                <div class="p-4 rounded-lg bg-muted/50 text-center">
                  <div class="text-3xl font-bold text-primary">{rosterFrequency.rostersPerWeek}</div>
                  <div class="text-sm text-muted-foreground mt-1">per week</div>
                </div>
                <div class="p-4 rounded-lg bg-muted/50 text-center">
                  <div class="text-3xl font-bold text-primary">{rosterFrequency.rostersPerMonth}</div>
                  <div class="text-sm text-muted-foreground mt-1">per month</div>
                </div>
              </div>
            </CardContent>
          </Panel>
        {/if}

        <!-- Start Time Statistics -->
        {#if lateStartStats.totalWithData > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardTitle>Start Time Statistics</CardTitle>
              <CardDescription>Actual start time vs scheduled start time (based on first voice event)</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div class="p-4 rounded-lg bg-danger/10 text-center border border-danger/30">
                  <div class="text-2xl font-bold text-danger">{lateStartStats.lateCount}</div>
                  <div class="text-sm text-muted-foreground mt-1">Late Starts</div>
                </div>
                <div class="p-4 rounded-lg bg-success/10 text-center border border-success/30">
                  <div class="text-2xl font-bold text-success">{lateStartStats.onTimeCount}</div>
                  <div class="text-sm text-muted-foreground mt-1">On Time</div>
                </div>
                <div class="p-4 rounded-lg bg-info/10 text-center border border-info/30">
                  <div class="text-2xl font-bold text-info">{lateStartStats.earlyCount}</div>
                  <div class="text-sm text-muted-foreground mt-1">Early Starts</div>
                </div>
                <div class="p-4 rounded-lg bg-muted/50 text-center">
                  <div class="text-2xl font-bold text-primary">
                    {#if lateStartStats.avgLateMinutes !== null}
                      {lateStartStats.avgLateMinutes}
                    {:else}
                      <span class="text-muted-foreground">0</span>
                    {/if}
                  </div>
                  <div class="text-sm text-muted-foreground mt-1">Avg Late (min)</div>
                </div>
                <div class="p-4 rounded-lg bg-muted/50 text-center">
                  <div class="text-2xl font-bold text-primary">
                    {#if lateStartStats.avgEarlyMinutes !== null}
                      {lateStartStats.avgEarlyMinutes}
                    {:else}
                      <span class="text-muted-foreground">0</span>
                    {/if}
                  </div>
                  <div class="text-sm text-muted-foreground mt-1">Avg Early (min)</div>
                </div>
              </div>
              <div class="mt-4 pt-4 border-t">
                <div class="text-sm text-muted-foreground">
                  {lateStartStats.totalWithData} roster{lateStartStats.totalWithData !== 1 ? 's' : ''} with voice timeline data
                  {#if lateStartStats.lateCount > 0 || lateStartStats.earlyCount > 0}
                    <span class="ml-2">
                      {#if lateStartStats.lateCount > 0}
                        <span class="text-destructive">
                          {Math.round((lateStartStats.lateCount / lateStartStats.totalWithData) * 100)}% late
                        </span>
                      {/if}
                      {#if lateStartStats.lateCount > 0 && lateStartStats.earlyCount > 0}
                        <span class="mx-1">•</span>
                      {/if}
                      {#if lateStartStats.earlyCount > 0}
                        <span class="text-info">
                          {Math.round((lateStartStats.earlyCount / lateStartStats.totalWithData) * 100)}% early
                        </span>
                      {/if}
                    </span>
                  {/if}
                </div>
              </div>
            </CardContent>
          </Panel>
        {/if}

        <!-- Tag Frequency Chart -->
        {#if Object.keys(tagFrequencyChartData).length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardTitle>Tag Usage</CardTitle>
              <CardDescription>Most commonly used tags</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="p-4 rounded-lg bg-muted/30">
                {#if BarChartComponent}
                  <BarChartComponent 
                    data={tagFrequencyChartData} 
                    title="Tag Frequency"
                    color="#8b5cf6"
                    height="250px"
                  />
                {:else}
                  <div class="flex h-[250px] items-center justify-center text-sm text-muted-foreground">
                    Loading chart...
                  </div>
                {/if}
              </div>
            </CardContent>
          </Panel>
        {/if}

        <!-- Ready Time Offset Distribution -->
        {#if Object.keys(readyTimeOffsetChartData).length > 0}
          <Panel bodyClass="p-0">
            <CardHeader>
              <CardTitle>Ready Time Offset Distribution</CardTitle>
              <CardDescription>How many minutes before start time rosters typically set ready time</CardDescription>
            </CardHeader>
            <CardContent>
              <div class="p-4 rounded-lg bg-muted/30">
                {#if BarChartComponent}
                  <BarChartComponent 
                    data={readyTimeOffsetChartData} 
                    title="Ready Time Offsets"
                    color="#06b6d4"
                    height="200px"
                  />
                {:else}
                  <div class="flex h-[200px] items-center justify-center text-sm text-muted-foreground">
                    Loading chart...
                  </div>
                {/if}
              </div>
            </CardContent>
          </Panel>
        {/if}
        </div>
      </TabsContent>
      </PageBody>
    </Tabs>
  {/if}
</Page>
