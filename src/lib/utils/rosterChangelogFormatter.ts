/**
 * Utility functions to format roster changelog entries into human-readable text
 */

interface FormattedChange {
  summary: string;
  details?: string[];
  hasChanges: boolean;
}

/**
 * Format recurrence changes into human-readable text
 */
export function formatRecurrenceChange(oldValue: string | null, newValue: string | null): FormattedChange {
  // If values are identical strings, no changes
  if (oldValue === newValue) {
    return { summary: 'No changes detected', hasChanges: false };
  }

  try {
    const old = oldValue ? JSON.parse(oldValue) : null;
    const new_ = newValue ? JSON.parse(newValue) : null;

    const details: string[] = [];
    let hasChanges = false;

    // Day of week
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    if (old?.dayOfWeek !== new_?.dayOfWeek) {
      const oldDay = old?.dayOfWeek !== undefined ? dayNames[old.dayOfWeek] : 'Not set';
      const newDay = new_?.dayOfWeek !== undefined ? dayNames[new_.dayOfWeek] : 'Not set';
      details.push(`Day: ${oldDay} → ${newDay}`);
      hasChanges = true;
    }

    // Time
    if (old?.hour !== new_?.hour || old?.minute !== new_?.minute) {
      const formatTime = (hour: number, minute: number) => {
        const h = hour % 12 || 12;
        const m = minute.toString().padStart(2, '0');
        const ampm = hour < 12 ? 'AM' : 'PM';
        return `${h}:${m} ${ampm} UTC`;
      };
      const oldTime = old?.hour !== undefined && old?.minute !== undefined 
        ? formatTime(old.hour, old.minute) 
        : 'Not set';
      const newTime = new_?.hour !== undefined && new_?.minute !== undefined 
        ? formatTime(new_.hour, new_.minute) 
        : 'Not set';
      details.push(`Time: ${oldTime} → ${newTime}`);
      hasChanges = true;
    }

    // End date
    if (old?.endDate !== new_?.endDate) {
      const formatDate = (timestamp: number | null) => {
        if (!timestamp) return 'No end date';
        return new Date(timestamp * 1000).toLocaleDateString();
      };
      details.push(`End date: ${formatDate(old?.endDate)} → ${formatDate(new_?.endDate)}`);
      hasChanges = true;
    }

    // Enabled status
    if (old?.enabled !== new_?.enabled) {
      details.push(`Status: ${old?.enabled ? 'Enabled' : 'Disabled'} → ${new_?.enabled ? 'Enabled' : 'Disabled'}`);
      hasChanges = true;
    }

    if (!hasChanges && oldValue && newValue) {
      return { summary: 'No changes detected', hasChanges: false };
    }

    return {
      summary: hasChanges ? 'Recurrence schedule updated' : 'Recurrence unchanged',
      details,
      hasChanges
    };
  } catch (e) {
    return {
      summary: 'Recurrence changed (unable to parse)',
      hasChanges: true
    };
  }
}

/**
 * Format vcGroups changes into human-readable text
 */
