/**
 * Shared TypeScript interfaces for the dashboard application
 */

/**
 * Sanitized server object that only contains properties needed by the client
 * This prevents sensitive server information from being exposed to the client
 */
export interface SanitizedServer {
  icon_url: string | null;
  object_name: string;
  object_id: string;
  member_count: number;
  channel_count: number;
  role_count: number;
  ownerId?: string; // Optional, only included when needed for permission checking
}

/**
 * Privacy-safe guild overview for the bot owner dashboard.
 */
export interface OwnerGuildOverview {
  icon_url: string | null;
  object_name: string;
  object_id: string;
  member_count: number;
  channel_count: number;
  role_count: number;
  boost_count: number;
  owner: {
    object_id: string;
    object_name: string;
    user_name?: string;
    avatar_url: string | null;
  } | null;
}

/**
 * Timeline interface for voice events
 */
export interface Timeline {
  name: string;
  guildID: string;
  events: Record<string, VoiceEvent[]> | null; // Changed from any[] to Record<string, VoiceEvent[]>
  lastEventTime: string;
  snowflakeID: string;
  readOnly: boolean;
  lastUpdated: number;
  deleted?: boolean;
}

/**
 * Voice event interface
 */
export interface VoiceEvent {
  id?: number;
  type: 'join' | 'leave';
  username: string;
  avatar: string;
  timestamp: Date;
  channel: string;
  duration?: number | null;
  // Additional properties for enhanced functionality
  latestUsername?: string; // Latest username for sidebar display
  latestAvatar?: string;   // Latest avatar for sidebar display
  userId?: string;         // User ID for grouping
}

/**
 * User permissions interface
 */
export interface UserPermissions {
  timelines: boolean;
  manage: boolean;
  rosters: boolean;
  ai: boolean;
  analytics: boolean;
}

/**
 * Server data needed for feature configuration editing
 * This contains only the channel and role data needed by feature editors
 */
export interface ServerConfigData {
  textChannels: Array<{ object_id: string; object_name: string }>;
  voiceChannels: Array<{ object_id: string; object_name: string }>;
  categoryChannels: Array<{ object_id: string; object_name: string }>;
  channels: Array<{ object_id: string; object_name: string }>;
  roles: Array<{ object_id: string; object_name: string }>;
}

/**
 * Roster role interface
 */
export interface RosterRole {
  id: string;
  roleName: string;
  maxMembers: number;
  leaderID: string | null;
  memberIDs: string[];
  tentativeMemberIDs: string[];
  vcID: string | null;
  vcGroup: string; // Deprecated, kept for compatibility
  requiredRoleIds: string[];
  subRoles: Record<string, RosterRole> | null;
  allowOverflow: boolean;
  maxOverflowRoles: number;
  requiredFirstSubRoleId: string | null;
  baseRoleId: string | null; // For overflow roles
}

/**
 * VC Group interface for roster organization
 */
export interface VCGroup {
  id: string;
  name: string;
  order: number;
  pttEnabled?: boolean;
  roles: Record<string, RosterRole>;
}

/**
 * Roster interface for event management
 */
export interface Roster {
  voiceCoordination?: import('./types/voiceCoordination').VoicePolicy | null;
  snowflakeID: string;
  name: string;
  description: string;
  mediaUrl?: string | null;
  imageUrl?: string | null;
  rondevous: string; // Location/rendezvous point
  startTime: number | null; // Unix timestamp
  readyTime?: number | null; // Unix timestamp
  channelID: string | null;
  messageID: string | null;
  guildID: string;
  ownerID: string;
  owner: {
    avatar_url: string | null;
    user_name: string;
    valid: boolean;
    version: number;
    object_id: string;
    object_name: string;
    type: string;
  };
  vcGroups: Record<string, VCGroup>; // Primary structure
  roles?: Record<string, RosterRole>; // Deprecated, read-only for backward compatibility
  roleID: string;
  voiceChannels: Record<string, any>;
  voiceTimelines?: Record<string, Timeline> | null; // Linked timelines from roster voice channels
  memberMap: Record<string, any>;
  version: number;
  readOnly: boolean;
  lastUpdated: number;
  /** Definition revision; server bumps on structural saves, not on join/leave. */
  rosterStructureUpdatedAt?: number;
  draft: boolean;
  template: boolean; // NEW FIELD: indicates if this is a template roster
  memberCount: number;
  canEdit?: boolean; // Client-side computed property
  canUseTemplate?: boolean; // Client-side computed property for template usage permission
}
