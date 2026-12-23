import {
  canAddRoleToVcGroup,
  canAddSubRoleToRole,
  collectAllSubRoleIds,
  countTopLevelRolesInVcGroup,
  ROSTER_MAX_ROLES_PER_VC_GROUP
} from "$lib/utils/rosterRoleLimits";

type Direction = "up" | "down";

type VcGroup = {
  id: string;
  name: string;
  order: number;
  pttEnabled?: boolean;
  roles: Record<string, any>;
};

function createEmptyRole(id: string, vcGroupName: string) {
  return {
    id,
    roleName: "",
    maxMembers: 1,
    memberIDs: [],
    tentativeMemberIDs: [],
    leaderID: null,
    vcID: null,
    vcGroup: vcGroupName,
    requiredRoleIds: [],
    subRoles: null,
    allowOverflow: false,
    maxOverflowRoles: 0,
    requiredFirstSubRoleId: null,
    baseRoleId: null
  };
}

function moveEntries<T>(entries: Array<[string, T]>, index: number, direction: Direction) {
  const nextIndex = direction === "up" ? index - 1 : index + 1;
  if (nextIndex < 0 || nextIndex >= entries.length) {
    return null;
  }

  const nextEntries = [...entries];
  [nextEntries[index], nextEntries[nextIndex]] = [nextEntries[nextIndex], nextEntries[index]];
  return nextEntries;
}

export function addVcGroup(vcGroups: VcGroup[], createId: () => string) {
  return [
    ...vcGroups,
    {
      id: createId(),
      name: "New VC Group",
      order: vcGroups.length,
      pttEnabled: false,
      roles: {}
    }
  ];
}

export function deleteVcGroup(vcGroups: VcGroup[], vcGroupIdx: number) {
  return vcGroups
    .filter((_, index) => index !== vcGroupIdx)
    .map((vcGroup, index) => ({ ...vcGroup, order: index }));
}

export function addRoleToVcGroup(vcGroups: VcGroup[], vcGroupIdx: number, createId: () => string) {
  const vcGroup = vcGroups[vcGroupIdx];
  if (!vcGroup) return null;
  if (!canAddRoleToVcGroup(vcGroups, vcGroupIdx)) return null;

  const roleId = createId();
  const updatedRoles = {
    ...vcGroup.roles,
    [roleId]: createEmptyRole(roleId, vcGroup.name)
  };
  const nextGroups = [...vcGroups];
  nextGroups[vcGroupIdx] = { ...vcGroup, roles: updatedRoles };
  return nextGroups;
}

export function deleteRoleFromVcGroup(vcGroups: VcGroup[], vcGroupIdx: number, roleId: string) {
  const vcGroup = vcGroups[vcGroupIdx];
  if (!vcGroup?.roles?.[roleId]) return null;

  const updatedRoles = { ...vcGroup.roles };
  delete updatedRoles[roleId];

  const nextGroups = [...vcGroups];
  nextGroups[vcGroupIdx] = { ...vcGroup, roles: updatedRoles };
  return nextGroups;
}

export function addSubRoleToVcGroup(vcGroups: VcGroup[], vcGroupIdx: number, roleId: string, createId: () => string) {
  const vcGroup = vcGroups[vcGroupIdx];
  const role = vcGroup?.roles?.[roleId];
  if (!vcGroup || !role) return null;
  if (!canAddSubRoleToRole(role)) return null;

  const subRoleId = createId();
  const updatedSubRoles = {
    ...(role.subRoles || {}),
    [subRoleId]: createEmptyRole(subRoleId, vcGroup.name)
  };
  const hasUnlimited = Object.values(updatedSubRoles).some((subRole: any) => subRole.maxMembers <= 0);
  const updatedRole = {
    ...role,
    subRoles: updatedSubRoles,
    maxMembers: hasUnlimited
      ? 0
      : Object.values(updatedSubRoles).reduce((total: number, subRole: any) => total + (subRole.maxMembers || 0), 0)
  };

  const nextGroups = [...vcGroups];
  nextGroups[vcGroupIdx] = {
    ...vcGroup,
    roles: {
      ...vcGroup.roles,
      [roleId]: updatedRole
    }
  };
  return nextGroups;
}

export function deleteSubRoleFromVcGroup(vcGroups: VcGroup[], vcGroupIdx: number, roleId: string, subRoleId: string) {
  const vcGroup = vcGroups[vcGroupIdx];
  const role = vcGroup?.roles?.[roleId];
  if (!vcGroup || !role?.subRoles?.[subRoleId]) return null;

  const updatedSubRoles = { ...role.subRoles };
  delete updatedSubRoles[subRoleId];

  const nextSubRoles = Object.keys(updatedSubRoles).length === 0 ? null : updatedSubRoles;
  let maxMembers = role.maxMembers;
  if (nextSubRoles) {
    const hasUnlimited = Object.values(nextSubRoles).some((subRole: any) => subRole.maxMembers <= 0);
    maxMembers = hasUnlimited
      ? 0
      : Object.values(nextSubRoles).reduce((total: number, subRole: any) => total + (subRole.maxMembers || 0), 0);
  }

  const updatedRole = {
    ...role,
    subRoles: nextSubRoles,
    maxMembers
  };

  const nextGroups = [...vcGroups];
  nextGroups[vcGroupIdx] = {
    ...vcGroup,
    roles: {
      ...vcGroup.roles,
      [roleId]: updatedRole
    }
  };
  return nextGroups;
}

