/** Props for {@link MemberActivityPanel} — mirrors former analytics user detail load. */
export type MemberActivitySnapshot = {
  server: unknown;
  serverId: string;
  userId: string;
  /** API payload shape varies; panel uses optional chaining. */
  userAnalytics: Record<string, any> | null;
  userEvents: Record<string, any> | null;
  userSessions: any[] | null;
  userProfile: Record<string, any> | null;
  analyticsConfig: Record<string, any> | null;
  analyticsError?: string | null;
  basePath?: string;
};

/** Props for {@link MemberLifecyclePanel} — mirrors former lifecycle user detail load. */
export type MemberLifecycleSnapshot = {
  server: unknown;
  serverId: string;
  userId: string;
  memberPayload: Record<string, any> | null;
  member: Record<string, any> | null;
  compareRow: Record<string, any> | null;
  basePath?: string;
  planSummary: Record<string, any> | null;
  planGating: Record<string, any> | null;
};
