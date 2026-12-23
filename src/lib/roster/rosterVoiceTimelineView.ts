/**
 * Helpers to render roster-linked voice timelines (same shape as archive detail).
 */

const roleColors = [
  '#FF6B6B',
  '#4ECDC4',
  '#45B7D1',
  '#FFA07A',
  '#98D8C8',
  '#F7DC6F',
  '#BB8FCE',
  '#85C1E2',
  '#F8B739',
  '#52BE80'
];

function getRoles(roster: any) {
  return roster && roster.roles ? Object.values(roster.roles).filter((role: any) => role.id !== 'none') : [];
}

function getRolesByVcGroup(roster: any) {
  const roles = getRoles(roster);
  const vcGroupMap = new Map<string, any[]>();

  roles.forEach((role: any) => {
    const vcGroup = role.vcGroup || 'Unassigned';
    if (!vcGroupMap.has(vcGroup)) {
      vcGroupMap.set(vcGroup, []);
    }
    vcGroupMap.get(vcGroup)!.push(role);
  });

  return Array.from(vcGroupMap.entries()).map(([vcGroup, rolesInGroup]) => ({
    vcGroup,
    roles: rolesInGroup
  }));
}

function getSignedUpUserIds(roster: any): Set<string> {
  const signedUpUsers = new Set<string>();

  if (!roster?.roles) {
    return signedUpUsers;
  }

  Object.values(roster.roles).forEach((role: any) => {
    if (role.id !== 'none' && role.memberIDs) {
      role.memberIDs.forEach((userId: string) => {
        signedUpUsers.add(userId);
      });
    }
  });

  return signedUpUsers;
}

function parseComplexTimestamp(timestamp: string): Date | null {
  try {
    const mainPart = timestamp.split('[')[0];
    const date = new Date(mainPart);
    if (isNaN(date.getTime())) {
      return null;
    }
    return date;
  } catch {
    return null;
  }
}

export function getChannelTimelineEvents(timeline: any) {
  if (!timeline?.events) {
    return [];
  }

  const allEvents: any[] = [];
  let eventId = 0;

  const userLatestNames: Record<string, { username: string; avatar: string }> = {};

  Object.entries(timeline.events).forEach(([userId, userEvents]: [string, any]) => {
    if (Array.isArray(userEvents)) {
      let latestEvent: any = null;
      let latestTimestamp: Date | null = null;

      userEvents.forEach((event) => {
        const parsedTimestamp = parseComplexTimestamp(event.timestamp);
        if (parsedTimestamp && (!latestTimestamp || parsedTimestamp > latestTimestamp)) {
          latestTimestamp = parsedTimestamp;
          latestEvent = event;
        }
      });

      if (latestEvent) {
        userLatestNames[userId] = {
          username: latestEvent.username,
          avatar: latestEvent.avatar
        };
      }
    }
  });

  Object.entries(timeline.events).forEach(([userId, userEvents]: [string, any]) => {
    if (Array.isArray(userEvents)) {
      const userInfo = userLatestNames[userId];
      if (userInfo) {
        userEvents.forEach((event: any) => {
          const parsedTimestamp = parseComplexTimestamp(event.timestamp);
          if (parsedTimestamp) {
            allEvents.push({
              id: eventId++,
              type: event.type,
              username: event.username,
              avatar: event.avatar,
              timestamp: parsedTimestamp,
              channel: timeline.name,
              duration: null,
              latestUsername: userInfo.username,
              latestAvatar: userInfo.avatar,
              userId
            });
          }
        });
      }
    }
  });

  return allEvents.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
}

export function getVoiceTimelinesArray(roster: any) {
  if (!roster?.voiceTimelines) {
    return [];
  }
  return Object.values(roster.voiceTimelines);
}

export function getUserColorMap(roster: any, channelId?: string): Record<string, string> {
  const colorMap: Record<string, string> = {};

  if (!roster?.roles) {
    return colorMap;
  }

  const signedUpGlobally = getSignedUpUserIds(roster);

  const vcGroupToChannel: Record<string, string> = {};
  Object.entries(roster.voiceChannels || {}).forEach(([vcGroup, cid]) => {
    vcGroupToChannel[vcGroup] = cid as string;
  });

  const userToVcGroup: Record<string, string> = {};
  Object.values(roster.roles || {}).forEach((role: any) => {
    if (role.memberIDs && Array.isArray(role.memberIDs)) {
      role.memberIDs.forEach((userId: string) => {
        if (!userToVcGroup[userId]) {
          userToVcGroup[userId] = role.vcGroup;
        }
      });
    }
  });

  const vcGroups = getRolesByVcGroup(roster);

  vcGroups.forEach((vcGroupData) => {
    vcGroupData.roles.forEach((role: any, roleIndex: number) => {
      if (role.memberIDs && Array.isArray(role.memberIDs)) {
        role.memberIDs.forEach((userId: string) => {
          if (!colorMap[userId]) {
            colorMap[userId] = roleColors[roleIndex % roleColors.length];
          }
        });
      }
    });
  });

  if (channelId && roster.voiceTimelines?.[channelId]?.events) {
    const timelineEvents = roster.voiceTimelines[channelId].events;

    Object.keys(timelineEvents).forEach((userId) => {
      const userVcGroup = userToVcGroup[userId];
      const correctChannelForUser = userVcGroup ? vcGroupToChannel[userVcGroup] : null;

      if (correctChannelForUser && correctChannelForUser !== channelId && signedUpGlobally.has(userId)) {
        colorMap[userId] = '#9C27B0';
      } else if (!signedUpGlobally.has(userId)) {
        colorMap[userId] = '#2196F3';
      }
    });
  }

  return colorMap;
}

export function getUserRoleOrderMap(roster: any): Record<string, number> {
  const orderMap: Record<string, number> = {};

  if (!roster?.roles) {
    return orderMap;
  }

  const vcGroups = getRolesByVcGroup(roster);

  vcGroups.forEach((vcGroupData) => {
    vcGroupData.roles.forEach((role: any, roleIndex: number) => {
      if (role.memberIDs && Array.isArray(role.memberIDs)) {
        role.memberIDs.forEach((userId: string) => {
          if (!(userId in orderMap)) {
            orderMap[userId] = roleIndex;
          }
        });
      }
    });
  });

  return orderMap;
}

export function sortTimelineEventsByRole(events: any[], roster: any) {
  const roleOrderMap = getUserRoleOrderMap(roster);

  const userOrderMap: Record<string, number> = {};
  events.forEach((event) => {
    const userId = event.userId || event.username;
    if (!(userId in userOrderMap)) {
      userOrderMap[userId] = roleOrderMap[userId] ?? 999;
    }
  });

  return [...events].sort((a, b) => {
    const aUserId = a.userId || a.username;
    const bUserId = b.userId || b.username;

    const aOrder = userOrderMap[aUserId];
    const bOrder = userOrderMap[bUserId];

    if (aOrder !== bOrder) {
      return aOrder - bOrder;
    }

    return a.timestamp.getTime() - b.timestamp.getTime();
  });
}