export function moveVcGroup(vcGroups: VcGroup[], vcGroupIdx: number, direction: Direction) {
  const nextIndex = direction === "up" ? vcGroupIdx - 1 : vcGroupIdx + 1;
  if (nextIndex < 0 || nextIndex >= vcGroups.length) return null;

  const nextGroups = [...vcGroups];
  [nextGroups[vcGroupIdx], nextGroups[nextIndex]] = [nextGroups[nextIndex], nextGroups[vcGroupIdx]];
  return nextGroups.map((vcGroup, index) => ({ ...vcGroup, order: index }));
}

export function updateRoleInVcGroups(
  vcGroups: VcGroup[],
  vcGroupIdx: number,
  roleId: string,
  updates: Record<string, any>
) {
  const vcGroup = vcGroups[vcGroupIdx];
  const role = vcGroup?.roles?.[roleId];
  if (!vcGroup || !role) return null;

  let hasChanges = false;
  for (const [key, value] of Object.entries(updates)) {
    if (role[key as keyof typeof role] !== value) {
      hasChanges = true;
      break;
    }
  }

  if (!hasChanges) return null;

  let updatedRole = { ...role, ...updates };
  let overflowDisabled = false;

  if (updates.maxMembers !== undefined && (!role.subRoles || Object.keys(role.subRoles).length === 0)) {
    const newMaxMembers = updates.maxMembers;
    if ((newMaxMembers === 0 || newMaxMembers === -1) && role.allowOverflow) {
      updatedRole = {
        ...updatedRole,
        allowOverflow: false,
        maxOverflowRoles: 0,
        requiredFirstSubRoleId: null
      };
      overflowDisabled = true;
    }
  }

  const nextGroups = [...vcGroups];
  nextGroups[vcGroupIdx] = {
    ...vcGroup,
    roles: {
      ...vcGroup.roles,
      [roleId]: updatedRole
    }
  };

  return { vcGroups: nextGroups, overflowDisabled };
}

export function moveRoleInVcGroups(vcGroups: VcGroup[], vcGroupIdx: number, roleId: string, direction: Direction) {
  const vcGroup = vcGroups[vcGroupIdx];
  if (!vcGroup) return null;

  const roleEntries = Object.entries(vcGroup.roles);
  const roleIndex = roleEntries.findIndex(([id]) => id === roleId);
  if (roleIndex === -1) return null;

  const nextEntries = moveEntries(roleEntries, roleIndex, direction);
  if (!nextEntries) return null;

  const nextGroups = [...vcGroups];
  nextGroups[vcGroupIdx] = {
    ...vcGroup,
    roles: Object.fromEntries(nextEntries)
  };
  return nextGroups;
}

/** Recursively set `vcGroup` on a role and its sub-roles to match the target VC group name. */
function patchRoleTreeVcGroup(role: any, vcGroupName: string): any {
  const next: any = { ...role, vcGroup: vcGroupName };
  if (next.subRoles && typeof next.subRoles === "object") {
    next.subRoles = Object.fromEntries(
      Object.entries(next.subRoles).map(([subId, sub]) => [subId, patchRoleTreeVcGroup(sub, vcGroupName)])
    );
  }
  return next;
}

/** Move a role (and its sub-roles) from one VC group to another. Returns null if nothing changed. */
export function moveRoleToVcGroup(
  vcGroups: VcGroup[],
  fromVgIdx: number,
  roleId: string,
  toVgIdx: number
): VcGroup[] | null {
  if (fromVgIdx === toVgIdx) return null;
  if (fromVgIdx < 0 || toVgIdx < 0 || fromVgIdx >= vcGroups.length || toVgIdx >= vcGroups.length) {
    return null;
  }

  const source = vcGroups[fromVgIdx];
  const target = vcGroups[toVgIdx];
  const role = source?.roles?.[roleId];
  if (!source || !target || !role) return null;
  if (target.roles[roleId]) return null;

  const allSubRoleIds = collectAllSubRoleIds(vcGroups);
  if (countTopLevelRolesInVcGroup(target, allSubRoleIds) >= ROSTER_MAX_ROLES_PER_VC_GROUP) {
    return null;
  }

  const moved = patchRoleTreeVcGroup(role, target.name);

  const sourceRoles = { ...source.roles };
  delete sourceRoles[roleId];

  const nextGroups = [...vcGroups];
  nextGroups[fromVgIdx] = { ...source, roles: sourceRoles };
  nextGroups[toVgIdx] = {
    ...target,
    roles: {
      ...target.roles,
      [roleId]: moved
    }
  };
  return nextGroups;
}

