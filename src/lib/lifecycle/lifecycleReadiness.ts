/**
 * Derived Lifecycle Config readiness for guided setup and banners.
 * Rules are product decisions — keep in sync with QA expectations.
 */

export type ReadinessItem = {
  id: string;
  title: string;
  hint: string;
  anchor: string;
};

export type LifecycleReadinessResult = {
  /** All required setup items satisfied and lifecycle is enabled (or explicitly managed off with no blocking gaps). */
  status: 'ready' | 'needs_attention';
  /** Blocks “fully ready” — empty when status is ready (except lifecycle-off case uses warnings only). */
  requiredMissing: ReadinessItem[];
  /** Non-blocking: lifecycle disabled, or optional polish. */
  warnings: string[];
  /** Optional step gaps (e.g. applications when feature is on). */
  optionalGaps: ReadinessItem[];
  /** Per checklist step completion for the 5-step wizard (ids: enable, inactivity, roles_log, stages, applications). */
  stepComplete: Record<string, boolean>;
};

export type LifecycleReadinessPayload = {
  coreConfig?: Record<string, unknown> | null;
  config?: Record<string, unknown> | null;
  applicationTicketsEnabled?: boolean | null;
  applicationTicketSetup?: {
    needsAttention?: boolean | null;
    issues?: unknown[] | null;
  } | null;
};

function numCutoff(core: Record<string, unknown>): number {
  const c = core?.cutoff;
  const n = typeof c === 'number' ? c : Number(c);
  return Number.isFinite(n) && n >= 1 && n <= 9999 ? n : 0;
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim();
}

/**
 * @param payload — lifecycle GET payload (same shape as `/api/lifecycle` guild response).
 */
export function getLifecycleReadiness(payload: LifecycleReadinessPayload | null | undefined): LifecycleReadinessResult {
  const core = (payload?.coreConfig ?? {}) as Record<string, unknown>;
  const config = (payload?.config ?? {}) as Record<string, unknown>;
  const enabled = Boolean(core?.enabled ?? true);
  const cutoffOk = numCutoff(core) > 0;
  const inactiveRoleOk = str(core?.inactiveRoleId).length > 0;
  const logOk = str(core?.logChannelId).length > 0;
  const managed = config?.lifecycleManagedRoleIds;
  const poolOk = Array.isArray(managed) && managed.some((id) => str(id).length > 0);
  const defs = config?.stageDefinitions;
  const stagesOk =
    Array.isArray(defs) &&
    defs.length > 0 &&
    defs.some((d: unknown) => {
      const o = d as Record<string, unknown>;
      const next = o?.allowedNextStageIds;
      return Array.isArray(next) && next.length > 0;
    });

  const appsOn = Boolean(payload?.applicationTicketsEnabled);
  const setup = payload?.applicationTicketSetup ?? {};
  const appsNeedAttention = Boolean(setup?.needsAttention);
  const issues = Array.isArray(setup?.issues) ? setup.issues : [];
  const appCatIds = config?.applicationCategoryIds;
  const hasAppTracks = Array.isArray(appCatIds) && appCatIds.some((id) => str(id).length > 0);
  const applicationsStepOk = !appsOn || (!appsNeedAttention && hasAppTracks);

  const requiredMissing: ReadinessItem[] = [];
  const warnings: string[] = [];
  const optionalGaps: ReadinessItem[] = [];

  if (!enabled) {
    warnings.push('Lifecycle is turned off. Members will not be managed by this system until you enable it.');
  }

  if (!cutoffOk) {
    requiredMissing.push({
      id: 'inactivity_cutoff',
      title: 'Set inactivity cutoff',
      hint: 'Choose how many days without activity before someone can be marked inactive.',
      anchor: 'lifecycle-basic'
    });
  }
  if (!inactiveRoleOk) {
    requiredMissing.push({
      id: 'inactive_role',
      title: 'Choose inactive role',
      hint: 'Pick the Discord role assigned when someone is inactive.',
      anchor: 'lifecycle-basic'
    });
  }
  if (!logOk) {
    requiredMissing.push({
      id: 'log_channel',
      title: 'Choose log channel',
      hint: 'Lifecycle posts important events to this channel.',
      anchor: 'lifecycle-basic'
    });
  }
  if (!poolOk) {
    requiredMissing.push({
      id: 'managed_pool',
      title: 'Add managed stage roles',
      hint: 'Add at least one role to the pool so stages can grant Discord roles safely.',
      anchor: 'lifecycle-basic'
    });
  }
  if (!stagesOk) {
    requiredMissing.push({
      id: 'stages',
      title: 'Review stage flow',
      hint: 'Ensure stages exist and at least one transition is configured.',
      anchor: 'lifecycle-stages'
    });
  }

  if (appsOn) {
    if (!hasAppTracks) {
      optionalGaps.push({
        id: 'applications_tracks',
        title: 'Add at least one application track',
        hint: 'Link a ticket category so applications can drive lifecycle.',
        anchor: 'lifecycle-applications'
      });
    }
    if (appsNeedAttention || issues.length > 0) {
      optionalGaps.push({
        id: 'applications_setup',
        title: 'Finish ticket setup',
        hint: 'Resolve open issues in the application ticket configuration.',
        anchor: 'lifecycle-applications'
      });
    }
  }

  const stepComplete = {
    enable: enabled,
    inactivity: cutoffOk && inactiveRoleOk,
    roles_log: logOk && poolOk,
    stages: stagesOk,
    applications: applicationsStepOk
  };

  const appsBlocking = appsOn && (!hasAppTracks || appsNeedAttention);
  const status: 'ready' | 'needs_attention' =
    !enabled || requiredMissing.length > 0 || appsBlocking ? 'needs_attention' : 'ready';

  return {
    status,
    requiredMissing,
    warnings,
    optionalGaps,
    stepComplete
  };
}
