export const ROSTER_MAX_ROLES_PER_VC_GROUP = 20;
export const ROSTER_MAX_SUB_ROLES_PER_ROLE = 20;
export const ROSTER_MAX_JOIN_SELECT_OPTIONS = 25;

type VcGroupLike = {
  roles: Record<string, { subRoles?: Record<string, unknown> | null } | null | undefined>;
};

export function collectAllSubRoleIds(vcGroups: VcGroupLike[]): Set<string> {
  const ids = new Set<string>();
  for (const vcGroup of vcGroups) {
    for (const role of Object.values(vcGroup.roles ?? {})) {
      if (!role?.subRoles) continue;
      for (const subRoleId of Object.keys(role.subRoles)) {
        ids.add(subRoleId);
      }
    }
  }
  return ids;
}

/** Top-level roles in a VC group (excludes nested sub-role entries). */
export function countTopLevelRolesInVcGroup(vcGroup: VcGroupLike, allSubRoleIds: Set<string>): number {
  let count = 0;
  for (const roleId of Object.keys(vcGroup.roles ?? {})) {
    if (!allSubRoleIds.has(roleId)) count++;
  }
  return count;
}

export function countTotalTopLevelRoles(vcGroups: VcGroupLike[]): number {
  const allSubRoleIds = collectAllSubRoleIds(vcGroups);
  return vcGroups.reduce((total, vcGroup) => total + countTopLevelRolesInVcGroup(vcGroup, allSubRoleIds), 0);
}

export function countSubRoles(role: { subRoles?: Record<string, unknown> | null } | null | undefined): number {
  return role?.subRoles ? Object.keys(role.subRoles).length : 0;
}

export function formatRoleCount(current: number, max: number): string {
  return `${current}/${max}`;
}

export function canAddRoleToVcGroup(
  vcGroups: VcGroupLike[],
  vcGroupIdx: number
): boolean {
  const vcGroup = vcGroups[vcGroupIdx];
  if (!vcGroup) return false;

  const allSubRoleIds = collectAllSubRoleIds(vcGroups);
  if (countTopLevelRolesInVcGroup(vcGroup, allSubRoleIds) >= ROSTER_MAX_ROLES_PER_VC_GROUP) {
    return false;
  }
  if (countTotalTopLevelRoles(vcGroups) >= ROSTER_MAX_JOIN_SELECT_OPTIONS) {
    return false;
  }
  return true;
}

export function canAddSubRoleToRole(
  role: { subRoles?: Record<string, unknown> | null } | null | undefined
): boolean {
  return countSubRoles(role) < ROSTER_MAX_SUB_ROLES_PER_ROLE;
}

export function validateRosterRoleLimits(vcGroups: VcGroupLike[]): string | null {
  const allSubRoleIds = collectAllSubRoleIds(vcGroups);

  if (countTotalTopLevelRoles(vcGroups) > ROSTER_MAX_JOIN_SELECT_OPTIONS) {
    return `Maximum ${ROSTER_MAX_JOIN_SELECT_OPTIONS} roles per roster.`;
  }

  for (const vcGroup of vcGroups) {
    if (countTopLevelRolesInVcGroup(vcGroup, allSubRoleIds) > ROSTER_MAX_ROLES_PER_VC_GROUP) {
      return `Maximum ${ROSTER_MAX_ROLES_PER_VC_GROUP} roles per VC group.`;
    }
    for (const role of Object.values(vcGroup.roles ?? {})) {
      if (countSubRoles(role) > ROSTER_MAX_SUB_ROLES_PER_ROLE) {
        return `Maximum ${ROSTER_MAX_SUB_ROLES_PER_ROLE} sub-roles per role.`;
      }
    }
  }

  return null;
}