export function updateSubRoleInVcGroups(
  vcGroups: VcGroup[],
  vcGroupIdx: number,
  roleId: string,
  subRoleId: string,
  updates: Record<string, any>
) {
  const vcGroup = vcGroups[vcGroupIdx];
  const role = vcGroup?.roles?.[roleId];
  const subRole = role?.subRoles?.[subRoleId];
  if (!vcGroup || !role || !subRole) return null;

  if (updates.maxMembers !== undefined && updates.maxMembers === subRole.maxMembers) {
    let hasOtherChanges = false;
    for (const [key, value] of Object.entries(updates)) {
      if (key !== "maxMembers" && subRole[key as keyof typeof subRole] !== value) {
        hasOtherChanges = true;
        break;
      }
    }
    if (!hasOtherChanges) return null;
  }

  const updatedSubRole = { ...subRole, ...updates };
  const updatedSubRoles = { ...role.subRoles, [subRoleId]: updatedSubRole };
  let updatedRole = { ...role, subRoles: updatedSubRoles };
  let overflowDisabled = false;

  if (updates.maxMembers !== undefined) {
    const hasUnlimited = Object.values(updatedSubRoles).some((entry: any) => entry.maxMembers <= 0);
    updatedRole.maxMembers = hasUnlimited
      ? 0
      : Object.values(updatedSubRoles).reduce((total: number, entry: any) => total + (entry.maxMembers || 0), 0);

    if (hasUnlimited && role.allowOverflow) {
      updatedRole = {
        ...updatedRole,
        allowOverflow: false,
        maxOverflowRoles: 0,
        requiredFirstSubRoleId: null
      };
      overflowDisabled = true;
    }
  }

  const nextGroups = [...vcGroups];
  nextGroups[vcGroupIdx] = {
    ...vcGroup,
    roles: {
      ...vcGroup.roles,
      [roleId]: updatedRole
    }
  };

  return { vcGroups: nextGroups, overflowDisabled };
}

export function moveSubRoleInVcGroups(
  vcGroups: VcGroup[],
  vcGroupIdx: number,
  roleId: string,
  subRoleId: string,
  direction: Direction
) {
  const vcGroup = vcGroups[vcGroupIdx];
  const role = vcGroup?.roles?.[roleId];
  if (!vcGroup || !role?.subRoles) return null;

  const subRoleEntries = Object.entries(role.subRoles);
  const subRoleIndex = subRoleEntries.findIndex(([id]) => id === subRoleId);
  if (subRoleIndex === -1) return null;

  const nextEntries = moveEntries(subRoleEntries, subRoleIndex, direction);
  if (!nextEntries) return null;

  const nextGroups = [...vcGroups];
  nextGroups[vcGroupIdx] = {
    ...vcGroup,
    roles: {
      ...vcGroup.roles,
      [roleId]: {
        ...role,
        subRoles: Object.fromEntries(nextEntries)
      }
    }
  };
  return nextGroups;
}

export function toggleRequiredRoleInVcGroups(
  vcGroups: VcGroup[],
  key: string,
  discordRoleId: string,
  checked: boolean
) {
  const parts = key.split("-");
  const vcGroupIdx = Number.parseInt(parts[0], 10);
  if (Number.isNaN(vcGroupIdx)) return null;

  if (parts.length === 2) {
    const roleId = parts[1];
    const vcGroup = vcGroups[vcGroupIdx];
    const role = vcGroup?.roles?.[roleId];
    if (!vcGroup || !role) return null;

    const requiredRoleIds = checked
      ? [...(role.requiredRoleIds || []), discordRoleId]
      : (role.requiredRoleIds || []).filter((id: string) => id !== discordRoleId);

    const nextGroups = [...vcGroups];
    nextGroups[vcGroupIdx] = {
      ...vcGroup,
      roles: {
        ...vcGroup.roles,
        [roleId]: {
          ...role,
          requiredRoleIds
        }
      }
    };
    return nextGroups;
  }

  if (parts.length >= 3) {
    const roleId = parts[1];
    const subRoleId = parts.slice(2).join("-");
    const vcGroup = vcGroups[vcGroupIdx];
    const role = vcGroup?.roles?.[roleId];
    const subRole = role?.subRoles?.[subRoleId];
    if (!vcGroup || !role || !subRole) return null;

    const requiredRoleIds = checked
      ? [...(subRole.requiredRoleIds || []), discordRoleId]
      : (subRole.requiredRoleIds || []).filter((id: string) => id !== discordRoleId);

    const nextGroups = [...vcGroups];
    nextGroups[vcGroupIdx] = {
      ...vcGroup,
      roles: {
        ...vcGroup.roles,
        [roleId]: {
          ...role,
          subRoles: {
            ...role.subRoles,
            [subRoleId]: {
              ...subRole,
              requiredRoleIds
            }
          }
        }
      }
    };
    return nextGroups;
  }

  return null;
}
