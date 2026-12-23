export interface AccessRoleSchemaEntry {
  optionName: string;
  actionLabel: string;
}

export interface AccessRoleDescriptor {
  key: string;
  featureType: string;
  featureLabel: string;
  featureDescription: string;
  optionName: string;
  actionLabel: string;
  optionIndex: number;
  roleIds: string[];
}

export interface AccessFeatureGroup {
  featureType: string;
  featureLabel: string;
  featureDescription: string;
  actions: Array<AccessRoleDescriptor & { checked: boolean }>;
}

export type RolePermissionDraft = Record<string, string[]>;

const PLACEHOLDER_VALUES = new Set(['DEFAULT_VALUE', '', 'unknown', 'null', 'undefined']);

export const ACCESS_ROLE_SCHEMA: Record<string, AccessRoleSchemaEntry[]> = {
  ROSTER: [
    { optionName: 'view_role', actionLabel: 'View' },
    { optionName: 'create_role', actionLabel: 'Create' },
    { optionName: 'manage_role', actionLabel: 'Manage' }
  ],
  VOICE_COORDINATION: [{ optionName: 'manage_role', actionLabel: 'Manage' }],
  POLL: [
    { optionName: 'view_role', actionLabel: 'View' },
    { optionName: 'create_role', actionLabel: 'Create' },
    { optionName: 'manage_role', actionLabel: 'Manage' }
  ],
  ANALYTICS: [{ optionName: 'view_role', actionLabel: 'View' }],
  RSICOMPARE: [{ optionName: 'view_role', actionLabel: 'View' }],
  GUILD_KB: [
    { optionName: 'view_role', actionLabel: 'View' },
    { optionName: 'edit_role', actionLabel: 'Edit' }
  ],
  MODERATION: [
    { optionName: 'view_role', actionLabel: 'View' },
    { optionName: 'manage_role', actionLabel: 'Manage' }
  ],
  VOICETIMELINE: [{ optionName: 'role', actionLabel: 'View' }],
  TICKETS: [{ optionName: 'manager_role', actionLabel: 'Global manage' }]
};

function normalizeName(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, '_')
    .toUpperCase();
}

function makeDraftKey(featureType: string, optionName: string): string {
  return `${normalizeName(featureType)}:${normalizeName(optionName)}`;
}

function isDisabledInMetadata(featureType: string, metadata: Record<string, any> | null | undefined): boolean {
  return metadata?.[featureType]?.status === 'DISABLED';
}

function getFeatureLabel(featureType: string, metadata: Record<string, any> | null | undefined): string {
  return metadata?.[featureType]?.name ?? featureType;
}

function getFeatureDescription(featureType: string, metadata: Record<string, any> | null | undefined): string {
  return metadata?.[featureType]?.description ?? '';
}

function getFeatureOptions(feature: any): any[] {
  return Array.isArray(feature?.options) ? feature.options : [];
}

function findOptionIndex(feature: any, optionName: string): number {
  return getFeatureOptions(feature).findIndex((option: any) => normalizeName(option?.name) === normalizeName(optionName));
}