export function formatVCGroupsChange(oldValue: string | null, newValue: string | null): FormattedChange {
  // If values are identical strings, no changes
  if (oldValue === newValue) {
    return { summary: 'No changes detected', hasChanges: false };
  }

  try {
    const old = oldValue ? JSON.parse(oldValue) : {};
    const new_ = newValue ? JSON.parse(newValue) : {};

    const oldGroups = old || {};
    const newGroups = new_ || {};

    const details: string[] = [];
    let hasChanges = false;

    // Get all group IDs
    const allGroupIds = new Set([
      ...Object.keys(oldGroups),
      ...Object.keys(newGroups)
    ]);

    for (const groupId of allGroupIds) {
      const oldGroup = oldGroups[groupId];
      const newGroup = newGroups[groupId];

      // Group added
      if (!oldGroup && newGroup) {
        details.push(`Added group: "${newGroup.name || groupId}"`);
        hasChanges = true;
        continue;
      }

      // Group removed
      if (oldGroup && !newGroup) {
        details.push(`Removed group: "${oldGroup.name || groupId}"`);
        hasChanges = true;
        continue;
      }

      // Group modified
      if (oldGroup && newGroup) {
        const groupChanges: string[] = [];

        // Group name changed
        if (oldGroup.name !== newGroup.name) {
          groupChanges.push(`Name: "${oldGroup.name}" → "${newGroup.name}"`);
          hasChanges = true;
        }

        // Group order changed
        if (oldGroup.order !== newGroup.order) {
          groupChanges.push(`Order: ${oldGroup.order} → ${newGroup.order}`);
          hasChanges = true;
        }

        // Check roles
        const oldRoles = oldGroup.roles || {};
        const newRoles = newGroup.roles || {};
        const allRoleIds = new Set([
          ...Object.keys(oldRoles),
          ...Object.keys(newRoles)
        ]);

        for (const roleId of allRoleIds) {
          const oldRole = oldRoles[roleId];
          const newRole = newRoles[roleId];

          // Role added
          if (!oldRole && newRole) {
            groupChanges.push(`Added role: "${newRole.roleName || roleId}"`);
            hasChanges = true;
            continue;
          }

          // Role removed
          if (oldRole && !newRole) {
            groupChanges.push(`Removed role: "${oldRole.roleName || roleId}"`);
            hasChanges = true;
            continue;
          }

          // Role modified
          if (oldRole && newRole) {
            const roleChanges: string[] = [];

            // Role name changed
            if (oldRole.roleName !== newRole.roleName) {
              roleChanges.push(`Name: "${oldRole.roleName}" → "${newRole.roleName}"`);
              hasChanges = true;
            }

            // Max members changed
            if (oldRole.maxMembers !== newRole.maxMembers) {
              roleChanges.push(`Max members: ${oldRole.maxMembers} → ${newRole.maxMembers}`);
              hasChanges = true;
            }

            // Leader changed
            if (oldRole.leaderID !== newRole.leaderID) {
              const oldLeader = oldRole.leaderID || 'None';
              const newLeader = newRole.leaderID || 'None';
              roleChanges.push(`Leader: ${oldLeader} → ${newLeader}`);
              hasChanges = true;
            }

            // Members changed
            const oldMembers = oldRole.memberIDs || [];
            const newMembers = newRole.memberIDs || [];
            if (JSON.stringify(oldMembers.sort()) !== JSON.stringify(newMembers.sort())) {
              roleChanges.push(`Members: ${oldMembers.length} → ${newMembers.length}`);
              hasChanges = true;
            }

            // Tentative members changed
            const oldTentative = oldRole.tentativeMemberIDs || [];
            const newTentative = newRole.tentativeMemberIDs || [];
            if (JSON.stringify(oldTentative.sort()) !== JSON.stringify(newTentative.sort())) {
              roleChanges.push(`Tentative members: ${oldTentative.length} → ${newTentative.length}`);
              hasChanges = true;
            }

            // VC ID changed
            if (oldRole.vcID !== newRole.vcID) {
              const oldVC = oldRole.vcID || 'None';
              const newVC = newRole.vcID || 'None';
              roleChanges.push(`Voice channel: ${oldVC} → ${newVC}`);
              hasChanges = true;
            }

            // Overflow settings changed
            if (oldRole.allowOverflow !== newRole.allowOverflow) {
              roleChanges.push(`Allow overflow: ${oldRole.allowOverflow} → ${newRole.allowOverflow}`);
              hasChanges = true;
            }

            if (oldRole.maxOverflowRoles !== newRole.maxOverflowRoles) {
              roleChanges.push(`Max overflow roles: ${oldRole.maxOverflowRoles} → ${newRole.maxOverflowRoles}`);
              hasChanges = true;
            }

            if (roleChanges.length > 0) {
              groupChanges.push(`Role "${newRole.roleName || roleId}": ${roleChanges.join(', ')}`);
            }
          }
        }

        if (groupChanges.length > 0) {
          details.push(`Group "${newGroup.name || groupId}": ${groupChanges.join('; ')}`);
        }
      }
    }

    if (!hasChanges && oldValue && newValue) {
      return { summary: 'No changes detected', hasChanges: false };
    }

    return {
      summary: hasChanges ? 'VC Groups updated' : 'VC Groups unchanged',
      details,
      hasChanges
    };
  } catch (e) {
    return {
      summary: 'VC Groups changed (unable to parse)',
      hasChanges: true
    };
  }
}

/**
 * Format a generic field change
 */
export function formatGenericChange(fieldName: string, oldValue: string | null, newValue: string | null): FormattedChange {
  // Try to parse as JSON for better display
  let oldDisplay = oldValue || '(empty)';
  let newDisplay = newValue || '(empty)';

  try {
    const oldParsed = oldValue ? JSON.parse(oldValue) : null;
    const newParsed = newValue ? JSON.parse(newValue) : null;
    
    // If it's a simple value, show it directly
    if (typeof oldParsed === 'string' || typeof oldParsed === 'number' || typeof oldParsed === 'boolean') {
      oldDisplay = String(oldParsed);
    } else if (oldParsed !== null) {
      oldDisplay = JSON.stringify(oldParsed, null, 2);
    }

    if (typeof newParsed === 'string' || typeof newParsed === 'number' || typeof newParsed === 'boolean') {
      newDisplay = String(newParsed);
    } else if (newParsed !== null) {
      newDisplay = JSON.stringify(newParsed, null, 2);
    }
  } catch {
    // Not JSON, use as-is
  }

  return {
    summary: `${fieldName} changed`,
    details: [`${oldDisplay} → ${newDisplay}`],
    hasChanges: oldValue !== newValue
  };
}

/**
 * Format any field change based on field name
 */
export function formatFieldChange(fieldName: string, oldValue: string | null, newValue: string | null): FormattedChange {
  switch (fieldName) {
    case 'recurrence':
      return formatRecurrenceChange(oldValue, newValue);
    case 'vcGroups':
      return formatVCGroupsChange(oldValue, newValue);
    default:
      return formatGenericChange(fieldName, oldValue, newValue);
  }
}

