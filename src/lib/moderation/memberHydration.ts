/**
 * Moderation context (`getContext`) may pre-fill `memberMap` with display names only (no avatar).
 * Those stubs must still be merged with `/api/bulk-members` (APIMember) rows so avatars resolve.
 */
export function filterMemberIdsNeedingBulkProfile(memberMap: Record<string, any>, ids: string[]): string[] {
  const unique = [...new Set(ids.filter((x) => x && String(x).trim()))] as string[];
  return unique.filter((id) => {
    const m = memberMap[id];
    if (!m) return true;
    if (m.avatar_url || m.avatarUrl) return false;
    if (m._moderationMemberHydrated) return false;
    return true;
  });
}

export function mergeBulkMemberProfileResponse(
  memberMap: Record<string, any>,
  fetched: Record<string, any>,
  requestedIds: string[]
): Record<string, any> {
  const merged = { ...memberMap };
  for (const id of requestedIds) {
    const prev = merged[id] ?? {};
    const row = fetched[id];
    if (row && typeof row === 'object') {
      merged[id] = {
        ...prev,
        ...row,
        displayName: row.object_name ?? row.displayName ?? row.global_name ?? prev.displayName,
        username: row.user_name ?? row.username ?? row.global_name ?? prev.username,
        avatar_url: row.avatar_url ?? row.avatarUrl ?? prev.avatar_url,
        avatarUrl: row.avatarUrl ?? row.avatar_url ?? prev.avatarUrl,
        _moderationMemberHydrated: true
      };
    } else {
      merged[id] = { ...prev, _moderationMemberHydrated: true };
    }
  }
  return merged;
}