export function sanitizeRoleIds(values: unknown): string[] {
  const source = Array.isArray(values) ? values : values == null ? [] : [values];
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const value of source) {
    if (typeof value !== 'string') continue;
    const trimmed = value.trim();
    if (!trimmed || PLACEHOLDER_VALUES.has(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
  }

  return cleaned;
}

export function getAccessRoleDescriptors(config: any, metadata: Record<string, any> | null | undefined): AccessRoleDescriptor[] {
  const features = Array.isArray(config?.features) ? config.features : [];
  const descriptors: AccessRoleDescriptor[] = [];

  for (const feature of features) {
    const featureType = normalizeName(feature?.type);
    if (!featureType || feature?.enabled !== true) continue;
    if (isDisabledInMetadata(featureType, metadata)) continue;

    const schemaEntries = ACCESS_ROLE_SCHEMA[featureType];
    if (!schemaEntries?.length) continue;

    for (const schemaEntry of schemaEntries) {
      const optionIndex = findOptionIndex(feature, schemaEntry.optionName);
      if (optionIndex < 0) continue;

      const option = getFeatureOptions(feature)[optionIndex];
      descriptors.push({
        key: makeDraftKey(featureType, schemaEntry.optionName),
        featureType,
        featureLabel: getFeatureLabel(featureType, metadata),
        featureDescription: getFeatureDescription(featureType, metadata),
        optionName: normalizeName(schemaEntry.optionName),
        actionLabel: schemaEntry.actionLabel,
        optionIndex,
        roleIds: sanitizeRoleIds(option?.values)
      });
    }
  }

  return descriptors;
}

export function createRolePermissionDraft(descriptors: AccessRoleDescriptor[]): RolePermissionDraft {
  const draft: RolePermissionDraft = {};
  for (const descriptor of descriptors) {
    draft[descriptor.key] = sanitizeRoleIds(descriptor.roleIds);
  }
  return draft;
}

export function snapshotAccessRoleDraft(
  config: any,
  metadata: Record<string, any> | null | undefined
): RolePermissionDraft {
  return createRolePermissionDraft(getAccessRoleDescriptors(config, metadata));
}

export function toggleRolePermission(
  draft: RolePermissionDraft,
  draftKey: string,
  roleId: string,
  checked: boolean
): RolePermissionDraft {
  const cleanedRoleId = String(roleId ?? '').trim();
  const currentValues = sanitizeRoleIds(draft[draftKey]);

  if (!cleanedRoleId || PLACEHOLDER_VALUES.has(cleanedRoleId)) {
    return { ...draft, [draftKey]: currentValues };
  }

  const nextValues = checked
    ? sanitizeRoleIds([...currentValues, cleanedRoleId])
    : currentValues.filter((value) => value !== cleanedRoleId);

  return {
    ...draft,
    [draftKey]: nextValues
  };
}

export function getRolePermissionCountForRole(draft: RolePermissionDraft, roleId: string): number {
  const cleanedRoleId = String(roleId ?? '').trim();
  if (!cleanedRoleId) return 0;

  return Object.values(draft).reduce((total, values) => {
    return total + (sanitizeRoleIds(values).includes(cleanedRoleId) ? 1 : 0);
  }, 0);
}

export function getRoleIdsFromDraft(draft: RolePermissionDraft): string[] {
  const seen = new Set<string>();
  const roleIds: string[] = [];

  for (const values of Object.values(draft)) {
    for (const roleId of sanitizeRoleIds(values)) {
      if (seen.has(roleId)) continue;
      seen.add(roleId);
      roleIds.push(roleId);
    }
  }

  return roleIds;
}

export function buildAccessFeatureGroups(
  descriptors: AccessRoleDescriptor[],
  draft: RolePermissionDraft,
  roleId: string
): AccessFeatureGroup[] {
  const featureGroups = new Map<string, AccessFeatureGroup>();
  const cleanedRoleId = String(roleId ?? '').trim();

  for (const descriptor of descriptors) {
    const currentGroup = featureGroups.get(descriptor.featureType) ?? {
      featureType: descriptor.featureType,
      featureLabel: descriptor.featureLabel,
      featureDescription: descriptor.featureDescription,
      actions: []
    };

    currentGroup.actions.push({
      ...descriptor,
      checked: cleanedRoleId ? sanitizeRoleIds(draft[descriptor.key]).includes(cleanedRoleId) : false
    });

    featureGroups.set(descriptor.featureType, currentGroup);
  }

  return Array.from(featureGroups.values());
}

export function applyRolePermissionDraft(config: any, draft: RolePermissionDraft): any {
  const nextConfig = JSON.parse(JSON.stringify(config ?? {}));
  const features = Array.isArray(nextConfig?.features) ? nextConfig.features : [];

  for (const feature of features) {
    const featureType = normalizeName(feature?.type);
    const schemaEntries = ACCESS_ROLE_SCHEMA[featureType];
    if (!schemaEntries?.length) continue;

    const options = getFeatureOptions(feature);
    for (const schemaEntry of schemaEntries) {
      const optionIndex = findOptionIndex(feature, schemaEntry.optionName);
      if (optionIndex < 0) continue;

      const draftKey = makeDraftKey(featureType, schemaEntry.optionName);
      if (!(draftKey in draft)) continue;

      options[optionIndex].values = sanitizeRoleIds(draft[draftKey]);
      options[optionIndex].allowMultiple = true;
    }
  }

  return nextConfig;
}
